/**
 * Counts and durations, typed the way people say them.
 *
 *   parseDurationMonths: "12" · "12 months" · "12mths" · "18m" · "1 year" ·
 *                        "2 yrs" · "1.5 years" · "1 year 6 months" -> months
 *   parseDayCount:       "45" · "45 days" · "6 weeks" · "1,000" -> days
 *
 * Commas, spaces and a trailing unit are fine; anything else (negative
 * numbers, fractions that don't land on a whole month/day, script) is refused.
 * Range limits are NOT applied here: each caller keeps its own (1-120 months,
 * 0/1-3650 days) and checks the parsed number against them exactly as before.
 */

export type CountResult =
  | { ok: true; value: null } // empty
  | { ok: true; value: number }
  | { ok: false };

const MAX_RAW = 40;

function prepare(raw: unknown): string | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? String(raw) : null;
  if (typeof raw !== "string" || raw.length > MAX_RAW * 4) return null;
  const s = raw.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  return s.length > MAX_RAW ? null : s;
}

/** "1,000" -> 1000; "1.5" -> 1.5; anything else -> NaN. */
function toNumber(s: string): number {
  const compact = s.replace(/[,\s]/g, "");
  return /^\d+(\.\d+)?$/.test(compact) ? Number(compact) : NaN;
}

function whole(n: number): CountResult {
  return Number.isInteger(n) && n >= 0 ? { ok: true, value: n } : { ok: false };
}

const NUM = "(\\d[\\d,]{0,8}(?:\\.\\d{1,2})?)";
const MONTH_UNIT = "(?:m|mo|mos|mth|mths|mnth|mnths|month|months)";
const YEAR_UNIT = "(?:y|yr|yrs|year|years)";

const MONTHS_ONLY = new RegExp(`^${NUM} ?${MONTH_UNIT}?$`);
const YEARS_ONLY = new RegExp(`^${NUM} ?${YEAR_UNIT}$`);
const YEARS_MONTHS = new RegExp(`^${NUM} ?${YEAR_UNIT},? ?(?:and )?${NUM} ?${MONTH_UNIT}$`);

export function parseDurationMonths(raw: unknown): CountResult {
  const s = prepare(raw);
  if (s === null) return { ok: false };
  if (s === "") return { ok: true, value: null };

  let m = YEARS_MONTHS.exec(s);
  if (m) return whole(toNumber(m[1]) * 12 + toNumber(m[2]));
  m = YEARS_ONLY.exec(s);
  if (m) return whole(toNumber(m[1]) * 12);
  m = MONTHS_ONLY.exec(s);
  if (m) return whole(toNumber(m[1]));
  return { ok: false };
}

const DAY_UNIT = "(?:d|day|days)";
const WEEK_UNIT = "(?:w|wk|wks|week|weeks)";
const DAYS_ONLY = new RegExp(`^${NUM} ?${DAY_UNIT}?$`);
const WEEKS_ONLY = new RegExp(`^${NUM} ?${WEEK_UNIT}$`);

export function parseDayCount(raw: unknown): CountResult {
  const s = prepare(raw);
  if (s === null) return { ok: false };
  if (s === "") return { ok: true, value: null };

  let m = WEEKS_ONLY.exec(s);
  if (m) return whole(toNumber(m[1]) * 7);
  m = DAYS_ONLY.exec(s);
  if (m) return whole(toNumber(m[1]));
  return { ok: false };
}
