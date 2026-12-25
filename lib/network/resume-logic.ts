/**
 * Coming back to a tab that's been sitting there (scenario 12: "come back
 * three days later to the same screen").
 *
 * When a hidden tab becomes visible again after a while, the data on screen
 * may be stale and the session may have expired. Short glances away (checking
 * a text) shouldn't trigger a refetch; a real absence should. Pure, so it runs
 * under plain `node --test`.
 */

/** Hidden for at least this long counts as "been away". */
export const RESUME_REVALIDATE_AFTER_MS = 5 * 60 * 1000;

export function shouldRevalidateOnReturn(
  hiddenAt: number | null,
  now: number,
  thresholdMs = RESUME_REVALIDATE_AFTER_MS,
): boolean {
  if (hiddenAt === null) return false;
  return now - hiddenAt >= thresholdMs;
}

/**
 * The login URL that brings someone back to exactly where they were once they
 * sign in again. Only a same-origin path ever goes in (the login page checks
 * it again with safeRedirectPath).
 */
export function reloginHref(pathname: string, search: string): string {
  const back = `${pathname}${search}`;
  const params = new URLSearchParams({ redirectTo: back, reason: "expired" });
  return `/login?${params.toString()}`;
}

/**
 * True when the request carried a Supabase auth cookie (sb-<ref>-auth-token,
 * possibly chunked as .0, .1, …). If it did but the session didn't verify,
 * the person *was* signed in and it expired, which deserves a different
 * message on the login page from "you're not signed in".
 */
export function hasSupabaseAuthCookie(cookieNames: Iterable<string>): boolean {
  for (const name of cookieNames) {
    if (/^sb-.+-auth-token(\.\d+)?$/.test(name)) return true;
  }
  return false;
}
