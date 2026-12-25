/**
 * Local form drafts: the pure half.
 *
 * Real life interrupts forms: a call comes in, the phone kills the tab in the
 * background, a thumb swipes "back", the laptop lid shuts for three days.
 * A long form should come back as the person left it. The hook in
 * app/components/use-form-draft.ts does the browser work; everything that
 * decides *what* is kept, for how long, and how it's described lives here so
 * it runs under plain `node --test`.
 *
 * Rules (see docs/mobile-app/REAL-LIFE-TESTS.md):
 * - Drafts live in localStorage on this device only, never on the server.
 * - Nothing secret is ever written: no passwords, tokens, codes, card or bank
 *   details. A field whose *name* looks sensitive is dropped even if a form
 *   passes it in by mistake. Files are never stored (they can't be, and
 *   documents are sensitive anyway).
 * - Drafts expire after DRAFT_TTL_MS and are cleared on sign-out.
 */

export const DRAFT_PREFIX = "subbies:draft:v1:";

/** A week: long enough for "came back after the weekend", short enough not to linger. */
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Longest single string kept. The forms that use drafts cap far below this. */
const MAX_STRING_LENGTH = 5000;

export type DraftValue = string | boolean | string[];
export type DraftValues = Record<string, DraftValue>;

export interface StoredDraft<T extends DraftValues = DraftValues> {
  v: 1;
  savedAt: number;
  values: T;
  /**
   * What the form started from when the draft was made (e.g. the saved
   * company profile). If that has changed by the time the draft is restored,
   * someone else edited the record meanwhile, and the person is told.
   */
  base?: T;
}

const SENSITIVE_NAME =
  /pass(word|code|phrase)?|pwd|secret|token|otp|one.?time|verification|\bcode\b|_code$|^code$|cvc|cvv|card|iban|bsb|account.?(no|num)|tfn|ssn|pin$|^pin|api.?key|auth/i;

/** True for a field name that must never be written to a draft. */
export function isSensitiveFieldName(name: string): boolean {
  return SENSITIVE_NAME.test(name);
}

/**
 * Keeps only plain, non-sensitive values: strings (capped), booleans and
 * string arrays. Anything else (Files, objects, numbers from a careless
 * caller) is dropped.
 */
export function sanitizeDraftValues(values: Record<string, unknown>): DraftValues {
  const out: DraftValues = {};
  for (const [key, value] of Object.entries(values)) {
    if (isSensitiveFieldName(key)) continue;
    if (typeof value === "string") {
      out[key] = value.slice(0, MAX_STRING_LENGTH);
    } else if (typeof value === "boolean") {
      out[key] = value;
    } else if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
      out[key] = (value as string[]).slice(0, 200).map((v) => v.slice(0, 200));
    }
  }
  return out;
}

function sameValue(a: DraftValue | undefined, b: DraftValue | undefined): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const sa = [...a].sort();
    const sb = [...b].sort();
    return sa.every((v, i) => v === sb[i]);
  }
  if (typeof a === "string" && typeof b === "string") return a.trim() === b.trim();
  return a === b;
}

/** True when `values` differs from `initial` in any kept field (whitespace-only edits don't count). */
export function draftDiffers(values: DraftValues, initial: DraftValues): boolean {
  const keys = new Set([...Object.keys(values), ...Object.keys(initial)]);
  for (const key of keys) {
    if (isSensitiveFieldName(key)) continue;
    if (!sameValue(values[key], initial[key])) return true;
  }
  return false;
}

export function encodeDraft(values: DraftValues, now: number, base?: DraftValues): string {
  const stored: StoredDraft = {
    v: 1,
    savedAt: now,
    values: sanitizeDraftValues(values),
    ...(base ? { base: sanitizeDraftValues(base) } : {}),
  };
  return JSON.stringify(stored);
}

/**
 * Reads a stored draft back. Returns null for anything malformed, from a
 * different version, from the future (clock skew beyond a minute), or older
 * than `ttlMs`: the caller should then delete the key.
 */
export function decodeDraft(
  raw: string | null | undefined,
  now: number,
  ttlMs = DRAFT_TTL_MS,
): StoredDraft | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const p = parsed as Partial<StoredDraft>;
  if (p.v !== 1 || typeof p.savedAt !== "number" || !p.values || typeof p.values !== "object") {
    return null;
  }
  if (p.savedAt > now + 60_000) return null;
  if (now - p.savedAt > ttlMs) return null;
  return {
    v: 1,
    savedAt: p.savedAt,
    values: sanitizeDraftValues(p.values as Record<string, unknown>),
    ...(p.base && typeof p.base === "object"
      ? { base: sanitizeDraftValues(p.base as Record<string, unknown>) }
      : {}),
  };
}

/** "just now", "5 minutes ago", "3 hours ago", "3 days ago". */
export function describeDraftAge(savedAt: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - savedAt) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

/** The storage key for one form. `scope` keeps one account's drafts away from another's on a shared device. */
export function draftKey(form: string, scope?: string | null): string {
  return `${DRAFT_PREFIX}${form}${scope ? `:${scope}` : ""}`;
}

/** Every draft key among `keys` (for clearing them all on sign-out). */
export function draftKeysIn(keys: Iterable<string>): string[] {
  return [...keys].filter((k) => k.startsWith(DRAFT_PREFIX));
}
