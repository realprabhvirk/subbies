"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/app/components/button";
import { Alert } from "@/app/components/alert";
import { Field, fieldClasses } from "@/app/components/input";
import { PasswordField } from "@/app/components/password-field";
import { validatePassword, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { classifySignupResult } from "@/lib/auth/signup-logic";
import { rememberInvite } from "../actions";

/**
 * Sign-up for an invitee: the email is fixed to the invited address and no
 * company is created, so they skip plan selection and checkout entirely.
 */
export function InviteSignup({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const loginHref = `/login?redirectTo=${encodeURIComponent(`/invite/${token}`)}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validatePassword(password);
    if (!check.ok) return setError(check.error ?? "Pick a stronger password.");
    start(async () => {
      await rememberInvite(token);
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/invite/${token}`)}`,
        },
      });
      if (authError) {
        setError(
          authError.message === "User already registered"
            ? "You already have an account with this email. Log in to accept the invite."
            : authError.message,
        );
        return;
      }
      const outcome = classifySignupResult({ user: data.user, session: data.session });
      if (outcome === "already_registered") {
        setError("You already have an account with this email. Log in to accept the invite.");
        return;
      }
      if (outcome === "no_user") {
        setError("Something went wrong creating your account. Try again.");
        return;
      }
      if (outcome === "confirmation_pending") {
        setSentTo(email);
        return;
      }
      router.refresh();
    });
  };

  if (sentTo) {
    return (
      <div>
        <MailCheck className="mb-4 h-8 w-8 text-brand" strokeWidth={1.75} aria-hidden />
        <h2 className="text-xl">Check your email</h2>
        <p className="mt-2 text-sm text-ink-muted">
          We sent a confirmation link to <span className="font-medium text-ink">{sentTo}</span>. Open it in this
          browser, then accept the invite.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="Email" htmlFor="invite-signup-email" size="lg">
        <input id="invite-signup-email" type="email" value={email} readOnly className={fieldClasses(false, "bg-surface-muted", "lg")} />
      </Field>
      <Field label="Create a password" htmlFor="invite-signup-password" size="lg" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
        <PasswordField
          fieldSize="lg"
          id="invite-signup-password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" size="lg" fullWidth pending={pending}>
        Create account
      </Button>
      <p className="text-sm text-ink-muted">
        Already have an account?{" "}
        <Link href={loginHref} className="font-semibold text-brand hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
