/**
 * What a session proves about how its owner signed in, read from the JWT's
 * `amr` claim (authentication methods: [{ method, timestamp }]).
 *
 * Setting a password WITHOUT the current one is only allowed for a session
 * that came from an emailed link (a password reset, a one-time code or a magic
 * link) within the last hour. That is proof of owning the inbox. An ordinary
 * password session (someone who logged in, or a session copied off an
 * unattended computer) has to go through Settings and type the current
 * password instead.
 *
 * Pure and dependency-free so it can be tested under plain `node --test`.
 */
const EMAIL_LINK_METHODS = new Set(["recovery", "otp", "magiclink"]);

/** How long after clicking the emailed link the new password can be set. */
export const EMAIL_LINK_WINDOW_SECONDS = 60 * 60;

export function isFreshEmailLinkSession(amr: unknown, nowMs: number): boolean {
  if (!Array.isArray(amr)) return false;
  const now = Math.floor(nowMs / 1000);
  return amr.some((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const { method, timestamp } = entry as { method?: unknown; timestamp?: unknown };
    if (typeof method !== "string" || !EMAIL_LINK_METHODS.has(method)) return false;
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return false;
    const age = now - timestamp;
    // A few minutes of clock skew is fine; anything older than the window isn't.
    return age >= -300 && age <= EMAIL_LINK_WINDOW_SECONDS;
  });
}
