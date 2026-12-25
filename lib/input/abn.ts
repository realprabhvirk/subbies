/**
 * ABN input: accept it however it's written, keep the 11 digits.
 *
 * "12 345 678 901", "12345678901", "12-345-678-901", "12.345.678.901" and
 * "ABN: 12 345 678 901" (pasted from an invoice) all reduce to "12345678901".
 * Only separators and a leading "ABN" label are removed. Any other character
 * stays put, so "12a45678901" still fails the 11-digit check instead of being
 * quietly "fixed" into a different number.
 *
 * Validation itself (11 digits, no checksum) stays in normalizeAbn
 * (lib/contractor-details-logic.ts); this only prepares the string for it.
 */

const MAX_ABN_RAW = 64;

/** Strips separators and an "ABN" label; leaves every other character. */
export function stripAbnInput(raw: string): string {
  if (raw.length > MAX_ABN_RAW) return raw; // fails the 11-digit check as-is
  return raw
    .normalize("NFKC")
    .trim()
    .replace(/^abn\b[\s:#.-]*/i, "")
    .replace(/[\s.\-\u2010-\u2015]/g, "");
}

/**
 * As-you-type grouping, 2-3-3-3: "12345678901" -> "12 345 678 901". Leaves
 * the value alone once it holds anything but digits and separators, so a
 * pasted label or a typo isn't rearranged under the person's cursor.
 */
export function formatAbnAsYouType(raw: string): string {
  if (raw.length > MAX_ABN_RAW) return raw;
  if (/[^\d\s.\-]/.test(raw)) return raw;
  const d = raw.replace(/\D/g, "");
  if (d.length > 11) return raw;
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8), d.slice(8, 11)].filter(Boolean);
  return parts.join(" ");
}

export function isAbnSignificant(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}
