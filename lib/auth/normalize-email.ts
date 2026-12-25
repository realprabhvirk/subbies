/**
 * Normalizes an email address for account identity — signup, login, and
 * password reset should all compare emails through this, not the raw string
 * the user typed.
 *
 * Two things happen:
 *   1. The whole address is lowercased.
 *   2. For a fixed set of providers that treat `+tag` as a routable alias to
 *      the same inbox (Gmail and Outlook/Hotmail's family), everything from
 *      the first `+` to the `@` is stripped from the local part.
 *
 * Deliberately narrow. This does NOT:
 *   - strip `+tags` for any domain outside the fixed list — plenty of
 *     providers treat `+` as a literal character, not an alias marker, and
 *     stripping it there would silently merge two genuinely different inboxes
 *   - touch dot-handling (Gmail also ignores dots in the local part, e.g.
 *     `p.rabh@gmail.com` == `prabh@gmail.com`, but that's a separate, riskier
 *     rule not in scope here)
 *   - validate that the input is a well-formed email at all — the forms
 *     calling this already do that (`type="email" required`), and Supabase
 *     re-validates server-side regardless
 *
 * Safe to import from client components — no server-only dependencies.
 */

import { cleanEmailInput } from "../input/email.ts";

/** Domains where `local+tag@domain` and `local@domain` deliver to the same inbox. */
const ALIAS_TAG_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
]);

export function normalizeEmail(email: string): string {
  // Trims, lowercases, and unwraps pasted forms ("Name <a@b.com>",
  // "mailto:a@b.com"): see lib/input/email.ts.
  const lowered = cleanEmailInput(email);

  const atIndex = lowered.indexOf("@");
  if (atIndex === -1) return lowered; // not shaped like an email — nothing more to do

  const local = lowered.slice(0, atIndex);
  const domain = lowered.slice(atIndex + 1);

  if (!ALIAS_TAG_DOMAINS.has(domain)) return `${local}@${domain}`;

  const plusIndex = local.indexOf("+");
  const strippedLocal = plusIndex === -1 ? local : local.slice(0, plusIndex);
  const wouldNormalizeTo = `${strippedLocal}@${domain}`;

  return wouldNormalizeTo;
}

/**
 * The key the trial ledger (used_trial_emails) is stored and looked up
 * under. Stricter than normalizeEmail on purpose, and ONLY used for the
 * ledger: Gmail also ignores dots in the local part and treats
 * googlemail.com as gmail.com, so `j.o.e+x@googlemail.com` and
 * `joe@gmail.com` are one inbox and must share one trial.
 *
 * Not used for signup or login matching: accounts already exist under
 * their dotted address, and folding dots there would stop them logging in.
 */
const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

export function trialLedgerKey(email: string): string {
  const normalized = normalizeEmail(email);
  const atIndex = normalized.indexOf("@");
  if (atIndex === -1) return normalized;
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (!GMAIL_DOMAINS.has(domain)) return normalized;
  const plusIndex = local.indexOf("+");
  const base = (plusIndex === -1 ? local : local.slice(0, plusIndex)).replace(/\./g, "");
  return base ? `${base}@gmail.com` : normalized;
}
