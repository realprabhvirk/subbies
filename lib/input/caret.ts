/**
 * Keeping the caret where the person left it when a formatter re-spaces the
 * value under them (phone, ABN). Pure so it can be tested without a DOM.
 *
 * The rule: count the "significant" characters (digits, a leading +) before
 * the caret in what they typed, then put the caret after that many
 * significant characters in the formatted result. Formatters only add or
 * remove separators, so the count survives.
 *
 * Backspace over a separator is the classic trap: the browser deletes the
 * space, the formatter puts it straight back, and the key appears dead. When
 * a deletion leaves the significant characters unchanged, the significant
 * character before the caret is removed too (or after it, for Delete).
 */

export interface CaretEdit {
  value: string;
  caret: number;
}

function countSignificant(s: string, end: number, isSig: (ch: string) => boolean): number {
  let n = 0;
  for (let i = 0; i < end && i < s.length; i++) if (isSig(s[i])) n++;
  return n;
}

function positionAfter(s: string, count: number, isSig: (ch: string) => boolean): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < s.length; i++) {
    if (isSig(s[i])) {
      seen++;
      if (seen === count) return i + 1;
    }
  }
  return s.length;
}

function significantOnly(s: string, isSig: (ch: string) => boolean): string {
  let out = "";
  for (const ch of s) if (isSig(ch)) out += ch;
  return out;
}

export function reformatWithCaret(
  previous: string,
  typed: string,
  caret: number,
  inputType: string | undefined,
  format: (raw: string) => string,
  isSig: (ch: string) => boolean,
): CaretEdit {
  let raw = typed;
  let at = caret;

  const deleting = inputType === "deleteContentBackward" || inputType === "deleteContentForward";
  if (deleting && significantOnly(raw, isSig) === significantOnly(previous, isSig) && raw !== previous) {
    // Only a separator went. Take the neighbouring significant character too.
    if (inputType === "deleteContentBackward") {
      let i = at - 1;
      while (i >= 0 && !isSig(raw[i])) i--;
      if (i >= 0) {
        raw = raw.slice(0, i) + raw.slice(i + 1);
        at = i;
      }
    } else {
      let i = at;
      while (i < raw.length && !isSig(raw[i])) i++;
      if (i < raw.length) raw = raw.slice(0, i) + raw.slice(i + 1);
    }
  }

  const value = format(raw);
  if (value === raw) return { value, caret: at };
  const count = countSignificant(raw, at, isSig);
  return { value, caret: positionAfter(value, count, isSig) };
}
