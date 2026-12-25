/**
 * Dates typed the way Australians write them.
 *
 * Day first, always: 3/6/2027 is 3 June, never March 6. Accepted:
 *   3/6/2027 · 03/06/2027 · 3-6-27 · 3.6.2027 · 3 6 2027
 *   03062027 · 030627 (no separators)
 *   3 Jun 2027 · 3rd June 27 · June 3, 2027
 *   2027-06-03 (ISO, which is also what the native date picker hands over)
 * Two-digit years are 20yy: every date here (expiries, project dates) is
 * this century.
 *
 * Every result is checked to be a real calendar date (31/2 is refused, not
 * rolled into March). parseDateInput returns ISO yyyy-mm-dd, the only form
 * the server stores and the existing validators (isValidApprovalExpiry etc.)
 * accept, so those checks keep running at full strength after this.
 *
 * describeDate() is the "show it back" half: the form prints
 * "Reads as Thu 3 Jun 2027" under the box so nobody has to wonder which way
 * round a date was read.
 */

export type DateResult =
  | { ok: true; iso: null } // empty
  | { ok: true; iso: string }
  | { ok: false; error: string };

export const DATE_ERROR = "Enter a date like 3/6/2027.";
const MAX_DATE_RAW = 40;

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function fullYear(y: string): number {
  return y.length === 2 ? 2000 + Number(y) : Number(y);
}

function build(year: number, month: number, day: number): DateResult {
  if (!Number.isInteger(year) || year < 1900 || year > 2200) return { ok: false, error: DATE_ERROR };
  if (!Number.isInteger(month) || month < 1 || month > 12) return { ok: false, error: DATE_ERROR };
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(year, month)) {
    return { ok: false, error: "That date doesn't exist. Check the day and month." };
  }
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { ok: true, iso };
}

// Each pattern is anchored with bounded quantifiers: no backtracking blow-up.
const ISO = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/;
const DMY = /^(\d{1,2})[\s/.\-]{1,3}(\d{1,2})[\s/.\-]{1,3}(\d{2}|\d{4})$/;
const D_MON_Y = /^(\d{1,2})(?:st|nd|rd|th)?[\s/.\-,]{0,3}([a-z]{3,9})\.?[\s/.\-,]{0,3}(\d{2}|\d{4})$/;
const MON_D_Y = /^([a-z]{3,9})\.?[\s/.\-]{0,3}(\d{1,2})(?:st|nd|rd|th)?[\s,]{0,3}(\d{2}|\d{4})$/;

export function parseDateInput(raw: unknown): DateResult {
  if (typeof raw !== "string") return { ok: false, error: DATE_ERROR };
  if (raw.length > MAX_DATE_RAW * 4) return { ok: false, error: DATE_ERROR };
  const s = raw.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  if (s === "") return { ok: true, iso: null };
  if (s.length > MAX_DATE_RAW) return { ok: false, error: DATE_ERROR };

  let m = ISO.exec(s);
  if (m) return build(Number(m[1]), Number(m[2]), Number(m[3]));

  m = DMY.exec(s);
  if (m) return build(fullYear(m[3]), Number(m[2]), Number(m[1]));

  if (/^\d{8}$/.test(s)) {
    const dmy = build(Number(s.slice(4)), Number(s.slice(2, 4)), Number(s.slice(0, 2)));
    if (dmy.ok) return dmy;
    // 20270603: year first, only when the day-first reading is impossible.
    const ymd = build(Number(s.slice(0, 4)), Number(s.slice(4, 6)), Number(s.slice(6)));
    return ymd.ok ? ymd : dmy;
  }
  if (/^\d{6}$/.test(s)) {
    return build(2000 + Number(s.slice(4)), Number(s.slice(2, 4)), Number(s.slice(0, 2)));
  }

  m = D_MON_Y.exec(s);
  if (m && MONTHS[m[2]]) return build(fullYear(m[3]), MONTHS[m[2]], Number(m[1]));

  m = MON_D_Y.exec(s);
  if (m && MONTHS[m[1]]) return build(fullYear(m[3]), MONTHS[m[1]], Number(m[2]));

  return { ok: false, error: DATE_ERROR };
}

function utcDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "Thu 3 Jun 2027". Built by hand rather than with Intl so the server and
 * every browser print exactly the same thing (ICU versions disagree on
 * en-AU's short months: "Jun" vs "June"), and computed in UTC so the day
 * never shifts with the viewer's time zone.
 */
export function describeDate(iso: string): string {
  const d = utcDate(iso);
  if (!d) return iso;
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** ISO -> "3/6/2027", how the box shows a date it was given. */
export function isoToInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])}/${Number(m[2])}/${m[1]}`;
}
