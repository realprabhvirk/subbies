/**
 * One password rule, used by every form that sets a password — signup,
 * password reset, and change-password — so the UI, the three forms, and the
 * error messages can't drift apart (they previously all said "8" while the
 * server allowed 6).
 *
 * Deliberately light: a length floor plus a block on the handful of passwords
 * that show up at the top of every breach corpus. It is NOT a strength meter
 * and NOT the last line of defence — Supabase's own password policy (minimum
 * length and leaked-password protection, set in the dashboard) is the
 * server-side enforcement. This just stops the obviously-bad ones early with a
 * clear message.
 *
 * Pure and dependency-free so it runs under `node --test` and in the browser.
 */

/** 8, the floor NIST recommends when paired with a common-password block (below). */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * Lowercased passwords that are never acceptable regardless of length: the
 * ones at the top of every breach list. With an 8-character floor that has to
 * include the common 8 and 9 character ones ("12345678", "iloveyou", …), not
 * just the long-but-obvious ones. Single repeated characters ("11111111") are
 * caught by the rule in validatePassword instead.
 */
const BLOCKLIST = new Set([
  // 8 and 9 characters
  "12345678",
  "123456789",
  "87654321",
  "12341234",
  "12121212",
  "11223344",
  "1q2w3e4r",
  "1qaz2wsx",
  "abc12345",
  "abcd1234",
  "abcdefgh",
  "qwerty12",
  "qwerty123",
  "qwertyui",
  "asdfghjk",
  "asdf1234",
  "zaq12wsx",
  "iloveyou",
  "iloveyou1",
  "sunshine",
  "princess",
  "football",
  "baseball",
  "superman",
  "starwars",
  "trustno1",
  "letmein1",
  "welcome1",
  "password!",
  "p@ssw0rd",
  "p@ssword",
  "pa55word",
  "monkey123",
  "dragon123",
  "subbies1",
  "subbies12",
  // 10 and over
  "password",
  "password1",
  "password12",
  "password123",
  "password1234",
  "passw0rd",
  "qwertyuiop",
  "1234567890",
  "12345678910",
  "letmein123",
  "iloveyou123",
  "admin12345",
  "welcome123",
  "changeme123",
  "subbies123",
]);

export interface PasswordCheck {
  ok: boolean;
  error?: string;
}

export function validatePassword(password: string): PasswordCheck {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  }
  if (BLOCKLIST.has(password.toLowerCase())) {
    return { ok: false, error: "That password is too common. Pick something harder to guess." };
  }
  // A single repeated character ("aaaaaaaa") clears the length floor but is
  // trivially guessable.
  if (/^(.)\1+$/.test(password)) {
    return { ok: false, error: "Pick something harder to guess." };
  }
  return { ok: true };
}
