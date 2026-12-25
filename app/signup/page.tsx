"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { normalizeEmail } from "@/lib/auth/normalize-email";
import { classifySignupResult, signupScreen } from "@/lib/auth/signup-logic";
import { validatePassword, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { TERMS_VERSION } from "@/lib/legal/terms";
import { AuthHeading } from "@/app/components/auth-heading";
import { Button } from "@/app/components/button";
import { fieldClasses } from "@/app/components/input";
import { EmailField } from "@/app/components/smart-fields";
import { cleanText } from "@/lib/input/text";
import { PasswordField } from "@/app/components/password-field";
import { DraftNotice } from "@/app/components/draft-notice";
import { useFormDraft, useLeaveGuard } from "@/app/components/use-form-draft";
import { actionFailureMessage } from "@/lib/network/action-failure";

const EMPTY_SIGNUP = { company_name: "", email: "" };

export default function SignupPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");
  const [pending, startTransition] = useTransition();

  // Company name and email survive a swipe back, a refresh or a killed tab.
  // The password and the agreement tick never do: one is a secret, the other
  // has to be a fresh, deliberate yes.
  const draftValues = useMemo(() => ({ company_name: companyName, email }), [companyName, email]);
  const restoreDraft = useCallback((d: typeof EMPTY_SIGNUP) => {
    setCompanyName(String(d.company_name ?? ""));
    setEmail(String(d.email ?? ""));
  }, []);
  const draft = useFormDraft({
    form: "signup",
    values: draftValues,
    initial: EMPTY_SIGNUP,
    onRestore: restoreDraft,
    enabled: confirmationSentTo === null,
  });
  useLeaveGuard(confirmationSentTo === null && (draft.dirty || password !== "" || pending));

  const handleResend = async () => {
    if (!confirmationSentTo || resendState === "sending") return;
    setResendState("sending");
    const supabase = createClient();
    // Fails open on the UI: Supabase rate-limits resends, and we don't want to
    // reveal confirmation state, so a problem still shows "sent".
    await supabase.auth.resend({
      type: "signup",
      email: confirmationSentTo,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setResendState("sent");
  };

  const handleSignup = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // The `required` attribute on the checkbox covers normal use; this covers
    // anything that skips native form validation.
    if (!agreed) {
      setError("Please confirm you're 18 or over and agree to the Terms and Privacy Policy.");
      return;
    }

    const pwCheck = validatePassword(password);
    if (!pwCheck.ok) {
      setError(pwCheck.error!);
      return;
    }

    startTransition(async () => {
      const supabase = createClient();

      // Normalized *before* it ever reaches Supabase — auth.users.email is the
      // only place this app stores an account's email at all (companies has
      // no email column of its own), so this is the one point that actually
      // decides whether prabh+1@gmail.com and prabh+work@gmail.com collide.
      // Signing both up with the same normalized string means Supabase's own
      // unique constraint on auth.users.email is what blocks the second one —
      // a real database-level guarantee, not just an app-layer check.
      const normalizedEmail = normalizeEmail(email);
      const trimmedCompanyName = cleanText(companyName);

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        // Carried in the user's own metadata so it survives to the first
        // authenticated visit. That's what lets the dashboard finish setup
        // if the company row can't be created right here — see
        // lib/auth/signup-logic.ts for why that can happen.
        //
        // The terms fields record what was agreed at signup. terms_accepted_at
        // is set by the browser, so treat auth.users.created_at (set by the
        // server) as the trustworthy signup time and terms_version as the
        // record of which wording they were shown.
        options: {
          // Where the confirmation link lands if email confirmation is on.
          // The callback route exchanges the code for a session, then the
          // dashboard gate takes over (plan selection, company creation).
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            company_name: trimmedCompanyName,
            age_confirmed: true,
            terms_version: TERMS_VERSION,
            terms_accepted_at: new Date().toISOString(),
          },
        },
      });

      // Audit 7: an email that already has an account gets the same "check
      // your email" screen as a new signup, so this form can't be used to
      // find out who has a Subbies account. That screen points returning
      // users to log in or reset their password.
      const alreadyRegistered = authError?.message === "User already registered";
      if (authError && !alreadyRegistered) {
        // supabase-js reports a dropped connection as an error, not a throw.
        const networkFailure =
          authError.name === "AuthRetryableFetchError" || /fetch|network/i.test(authError.message);
        setError(
          networkFailure
            ? actionFailureMessage(navigator.onLine ? "network" : "offline", "Your details are still here")
            : authError.message,
        );
        return;
      }

      const screen = signupScreen(
        alreadyRegistered ? "already_registered_error" : classifySignupResult({ user: authData.user, session: authData.session }),
      );
      if (screen === "error") {
        setError("Something went wrong creating your account. Try again.");
        return;
      }
      // From here the account exists: the draft has done its job.
      draft.clear();
      if (screen === "check_email") {
        // Confirmation is on (or the email is already registered): nothing
        // more can be created from here. A new account's company row gets
        // created on its first signed-in visit (dashboard-gate → AccountSetupForm).
        setConfirmationSentTo(normalizedEmail);
        return;
      }

      // session_ready: confirmation is off, create the company now so the
      // account is complete before they land on onboarding. If this insert
      // fails it's logged and NOT treated as fatal — the dashboard's setup
      // screen finishes it, instead of the old "contact support" dead end.
      const { error: companyError } = await supabase
        .from("companies")
        .insert({ user_id: authData.user!.id, name: trimmedCompanyName });
      if (companyError) {
        console.error("signup: company insert failed, deferring to account setup", companyError);
      }

      router.replace("/onboarding");
      router.refresh();
    });
  };

  if (confirmationSentTo) {
    return (
      <>
          <div>
            <MailCheck className="mb-5 h-8 w-8 text-brand" strokeWidth={1.75} aria-hidden />
            <h1 className="text-3xl">Check your email</h1>
            <p className="mt-2 text-sm text-ink-muted">
              If <span className="font-medium text-ink">{confirmationSentTo}</span> is
              new to Subbies, we&rsquo;ve sent it a confirmation link. Open it in
              this browser to confirm your email and finish setting up{" "}
              <span className="font-medium text-ink">{companyName.trim()}</span>.
            </p>
            <p className="mt-3 text-sm text-ink-muted">
              Already have an account with this email?{" "}
              <Link href="/login" className="font-semibold text-brand hover:underline">
                Log in
              </Link>{" "}
              or{" "}
              <Link href="/forgot-password" className="font-semibold text-brand hover:underline">
                reset your password
              </Link>
              .
            </p>
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs text-ink-subtle">
                Didn&rsquo;t get it? Check spam, or resend it.
              </p>
              <button
                type="button"
                onClick={handleResend}
                disabled={resendState === "sending"}
                className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline disabled:opacity-60"
              >
                {resendState === "sending"
                  ? "Resending…"
                  : resendState === "sent"
                    ? "Sent. Check your inbox again."
                    : "Resend confirmation email"}
              </button>
            </div>
          </div>
          <p className="mt-8 border-t border-line pt-6 text-sm text-ink-muted">
            <Link href="/login" className="font-semibold text-brand hover:underline">
              Go to log in
            </Link>
          </p>
      </>
    );
  }

  return (
    <>
        <div>
          <AuthHeading
            title="Create your account"
            description="Start collecting contractor documents in a few minutes. 7 days free on every plan."
          />

          <form onSubmit={handleSignup} className="space-y-5">
            <DraftNotice restored={draft.restored} onDiscard={draft.discard} onDismiss={draft.dismiss} />
            <div className="space-y-1.5">
              <label htmlFor="company" className="block text-sm font-semibold">
                Company name
              </label>
              <input
                id="company"
                type="text"
                autoComplete="organization"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                onBlur={() => setCompanyName((v) => cleanText(v))}
                className={fieldClasses(false, "", "lg")}
              />
            </div>

            <EmailField
              id="email"
              label="Email"
              fieldSize="lg"
              required
              value={email}
              onValueChange={setEmail}
            />

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-semibold">
                Password
              </label>
              <PasswordField
                fieldSize="lg"
                id="password"
                autoComplete="new-password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {/* Inline, as it's typed: how far from the minimum, then a tick. */}
              <p
                className={`text-xs ${password.length >= MIN_PASSWORD_LENGTH ? "font-medium text-approved" : "text-ink-muted"}`}
                aria-live="polite"
              >
                {password.length === 0
                  ? `At least ${MIN_PASSWORD_LENGTH} characters.`
                  : password.length < MIN_PASSWORD_LENGTH
                    ? `At least ${MIN_PASSWORD_LENGTH} characters: ${MIN_PASSWORD_LENGTH - password.length} to go.`
                    : "✓ Long enough."}
              </p>
            </div>

            {error && (
              <p className="rounded-md border border-expired-line bg-expired-bg/70 px-3 py-2 text-sm text-expired">
                {error}
              </p>
            )}

            <label
              htmlFor="terms"
              className="flex items-start gap-3 rounded-md border border-line bg-surface p-3.5 text-sm text-ink"
            >
              <input
                id="terms"
                type="checkbox"
                required
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-brand"
              />
              <span>
                I&rsquo;m 18 or over, I&rsquo;m signing up on behalf of a
                business, and I agree to the{" "}
                <Link
                  href="/terms"
                  target="_blank"
                  className="font-medium text-brand hover:underline"
                >
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="font-medium text-brand hover:underline"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <p className="text-xs text-ink-muted">
              If you delete your account, your email is retained to prevent
              duplicate free trials.
            </p>

            <Button type="submit" size="lg" pending={pending} fullWidth>
              {pending ? "Creating account…" : "Create account"}
            </Button>
          </form>
        </div>

        <p className="mt-8 border-t border-line pt-6 text-sm text-ink-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand hover:underline">
            Log in
          </Link>
        </p>
    </>
  );
}
