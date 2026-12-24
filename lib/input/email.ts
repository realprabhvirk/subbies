/**
 * Forgiving clean-up for an email address someone typed or pasted.
 *
 * People paste addresses out of email clients, signatures and spreadsheets,
 * so what lands in the box is often one of:
 *   "  Jo@Example.com  "          -> jo@example.com
 *   "mailto:jo@example.com?subject=Hi" -> jo@example.com
 *   "Jo Smith <jo@example.com>"   -> jo@example.com
 *   "<jo@example.com>;"           -> jo@example.com
 *   "jo@example.com." (end of a sentence) -> jo@example.com
 *
 * Everything else is left alone, on purpose. Spaces INSIDE an address are not
 * removed ("jo smith@x.com" would silently become a different, valid-looking
 * inbox), and nothing is guessed (no ".con" -> ".com"). The result still goes
 * through isEmailShaped() everywhere it did before: cleaning never replaces
 * validation, it only runs first.
 *
 * Identity matching (signup/login/reset) layers normalizeEmail() on top of
 * this; contractor and invite addresses use it as-is, so a "+tag" the person
 * typed is kept and the email goes where they asked.
 *
 * Bounded: input over MAX_RAW is returned trimmed and lowercased without any
 * parsing, and then fails the 254-character shape check like any other
 * overlong address, so the trailing-punctuation regex only ever sees 512
 * characters.
 */

const MAX_RAW = 512;

const INVISIBLE = new RegExp("[\\u0000-\\u001F\\u007F\\u200B-\\u200F\\u2060\\uFEFF\\u00AD]", "g");

export function cleanEmailInput(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let s = raw.replace(INVISIBLE, "").trim();
  if (s.length > MAX_RAW) return s.toLowerCase();

  // "Name <addr>" or "<addr>": the address is what's in the angle brackets.
  const open = s.lastIndexOf("<");
  const close = s.indexOf(">", open + 1);
  if (open !== -1 && close !== -1 && s.slice(open + 1, close).includes("@")) {
    s = s.slice(open + 1, close);
  }

  s = s.trim();
  if (/^mailto:/i.test(s)) {
    s = s.slice(7);
    const query = s.indexOf("?"); // mailto:jo@x.com?subject=Hi
    if (query !== -1) s = s.slice(0, query);
  }

  // Wrapping quotes/brackets and trailing sentence punctuation.
  s = s.replace(/^["'(\[<{]+/, "").replace(/["')\]>}.,;:!?]+$/, "");

  return s.trim().toLowerCase();
}
