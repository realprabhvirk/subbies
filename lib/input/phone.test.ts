import test from "node:test";
import assert from "node:assert/strict";

import {
  formatPhone,
  formatPhoneAsYouType,
  isPhoneSignificant,
  parsePhone,
  phoneHref,
  PHONE_ERROR,
} from "./phone.ts";
import { reformatWithCaret } from "./caret.ts";

function canonical(raw: string): string | null {
  const r = parsePhone(raw);
  assert.ok(r.ok, `expected ${JSON.stringify(raw)} to parse`);
  return r.value;
}

test("every common way of writing one AU mobile stores the same E.164 value", () => {
  for (const raw of [
    "0412345678",
    "0412 345 678",
    "0412-345-678",
    "(04) 1234 5678",
    "04 12 34 56 78",
    "412 345 678",
    "+61 412 345 678",
    "+61412345678",
    "+61 (0) 412 345 678",
    "+61 0412 345 678",
    "61412345678",
    "0011 61 412 345 678",
    "  0412 345 678  ",
    "Mob: 0412 345 678",
    "０４１２３４５６７８", // full-width digits
  ]) {
    assert.equal(canonical(raw), "+61412345678", raw);
  }
});

test("AU landlines store as E.164 and display as 0X XXXX XXXX", () => {
  assert.equal(canonical("(02) 9876 5432"), "+61298765432");
  assert.equal(canonical("02-9876-5432"), "+61298765432");
  assert.equal(canonical("+61 2 9876 5432"), "+61298765432");
  assert.equal(canonical("03 9123 4567"), "+61391234567");
  assert.equal(canonical("08 8123 4567"), "+61881234567");
  assert.equal(formatPhone("+61298765432"), "02 9876 5432");
  assert.equal(formatPhone("+61412345678"), "0412 345 678");
});

test("13, 1300 and 1800 numbers keep their national digits", () => {
  assert.equal(canonical("1300 123 456"), "1300123456");
  assert.equal(canonical("1800-123-456"), "1800123456");
  assert.equal(canonical("13 12 34"), "131234");
  assert.equal(formatPhone("1300123456"), "1300 123 456");
  assert.equal(formatPhone("131234"), "13 12 34");
});

test("a bare North American number is read as +1, and says so", () => {
  const r = parsePhone("6045550142");
  assert.ok(r.ok && r.value !== null);
  assert.equal(r.value, "+16045550142");
  assert.equal(r.display, "+1 604 555 0142");
  assert.equal(r.kind, "intl");
  assert.equal(canonical("1 604 555 0142"), "+16045550142");
  assert.equal(canonical("(604) 555-0142"), "+16045550142");
});

test("overseas numbers with + or 00 store as E.164", () => {
  assert.equal(canonical("+44 20 7946 0958"), "+442079460958");
  assert.equal(canonical("0044 20 7946 0958"), "+442079460958");
  assert.equal(canonical("+64 21 123 4567"), "+64211234567");
});

test("empty is fine (every phone field is optional)", () => {
  assert.deepEqual(parsePhone(""), { ok: true, value: null });
  assert.deepEqual(parsePhone("   "), { ok: true, value: null });
  assert.deepEqual(parsePhone(null), { ok: true, value: null });
});

test("not-a-phone-number is refused with a message that says what works", () => {
  for (const raw of [
    "abc",
    "0412",
    "041234567890",
    "0612345678", // 06 isn't an AU prefix
    "+61 1300 123 456",
    "+1 604",
    "+1234567890123456", // 16 digits: over E.164
    "1234",
    "0412 345 678 or 02 9876 5432",
  ]) {
    const r = parsePhone(raw);
    assert.equal(r.ok, false, raw);
    if (!r.ok) assert.equal(r.error, PHONE_ERROR);
  }
});

test("hostile input: huge strings, script tags, emoji and non-strings never parse", () => {
  assert.equal(parsePhone("0".repeat(1_000_000)).ok, false);
  assert.equal(parsePhone("0412345678" + "x".repeat(100)).ok, false); // over the raw cap
  assert.equal(canonical("0412345678" + " ".repeat(100)), "+61412345678"); // pasted trailing space
  assert.equal(parsePhone("<script>alert(1)</script>").ok, false);
  assert.equal(parsePhone("📞📞📞").ok, false);
  assert.equal(parsePhone(42 as unknown).ok, false);
  assert.equal(parsePhone({} as unknown).ok, false);
  // A script tag wrapped round a real number: the stored value is digits only.
  const r = parsePhone("<b>0412345678</b>");
  assert.ok(r.ok && r.value === "+61412345678");
  // Big inputs return fast (no backtracking).
  const t = Date.now();
  parsePhone("+".repeat(200));
  formatPhoneAsYouType("1-".repeat(5000));
  assert.ok(Date.now() - t < 100);
});

test("a number saved before canonical storage displays exactly as it was saved", () => {
  assert.equal(formatPhone("call reception"), "call reception");
  assert.equal(formatPhone(null), "");
  assert.equal(phoneHref("call reception"), null);
  assert.equal(phoneHref("+61412345678"), "tel:+61412345678");
});

test("as-you-type: 0412345678 reads 0412 345 678 by the last digit", () => {
  const steps = ["0", "04", "041", "0412", "04123", "041234", "0412345", "04123456", "041234567", "0412345678"];
  assert.deepEqual(steps.map(formatPhoneAsYouType), [
    "0",
    "04",
    "041",
    "0412",
    "0412 3",
    "0412 34",
    "0412 345",
    "0412 345 6",
    "0412 345 67",
    "0412 345 678",
  ]);
});

test("as-you-type: landlines, +61, 1300, 13 and North America", () => {
  assert.equal(formatPhoneAsYouType("0298765432"), "02 9876 5432");
  assert.equal(formatPhoneAsYouType("(02) 9876-5432"), "02 9876 5432");
  assert.equal(formatPhoneAsYouType("+61412345678"), "+61 412 345 678");
  assert.equal(formatPhoneAsYouType("+61298765432"), "+61 2 9876 5432");
  assert.equal(formatPhoneAsYouType("1300123456"), "1300 123 456");
  assert.equal(formatPhoneAsYouType("131234"), "13 12 34");
  assert.equal(formatPhoneAsYouType("6045550142"), "604 555 0142");
  assert.equal(formatPhoneAsYouType("604555"), "604 555");
  assert.equal(formatPhoneAsYouType("+16045550142"), "+1 604 555 0142");
});

test("as-you-type leaves letters alone until the person leaves the field", () => {
  assert.equal(formatPhoneAsYouType("Mob 0412"), "Mob 0412");
  assert.equal(formatPhoneAsYouType("0412 ext"), "0412 ext");
});

test("as-you-type only ever moves separators: digits and + are untouched", () => {
  for (const raw of ["0412345678", "+61 (0) 412", "1300-123", "6045550142", "+442079460958"]) {
    const sig = (s: string) => [...s].filter(isPhoneSignificant).join("");
    assert.equal(sig(formatPhoneAsYouType(raw)), sig(raw), raw);
  }
});

test("caret: typing mid-number keeps the caret after the digit just typed", () => {
  // "0412 345 678" with a 9 typed after "0412 3" -> "04123945678" is too
  // long for a mobile, so grouping stops; the caret follows the digit.
  const prev = "0412 345 67";
  const typed = "0412 3945 67";
  const r = reformatWithCaret(prev, typed, 7, "insertText", formatPhoneAsYouType, isPhoneSignificant);
  assert.equal(r.value, "0412 394 567");
  assert.equal(r.value.slice(0, r.caret), "0412 39");
});

test("caret: typing at the end lands at the end", () => {
  const r = reformatWithCaret("0412", "04123", 5, "insertText", formatPhoneAsYouType, isPhoneSignificant);
  assert.equal(r.value, "0412 3");
  assert.equal(r.caret, 6);
});

test("caret: backspace over a space deletes the digit before it instead of doing nothing", () => {
  // Caret after "0412 " and Backspace: the browser removes the space...
  const r = reformatWithCaret("0412 345", "0412345", 4, "deleteContentBackward", formatPhoneAsYouType, isPhoneSignificant);
  // ...and the 2 goes with it.
  assert.equal(r.value, "0413 45");
  assert.equal(r.value.slice(0, r.caret), "041");
});

test("caret: forward delete over a space deletes the digit after it", () => {
  const r = reformatWithCaret("0412 345", "0412345", 4, "deleteContentForward", formatPhoneAsYouType, isPhoneSignificant);
  assert.equal(r.value, "0412 45");
  assert.equal(r.value.slice(0, r.caret), "0412");
});
