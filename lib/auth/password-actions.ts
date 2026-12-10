"use server";

import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { validatePassword } from "@/lib/auth/password-policy";
import { isFreshEmailLinkSession } from "@/lib/auth/session-proof";
import { checkRateLimit, RATE_LIMITS, TOO_MANY_REQUESTS_MESSAGE } from "@/lib/rate-limit";

export type SetPasswordResult = { ok: true } | { ok: false; error: string };

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Signs out every OTHER session of this user (a lost phone, a shared PC). Best-effort. */
async function signOutOtherSessions(supabase: ServerClient): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: "others" });
  } catch (err) {
    console.error("password change: couldn't sign out other sessions", { err: String(err) });
  }
}

/**
 * Checks a password against the account without touching the caller's own
 * session: a throwaway client that keeps nothing, signs in, and signs that
 * probe session straight back out.
 */
async function passwordIsCorrect(email: string, userId: string, password: string): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return false;
  const probe = createSupabaseJsClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await probe.auth.signInWithPassword({ email, password });
  if (error || !data.session) return false;
  await probe.auth.signOut({ scope: "local" }).catch(() => {});
  return data.user?.id === userId;
}

/**
 * Reset-password page: sets a new password WITHOUT the current one. Only for a
 * session that came from the emailed reset link in the last hour (the JWT's
 * `amr` says so, see lib/auth/session-proof.ts). Before this check, any
 * signed-in session could change the password with no proof, so someone
 * with a few minutes on an unattended, logged-in computer could lock the
 * owner out of their account.
 *
 * L2: the password rule (8 characters, common passwords blocked, see
 * lib/auth/password-policy.ts) is checked here on the server, not only in the
 * browser. Supabase's own minimum (Auth settings) should be 8 to match.
 */
export async function saveNewPassword(password: unknown): Promise<SetPasswordResult> {
  if (typeof password !== "string") return { ok: false, error: "Enter a new password." };

  const check = validatePassword(password);
  if (!check.ok) return { ok: false, error: check.error ?? "Pick a stronger password." };

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return { ok: false, error: "This reset link has expired. Request a new one." };
  }
  if (!isFreshEmailLinkSession(claimsData.claims.amr, Date.now())) {
    return {
      ok: false,
      error:
        "For your security, this page only works straight after you open a reset link. Request a new link, or change your password in Settings using your current one.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, error: error.message };
  await signOutOtherSessions(supabase);
  return { ok: true };
}

/**
 * Settings → Change password: the current password is required, checked on
 * the server, and wrong guesses are rate-limited per account. On success every
 * other session is signed out; this one stays signed in.
 */
export async function changePassword(
  currentPassword: unknown,
  newPassword: unknown,
): Promise<SetPasswordResult> {
  if (typeof currentPassword !== "string" || !currentPassword) {
    return { ok: false, error: "Enter your current password." };
  }
  if (typeof newPassword !== "string") return { ok: false, error: "Enter a new password." };

  const check = validatePassword(newPassword);
  if (!check.ok) return { ok: false, error: check.error ?? "Pick a stronger password." };
  if (newPassword === currentPassword) {
    return { ok: false, error: "Choose a new password that's different from your current one." };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  const email = claimsData?.claims?.email;
  if (!userId || typeof email !== "string" || !email) {
    return { ok: false, error: "Your session has expired. Log in again." };
  }

  if (!(await checkRateLimit(RATE_LIMITS.passwordChange, userId))) {
    return { ok: false, error: TOO_MANY_REQUESTS_MESSAGE };
  }

  if (!(await passwordIsCorrect(email, userId, currentPassword))) {
    return { ok: false, error: "Your current password isn't right." };
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { ok: false, error: error.message };
  await signOutOtherSessions(supabase);
  return { ok: true };
}
