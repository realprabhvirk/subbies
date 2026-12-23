/**
 * The "does this look like an email address" check used by the forms.
 *
 * The pattern on its own (`[^\s@]+@[^\s@]+\.[^\s@]+`) backtracks
 * quadratically: after the `@`, every dot is a place the `\.` could match, so
 * a long run of dots with no valid ending makes the engine try them all
 * (about 1.4 s for 50 000 characters, minutes for the 1 MB a server action
 * accepts). The public contact form ran it before its rate limit, so one
 * request could pin a server function (ReDoS).
 *
 * The length cap runs first and bounds that work: no real address is longer
 * than 254 characters (RFC 5321's path limit), and at 254 the regex finishes
 * in microseconds. Every address that passed before and is 254 characters or
 * shorter still passes.
 *
 * Pure, so it runs under plain `node --test` and in client components.
 */
export const MAX_EMAIL_LENGTH = 254;

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmailShaped(value: string): boolean {
  return value.length <= MAX_EMAIL_LENGTH && EMAIL_SHAPE.test(value);
}
