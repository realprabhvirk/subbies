/**
 * The login page's "Last used" badge and the Google sign-in preflight.
 *
 * Pure and dependency-free so it runs under plain `node --test`. The browser
 * bits (localStorage, fetch) live in the login page; this only decides what
 * the values mean.
 */

export type SignInMethod = "google" | "email";

/**
 * localStorage key for the method of the last successful sign-in.
 *
 * Only ever holds the literal "google" or "email". Never the address, never
 * anything typed into the form: this is a hint for the button badge, nothing
 * more, and it's readable by any script on the origin.
 */
export const LAST_SIGN_IN_METHOD_KEY = "subbies:last-sign-in-method";

/** Reads a stored value back, discarding anything that isn't a known method. */
export function parseSignInMethod(value: unknown): SignInMethod | null {
  return value === "google" || value === "email" ? value : null;
}

/**
 * Whether Supabase reports the Google provider as switched on, from the JSON
 * its public `GET /auth/v1/settings` endpoint returns
 * (`{ external: { google: true, ... } }`).
 *
 * Checked before sending anyone to Google: when the provider is off, the
 * authorize endpoint answers with a bare JSON error page, which is a dead end
 * for the person clicking. Anything unexpected reads as "not enabled".
 */
export function isGoogleEnabled(settings: unknown): boolean {
  if (!settings || typeof settings !== "object") return false;
  const external = (settings as { external?: unknown }).external;
  if (!external || typeof external !== "object") return false;
  return (external as { google?: unknown }).google === true;
}

/**
 * The URL Supabase sends the browser back to after Google.
 *
 * `flow=oauth` lets the shared callback route send a failure to the login
 * page's Google message rather than the email-confirmation one. `next` is
 * re-checked by the callback (safeRedirectPath), so it can't be an open
 * redirect even if this were handed something odd.
 */
export function oauthCallbackUrl(origin: string, next: string): string {
  const params = new URLSearchParams({ next, flow: "oauth" });
  return `${origin}/auth/callback?${params.toString()}`;
}
