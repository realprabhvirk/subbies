/**
 * Phone numbers: type them however you like, we store one canonical form.
 *
 * Australian numbers are the primary case. All of these are the same number
 * and all store as "+61412345678", shown as "0412 345 678":
 *   0412345678 · 0412 345 678 · 0412-345-678 · (04) 1234 5678 · 412 345 678
 *   +61 412 345 678 · +61 (0) 412 345 678 · 61412345678 · 0011 61 412 345 678
 *   "Mob: 0412 345 678" (labels around the number are ignored)
 *
 * Canonical (what's stored):
 *   - AU mobile/landline: E.164, "+61" + 9 digits ("+61298765432")
 *   - 13 / 1300 / 1800 numbers: the national digits ("1300123456"). These
 *     can't be dialled from overseas, so an E.164 form would be a lie.
 *   - Overseas, entered with + / 00 / 0011: E.164 ("+442079460958")
 *   - A bare 10-digit number that can't be Australian but fits the North
 *     American plan (6045550142) is read as +1. The form says so back to the
 *     person ("Reads as +1 604 555 0142") before they save, so a wrong guess
 *     is visible, not silent.
 *
 * Anything else is refused with a message saying what would work. The parser
 * is bounded (MAX_RAW) and does no regex backtracking: it pulls the digits out
 * and decides on their count and prefix.
 */

export type PhoneKind = "au" | "au-special" | "intl";

export type PhoneResult =
  | { ok: true; value: null } // empty: the field is optional everywhere
  | { ok: true; value: string; display: string; kind: PhoneKind }
  | { ok: false; error: string };

/** Longer than any number plus a label someone might paste ("Mobile: …"). */
export const MAX_PHONE_RAW = 64;

export const PHONE_ERROR =
  "Enter a phone number like 0412 345 678. For overseas numbers, start with + and the country code.";

/** NFKC turns full-width digits (０４１２) and similar into ASCII. */
function prepare(raw: string): string {
  return raw.normalize("NFKC");
}

function digitsOf(s: string): string {
  let out = "";
  for (const ch of s) if (ch >= "0" && ch <= "9") out += ch;
  return out;
}

/** The first digit-or-plus character is a "+" (so "Mob: +61…" counts). */
function leadingPlus(s: string): boolean {
  for (const ch of s) {
    if (ch === "+") return true;
    if (ch >= "0" && ch <= "9") return false;
  }
  return false;
}

/** 9-digit Australian national significant number: landline 2/3/7/8, mobile 4, UPT 5. */
function isAuNsn(nsn: string): boolean {
  return nsn.length === 9 && "234578".includes(nsn[0]);
}

function isNanp(ten: string): boolean {
  // NPA and exchange both start 2-9.
  return ten.length === 10 && ten[0] >= "2" && ten[3] >= "2";
}

function auDisplay(nsn: string): string {
  if (nsn[0] === "4" || nsn[0] === "5") {
    return `0${nsn.slice(0, 3)} ${nsn.slice(3, 6)} ${nsn.slice(6)}`;
  }
  return `0${nsn[0]} ${nsn.slice(1, 5)} ${nsn.slice(5)}`;
}

function specialDisplay(d: string): string {
  if (d.length === 6) return `${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4)}`;
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
}

function intlDisplay(d: string): string {
  if (d[0] === "1" && d.length === 11) {
    return `+1 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  }
  return `+${d}`;
}

function au(nsn: string): PhoneResult {
  return { ok: true, value: `+61${nsn}`, display: auDisplay(nsn), kind: "au" };
}

function intl(d: string): PhoneResult {
  if (d.length < 8 || d.length > 15) return { ok: false, error: PHONE_ERROR };
  if (d.startsWith("61")) {
    const nsn = d.slice(2).replace(/^0/, ""); // +61 (0) 4…
    return isAuNsn(nsn) ? au(nsn) : { ok: false, error: PHONE_ERROR };
  }
  if (d[0] === "1" && !(d.length === 11 && isNanp(d.slice(1)))) {
    return { ok: false, error: PHONE_ERROR };
  }
  return { ok: true, value: `+${d}`, display: intlDisplay(d), kind: "intl" };
}

/** The real decision. Used by every server action that saves a phone number. */
export function parsePhone(raw: unknown): PhoneResult {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: PHONE_ERROR };
  if (raw.length > MAX_PHONE_RAW * 4) return { ok: false, error: PHONE_ERROR };
  const s = prepare(raw).trim();
  if (s === "") return { ok: true, value: null };
  if (s.length > MAX_PHONE_RAW) return { ok: false, error: PHONE_ERROR };

  let d = digitsOf(s);
  if (d.length === 0) return { ok: false, error: PHONE_ERROR };

  if (leadingPlus(s)) return intl(d);
  // International dialling prefixes: 0011 from Australia, 00 from most places.
  if (d.startsWith("0011")) return intl(d.slice(4));
  if (d.startsWith("00")) return intl(d.slice(2));

  if (d[0] === "0") {
    const nsn = d.slice(1);
    return isAuNsn(nsn) ? au(nsn) : { ok: false, error: PHONE_ERROR };
  }

  // 13 xx xx, 1300 / 1800 xxx xxx
  if (
    (d.length === 6 && d.startsWith("13")) ||
    (d.length === 10 && (d.startsWith("1300") || d.startsWith("1800")))
  ) {
    return { ok: true, value: d, display: specialDisplay(d), kind: "au-special" };
  }

  // 61 4xx xxx xxx typed without the +
  if (d.length === 11 && d.startsWith("61") && isAuNsn(d.slice(2))) return au(d.slice(2));
  // 412 345 678: the leading 0 left off
  if (isAuNsn(d)) return au(d);
  // 604 555 0142 / 1 604 555 0142: can't be Australian, fits North America
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  if (isNanp(d)) return intl(`1${d}`);

  return { ok: false, error: PHONE_ERROR };
}

/**
 * For display of a stored value: the canonical number formatted, or — for a
 * number saved before canonical storage existed — exactly what was saved.
 */
export function formatPhone(stored: string | null | undefined): string {
  if (!stored) return "";
  const parsed = parsePhone(stored);
  return parsed.ok && parsed.value !== null ? parsed.display : stored;
}

/** A tel: href for a stored value, or null if it isn't a number we understand. */
export function phoneHref(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const parsed = parsePhone(stored);
  return parsed.ok && parsed.value !== null ? `tel:${parsed.value}` : null;
}

// --- as-you-type ------------------------------------------------------------

function group(d: string, sizes: number[]): string {
  const parts: string[] = [];
  let i = 0;
  for (const size of sizes) {
    if (i >= d.length) break;
    parts.push(d.slice(i, i + size));
    i += size;
  }
  if (i < d.length) parts.push(d.slice(i));
  return parts.join(" ");
}

function groupNsn(nsn: string): string {
  if (nsn === "") return "";
  if (nsn[0] === "4" || nsn[0] === "5") return group(nsn, [3, 3, 3]);
  return group(nsn, [1, 4, 4]);
}

/**
 * Re-spaces what's in the box on every keystroke, so 0412345678 reads
 * "0412 345 678" by the time the last digit lands. Only ever moves spaces:
 * the digits, and a leading +, are exactly what was typed, so the caret
 * logic in caret.ts can map positions by counting them.
 *
 * Doesn't fight the person: anything with letters in it (a label, an
 * extension) is left exactly as typed until they leave the field.
 */
export function formatPhoneAsYouType(raw: string): string {
  if (raw.length > MAX_PHONE_RAW) return raw;
  if (/[^\d\s+\-().]/.test(raw)) return raw; // letters etc: hands off while typing
  const plus = raw.trimStart().startsWith("+");
  const d = digitsOf(raw);
  if (d === "") return plus ? "+" : "";
  if (d.length > 15) return raw;

  if (plus) {
    if (d.startsWith("61")) {
      const rest = d.slice(2);
      if (rest === "") return "+61";
      if (rest[0] === "0") return `+61 ${rest}`; // the "(0)" case: leave it to the blur
      return `+61 ${groupNsn(rest)}`;
    }
    if (d[0] === "1") return d.length === 1 ? "+1" : `+1 ${group(d.slice(1), [3, 3, 4])}`;
    return `+${d}`;
  }

  if (d.startsWith("00")) return d; // 0011 61 …: settled on blur
  if (d[0] === "0") {
    if (d.length === 1) return "0";
    if (d[1] === "4" || d[1] === "5") return group(d, [4, 3, 3]);
    return group(d, [2, 4, 4]);
  }
  if (d.startsWith("1300") || d.startsWith("1800")) return group(d, [4, 3, 3]);
  if (d.startsWith("130") || d.startsWith("180")) return d;
  if (d.startsWith("13") && d.length <= 6) return group(d, [2, 2, 2]);
  if (d[0] === "4" && d.length <= 9) return group(d, [3, 3, 3]);
  return group(d, [3, 3, 4]);
}

/** What counts as "typed" (vs formatting) for caret mapping. */
export function isPhoneSignificant(ch: string): boolean {
  return (ch >= "0" && ch <= "9") || ch === "+";
}
