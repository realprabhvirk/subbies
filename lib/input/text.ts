/**
 * Forgiving clean-up for free text: names, company names, trades, addresses.
 *
 * What it does, and only this:
 *   - NFC-normalises (so "é" typed two ways is stored one way)
 *   - drops invisible characters that only ever arrive by copy-paste: control
 *     characters, zero-width spaces, BOMs, soft hyphens and bidi overrides
 *     (the last are also a spoofing trick: "‮ytrap" renders backwards)
 *   - turns every run of whitespace (tabs, newlines, non-breaking spaces)
 *     into one plain space, and trims the ends
 *
 * It does NOT touch capitalisation ("ACME pty ltd" stays as typed), strip
 * punctuation, or remove HTML. Output escaping is React's and the email
 * templates' job (lib/email/template.ts); deleting "<" here would only mangle
 * a legitimate "A<B Electrical" without making anything safer.
 *
 * Zero-width joiner/non-joiner are kept: emoji sequences and several scripts
 * need them to render correctly.
 *
 * Pure: runs in client components (for instant feedback) and in server
 * actions (the real gate), and under `node --test`.
 */

// C0/C1 controls except tab, newline and carriage return; zero-width space;
// LRM/RLM; bidi embeddings and overrides; word joiner and invisible operators, bidi isolates, BOM, soft hyphen.
// Built with a RegExp from escapes so this file holds no invisible characters.
const INVISIBLE = new RegExp(
  "[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\u200B\\u200E\\u200F" +
    "\\u202A-\\u202E\\u2060-\\u2064\\u2066-\\u2069\\uFEFF\\u00AD]",
  "g",
);

/** Single-line text: invisible junk removed, whitespace collapsed, trimmed. */
export function cleanText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.normalize("NFC").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
}

/**
 * Multi-line text (messages, notes, rejection reasons): same invisible-junk
 * removal, Windows line endings unified, trailing spaces on each line and
 * runs of 3+ blank lines tidied, ends trimmed. Inner spacing is left alone.
 */
export function cleanMultiline(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(INVISIBLE, "")
    // Per-line trimEnd rather than /[ \t]+$/gm: that regex backtracks
    // quadratically on a long run of spaces mid-line, and this runs before
    // any length check.
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
