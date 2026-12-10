"use client";

import { useState, useTransition } from "react";
import { CircleCheck } from "lucide-react";

import { Button } from "@/app/components/button";
import { Field } from "@/app/components/input";
import { PasswordField } from "@/app/components/password-field";
import { validatePassword, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { changePassword } from "@/lib/auth/password-actions";

export function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(false);

    if (!current) {
      setError("Enter your current password.");
      return;
    }
    const pwCheck = validatePassword(password);
    if (!pwCheck.ok) {
      setError(pwCheck.error!);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }

    startTransition(async () => {
      // Checked on the server too (L2), and the current password is verified there.
      const result = await changePassword(current, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCurrent("");
      setPassword("");
      setConfirm("");
      setDone(true);
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-card border border-line bg-surface p-5 sm:p-6"
    >
      <div>
        <h3 className="text-lg">Change password</h3>
        <p className="mt-0.5 text-sm text-ink-muted">
          You&apos;ll stay signed in here. Any other devices are signed out.
        </p>
      </div>

      <Field label="Current password" htmlFor="current-password">
        <PasswordField
          id="current-password"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </Field>

      <Field label="New password" htmlFor="new-password">
        <PasswordField
          id="new-password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>

      <Field label="Confirm new password" htmlFor="confirm-password">
        <PasswordField
          id="confirm-password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </Field>

      {error && (
        <p className="rounded-md border border-expired-line bg-expired-bg/70 px-3 py-2 text-sm text-expired">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3 pt-1">
        <Button type="submit" pending={pending}>
          {pending ? "Updating…" : "Update password"}
        </Button>
        {done && (
          <span className="inline-flex items-center gap-1.5 text-sm text-approved">
            <CircleCheck className="h-4 w-4" strokeWidth={2} aria-hidden />
            Password updated
          </span>
        )}
      </div>
    </form>
  );
}
