"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Mail } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { normalizeEmail } from "@/lib/auth/normalize-email";
import { cleanEmailInput } from "@/lib/input/email";
import { safeRedirectPath } from "@/lib/auth/redirect-path";
import {
  LAST_SIGN_IN_METHOD_KEY,
  isGoogleEnabled,
  oauthCallbackUrl,
  parseSignInMethod,
  type SignInMethod,
} from "@/lib/auth/sign-in-method";
import { AuthHeading } from "@/app/components/auth-heading";
import { Alert } from "@/app/components/alert";
import { Button } from "@/app/components/button";
import { Field, fieldClasses } from "@/app/components/input";
import { PasswordField } from "@/app/components/password-field";
import { Spinner } from "@/app/components/spinner";
import { keyboardRevealOffset } from "@/lib/keyboard-safe";

const GOOGLE_UNAVAILABLE = "Google sign-in isn't available yet. Continue with email instead.";
const GOOGLE_UNREACHABLE =
  "We couldn't start Google sign-in. Check your connection and try again, or continue with email.";
const GOOGLE_DID_NOT_FINISH = "Google sign-in didn't finish. Try again, or continue with email.";

/** Same-origin path to land on after login. See safeRedirectPath for why. */
function redirectTarget(): string {
  // Only the middleware ever writes ?redirectTo=, and it writes a
  // pathname — but the value arrives via the URL, so anyone can put
  // anything in it. Restricted to a same-origin path so a crafted login
  // link can't hand the freshly signed-in user to another site.
  return safeRedirectPath(new URLSearchParams(window.location.search).get("redirectTo"));
}

/** Storage can throw (Safari private mode, blocked cookies): the badge is a nicety, never a failure. */
function rememberMethod(method: SignInMethod) {
  try {
    window.localStorage.setItem(LAST_SIGN_IN_METHOD_KEY, method);
  } catch {
    /* ignore */
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [resetDone, setResetDone] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [pending, startTransition] = useTransition();

  const [emailOpen, setEmailOpen] = useState(false);
  const [lastUsed, setLastUsed] = useState<SignInMethod | null>(null);
  const [googlePending, setGooglePending] = useState(false);
  const [googleError, setGoogleError] = useState("");

  const emailInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  // Set only when the person opens the form themselves, so a page that opens
  // it on load (after a password reset) doesn't throw a phone keyboard up.
  const focusEmailOnOpen = useRef(false);

  useEffect(() => {
    // One-time read of the URL flags set by the password-reset redirect, by
    // the account-deletion flow and by the auth callback.
    const params = new URLSearchParams(window.location.search);
    if (params.has("reset")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResetDone(true);
      // They're here to log in with the password they just set.
      setEmailOpen(true);
    }
    if (params.has("deleted")) {
      setAccountDeleted(true);
    }
    if (params.get("reason") === "expired") {
      setSessionExpired(true);
    }
    if (params.get("confirm") === "failed") {
      setError(
        "That confirmation link didn't work. It may have expired or already been used. Log in to continue, or sign up again.",
      );
      // The message lives in the email form and asks them to log in there.
      setEmailOpen(true);
    }
    if (params.get("oauth") === "failed") {
      setGoogleError(GOOGLE_DID_NOT_FINISH);
    }

    try {
      setLastUsed(parseSignInMethod(window.localStorage.getItem(LAST_SIGN_IN_METHOD_KEY)));
    } catch {
      /* storage blocked: no badge */
    }

    // Back from Google's page via the back button: the browser can restore
    // this page from its cache with the button still spinning.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setGooglePending(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    if (emailOpen && focusEmailOnOpen.current) {
      focusEmailOnOpen.current = false;
      emailInputRef.current?.focus();
    }
  }, [emailOpen]);

  // Keyboard-safe: while a field in the form has focus, keep the Log in
  // button above the phone keyboard. Re-checked when the keyboard opens
  // (visual viewport resize) and when focus moves between the two fields
  // with it already open.
  useEffect(() => {
    if (!emailOpen) return;
    const vv = window.visualViewport;
    const form = formRef.current;
    if (!vv || !form) return;

    let timer: number | undefined;
    const reveal = () => {
      const submit = submitRef.current;
      if (!submit || !form.contains(document.activeElement)) return;
      const delta = keyboardRevealOffset(submit.getBoundingClientRect().bottom, vv.offsetTop, vv.height);
      if (delta > 0) window.scrollBy({ top: delta });
    };
    // The browser scrolls the focused field into view itself first; go after it.
    const onFocusIn = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(reveal, 250);
    };

    vv.addEventListener("resize", reveal);
    form.addEventListener("focusin", onFocusIn);
    return () => {
      window.clearTimeout(timer);
      vv.removeEventListener("resize", reveal);
      form.removeEventListener("focusin", onFocusIn);
    };
  }, [emailOpen]);

  const toggleEmail = () => {
    focusEmailOnOpen.current = !emailOpen;
    setEmailOpen((open) => !open);
  };

  const handleGoogle = async () => {
    if (googlePending) return;
    setGoogleError("");
    setGooglePending(true);

    const fail = (message: string) => {
      setGoogleError(message);
      setGooglePending(false);
    };

    // Preflight: if the Google provider isn't switched on in Supabase, the
    // authorize URL is a bare JSON error page. Ask Supabase's public settings
    // endpoint first and say so here instead of sending them to a dead end.
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
        cache: "no-store",
      });
      if (!res.ok) return fail(GOOGLE_UNREACHABLE);
      if (!isGoogleEnabled(await res.json())) return fail(GOOGLE_UNAVAILABLE);
    } catch {
      return fail(GOOGLE_UNREACHABLE);
    }

    const supabase = createClient();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: oauthCallbackUrl(window.location.origin, redirectTarget()) },
    });

    if (oauthError) {
      console.error("login: google sign-in failed to start", oauthError.message);
      return fail(GOOGLE_UNREACHABLE);
    }

    // The browser is on its way to Google. Remembered now (not after the
    // callback) because the callback lands on the dashboard, not here.
    rememberMethod("google");
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    startTransition(async () => {
      const supabase = createClient();
      // The account was created under its normalized email (see signup), so
      // someone typing the +tag variant they originally used has to be
      // normalized the same way here or it just won't match.
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizeEmail(email),
        password,
      });

      if (signInError) {
        const msg = signInError.message;
        setError(
          msg === "Invalid login credentials"
            ? "That email and password don't match an account."
            : /email not confirmed/i.test(msg)
              ? "Please confirm your email first. Open the link we sent you. Need another? Sign up again with the same details to resend it."
              : msg,
        );
        return;
      }

      rememberMethod("email");
      router.replace(redirectTarget());
      router.refresh();
    });
  };

  return (
    <>
      <div>
        <AuthHeading title="Log in to Subbies" />

        <div className="flex flex-col gap-4">
          {resetDone && (
            <Alert tone="success">Your password has been updated. Log in with your new password.</Alert>
          )}

          {accountDeleted && (
            <Alert tone="info">Your account and all its data have been permanently deleted.</Alert>
          )}

          {sessionExpired && (
            <Alert tone="info">
              Your session expired, so you&apos;ve been signed out. Log in again and
              we&apos;ll take you back to where you were. Anything you were typing
              is still saved on this device.
            </Alert>
          )}

          {/* Pending is drawn here rather than through Button's `pending`
              prop, so the spinner takes the G's slot and the label doesn't
              shift sideways. The G is 18px: Google's spec size, and the same
              optical weight as a 20px Lucide icon (which has 2px of padding). */}
          <Button
            type="button"
            variant="provider"
            size="lg"
            fullWidth
            disabled={googlePending}
            aria-busy={googlePending || undefined}
            onClick={handleGoogle}
            className="relative"
          >
            <span className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3">
              {googlePending ? <Spinner className="h-5 w-5 text-ink-muted" /> : <GoogleMark />}
              {googlePending ? "Opening Google…" : "Continue with Google"}
            </span>
            {lastUsed === "google" && <LastUsedBadge />}
          </Button>

          {googleError && (
            <div role="alert">
              <Alert tone="error">{googleError}</Alert>
            </div>
          )}

          <Button
            type="button"
            variant="quiet-outline"
            size="lg"
            fullWidth
            onClick={toggleEmail}
            aria-expanded={emailOpen}
            aria-controls="email-login"
            className="relative"
          >
            {/* Left-aligned like the Google button, so the two icons share a
                column and the labels start on the same line; the chevron
                sits at the far edge. Both rows pull their content out to a
                16px inset (the lg size pads 24px) so icon, label and
                chevron fit a 320px phone without touching. */}
            <span className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3">
              <Mail className="h-5 w-5 text-ink-muted" strokeWidth={2} aria-hidden />
              Continue with email
            </span>
            <ChevronDown
              className={`absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted transition-transform duration-[var(--duration-fast)] motion-reduce:transition-none ${
                emailOpen ? "rotate-180" : ""
              }`}
              strokeWidth={2}
              aria-hidden
            />
            {lastUsed === "email" && <LastUsedBadge />}
          </Button>

          <div id="email-login" hidden={!emailOpen}>
            <form ref={formRef} onSubmit={handleLogin} className="flex flex-col gap-4">
              <Field label="Email" htmlFor="email" size="lg">
                <input
                  ref={emailInputRef}
                  id="email"
                  // text + email keyboard rather than type="email": the
                  // browser's own check would refuse a pasted
                  // "Jo <jo@x.com>" before normalizeEmail can unwrap it.
                  type="text"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setEmail((v) => cleanEmailInput(v))}
                  className={fieldClasses(false, "", "lg")}
                />
              </Field>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-semibold text-ink">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <PasswordField
                  fieldSize="lg"
                  id="password"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {error && (
                <div role="alert">
                  <Alert tone="error">{error}</Alert>
                </div>
              )}

              <Button ref={submitRef} type="submit" size="lg" pending={pending} fullWidth>
                {pending ? "Logging in…" : "Log in"}
              </Button>
            </form>
          </div>

          {/* A first-time Google sign-in creates the account, skipping the
              signup form's age and terms checkbox, so the same agreement is
              stated here, next to the button. */}
          <p className="text-xs leading-relaxed text-ink-muted">
            By continuing with Google, you confirm you&apos;re 18 or over and agree to the{" "}
            <Link href="/terms" prefetch={false} className="font-semibold text-ink underline-offset-2 hover:underline">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" prefetch={false} className="font-semibold text-ink underline-offset-2 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>

      <p className="mt-8 text-sm text-ink-muted">
        Need an account?{" "}
        <Link href="/signup" className="font-semibold text-brand hover:underline">
          Create one
        </Link>
      </p>
    </>
  );
}

/** Pinned to the button's top edge; read out as part of the button's name. */
function LastUsedBadge() {
  return (
    <span className="absolute -top-2.5 right-3 rounded-full border border-brand bg-brand px-2 py-0.5 text-[0.6875rem] font-semibold leading-4 tracking-normal text-white shadow-[0_1px_2px_rgb(22_40_63/0.18)]">
      <span className="sr-only">, </span>Last used
    </span>
  );
}

/** Google's "G" in its own colours, straight on the white button (no tile), per Google's sign-in branding rules. */
function GoogleMark() {
  // An 18px G in a 20px slot: same box as the Lucide icons, so both labels
  // start on the same x.
  return (
    <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center">
      <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
    </span>
  );
}
