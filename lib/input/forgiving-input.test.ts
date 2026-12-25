import test from "node:test";
import assert from "node:assert/strict";

import { cleanEmailInput } from "./email.ts";
import { cleanMultiline, cleanText } from "./text.ts";
import { formatAbnAsYouType, isAbnSignificant, stripAbnInput } from "./abn.ts";
import { describeDate, isoToInput, parseDateInput } from "./date.ts";
import { parseDayCount, parseDurationMonths } from "./number.ts";
import { cleanPastedToken } from "./token.ts";
import { reformatWithCaret } from "./caret.ts";
import { isEmailShaped } from "../security/email-shape.ts";
import { normalizeEmail } from "../auth/normalize-email.ts";
import { normalizeAbn } from "../contractor-details-logic.ts";
import { isInviteToken } from "../team/tokens.ts";

const fast = (fn: () => void) => {
  const t = Date.now();
  fn();
  assert.ok(Date.now() - t < 200, "took too long: possible backtracking");
};

// --- email ------------------------------------------------------------------

test("email: whitespace, case and pasted wrapping are cleaned", () => {
  assert.equal(cleanEmailInput("  Jo@Example.COM  "), "jo@example.com");
  assert.equal(cleanEmailInput("mailto:jo@example.com"), "jo@example.com");
  assert.equal(cleanEmailInput("MAILTO:jo@example.com?subject=Hi"), "jo@example.com");
  assert.equal(cleanEmailInput("Jo Smith <jo@example.com>"), "jo@example.com");
  assert.equal(cleanEmailInput('"Jo Smith" <Jo@Example.com>,'), "jo@example.com");
  assert.equal(cleanEmailInput("<jo@example.com>;"), "jo@example.com");
  assert.equal(cleanEmailInput("jo@example.com."), "jo@example.com");
  assert.equal(cleanEmailInput("(jo@example.com)"), "jo@example.com");
  assert.equal(cleanEmailInput("\u200Bjo@example.com\uFEFF"), "jo@example.com");
  assert.equal(cleanEmailInput("jo+site@example.com"), "jo+site@example.com"); // tags kept
});

test("email: nothing is guessed — a broken address stays broken and still fails validation", () => {
  assert.equal(cleanEmailInput("jo smith@example.com"), "jo smith@example.com");
  assert.equal(isEmailShaped(cleanEmailInput("jo smith@example.com")), false);
  assert.equal(isEmailShaped(cleanEmailInput("jo@")), false);
  assert.equal(isEmailShaped(cleanEmailInput("<script>alert(1)</script>")), false);
  assert.equal(isEmailShaped(cleanEmailInput("<>")), false);
  assert.equal(cleanEmailInput(undefined), "");
  assert.equal(cleanEmailInput(42 as unknown), "");
});

test("email: hostile sizes are bounded and still rejected", () => {
  fast(() => {
    const huge = "a".repeat(1_000_000) + "@example.com";
    assert.equal(isEmailShaped(cleanEmailInput(huge)), false);
    assert.equal(isEmailShaped(cleanEmailInput(".".repeat(100_000))), false);
    cleanEmailInput("<".repeat(100_000) + ">");
  });
});

test("email: an emoji or script in the local part is not stripped into a valid address", () => {
  // Shape-valid either way, but kept exactly so the person sees what they typed.
  assert.equal(cleanEmailInput("jo😀@example.com"), "jo😀@example.com");
  // A leading "<" is peeled like any wrapping bracket. That's no looser than
  // before: "<script>@x.com" already passed the shape check uncleaned.
  assert.equal(isEmailShaped("<script>@x.com"), true);
  assert.equal(cleanEmailInput("<script>@x.com"), "script>@x.com");
});

test("email: normalizeEmail builds on the cleaner, identity rules unchanged", () => {
  assert.equal(normalizeEmail("Prabh+1@Gmail.com"), "prabh@gmail.com");
  assert.equal(normalizeEmail("mailto:Prabh+1@gmail.com"), "prabh@gmail.com");
  assert.equal(normalizeEmail("Prabh <prabh@company.com.au>"), "prabh@company.com.au");
  assert.equal(normalizeEmail("jo+x@company.com.au"), "jo+x@company.com.au");
});

// --- text -------------------------------------------------------------------

test("names: trimmed, inner runs of whitespace collapsed, capitalisation untouched", () => {
  assert.equal(cleanText("  ACME   Pty\tLtd \n"), "ACME Pty Ltd");
  assert.equal(cleanText("smith\u00A0\u00A0electrical"), "smith electrical");
  assert.equal(cleanText("McDonald & Sons"), "McDonald & Sons");
  assert.equal(cleanText(""), "");
  assert.equal(cleanText(null), "");
});

test("names: invisible and direction-flipping characters are dropped", () => {
  assert.equal(cleanText("Ac\u200Bme\uFEFF"), "Acme");
  assert.equal(cleanText("\u202Eytrap\u202C Builders"), "ytrap Builders");
  assert.equal(cleanText("A\u0000B\u0007C"), "ABC");
  assert.equal(cleanText("soft\u00ADhyphen"), "softhyphen");
});

test("names: emoji (including joined sequences) and accents survive", () => {
  assert.equal(cleanText("Sparky ⚡ Co"), "Sparky ⚡ Co");
  assert.equal(cleanText("👨‍👩‍👧 Family Builders"), "👨‍👩‍👧 Family Builders");
  assert.equal(cleanText("Cafe\u0301"), "Café"); // decomposed -> composed
});

test("names: a script tag is kept as literal text, not half-stripped", () => {
  // Escaping is the output's job (React; lib/email/template.ts escapeHtml,
  // covered by security/email-html-escape.test.ts). Deleting tags here would
  // mangle real names and still not be a defence.
  assert.equal(cleanText("  <script>alert(1)</script>  "), "<script>alert(1)</script>");
});

test("names: huge input is linear", () => {
  fast(() => {
    assert.equal(cleanText(" ".repeat(1_000_000) + "x"), "x");
    cleanText("a ".repeat(500_000));
  });
});

test("multiline: keeps line breaks, tidies the rest", () => {
  assert.equal(cleanMultiline("  Hi there  \r\n\r\n\r\n\r\nThanks,\u200B\r\nJo  "), "Hi there\n\nThanks,\nJo");
  assert.equal(cleanMultiline("a\tb"), "a\tb");
  fast(() => cleanMultiline(" ".repeat(500_000) + "x"));
});

// --- ABN --------------------------------------------------------------------

test("ABN: any spacing or punctuation, and an ABN label, reduce to 11 digits", () => {
  for (const raw of [
    "12 345 678 901",
    "12345678901",
    "12-345-678-901",
    "12.345.678.901",
    "ABN 12 345 678 901",
    "abn: 12345678901",
    " 12 345 678 901 ",
    "１２３４５６７８９０１",
  ]) {
    assert.deepEqual(normalizeAbn(raw), { ok: true, value: "12345678901" }, raw);
  }
});

test("ABN: other characters are not removed to manufacture a valid number", () => {
  for (const raw of ["12a45678901", "1234567890", "123456789012", "<script>", "12 345 678 90😀1"]) {
    assert.equal(normalizeAbn(raw).ok, false, raw);
  }
  assert.equal(stripAbnInput("x".repeat(1000)).length, 1000); // over the cap: untouched, then refused
  assert.equal(normalizeAbn("1".repeat(1_000_000)).ok, false);
});

test("ABN: grouped 2-3-3-3 as you type", () => {
  assert.equal(formatAbnAsYouType("1"), "1");
  assert.equal(formatAbnAsYouType("123"), "12 3");
  assert.equal(formatAbnAsYouType("123456"), "12 345 6");
  assert.equal(formatAbnAsYouType("12345678901"), "12 345 678 901");
  assert.equal(formatAbnAsYouType("12-345-678-901"), "12 345 678 901");
  assert.equal(formatAbnAsYouType("ABN 123"), "ABN 123"); // label: hands off until blur
  assert.equal(formatAbnAsYouType("123456789012"), "123456789012"); // too long: left for the error
});

test("ABN: backspace over a group space removes the digit", () => {
  const r = reformatWithCaret("12 345", "12345", 2, "deleteContentBackward", formatAbnAsYouType, isAbnSignificant);
  assert.equal(r.value, "13 45");
  assert.equal(r.caret, 1);
});

// --- dates ------------------------------------------------------------------

test("dates: AU day-first formats all read as 3 June 2027", () => {
  for (const raw of [
    "3/6/2027",
    "03/06/2027",
    "3-6-27",
    "03.06.2027",
    "3 6 2027",
    "03062027",
    "030627",
    "3 Jun 2027",
    "3rd June 27",
    "3-jun-2027",
    "June 3, 2027",
    "jun 3 2027",
    "2027-06-03",
    "2027/6/3",
    "  3 / 6 / 2027 ",
  ]) {
    assert.deepEqual(parseDateInput(raw), { ok: true, iso: "2027-06-03" }, raw);
  }
});

test("dates: never read month-first", () => {
  assert.deepEqual(parseDateInput("12/01/2027"), { ok: true, iso: "2027-01-12" });
  assert.equal(parseDateInput("06/13/2027").ok, false); // month 13
});

test("dates: impossible dates are refused, not rolled over", () => {
  assert.equal(parseDateInput("31/2/2027").ok, false);
  assert.equal(parseDateInput("29/2/2027").ok, false);
  assert.deepEqual(parseDateInput("29/2/2028"), { ok: true, iso: "2028-02-29" });
  assert.equal(parseDateInput("0/1/2027").ok, false);
  assert.equal(parseDateInput("32/1/2027").ok, false);
});

test("dates: 8 digits year-first only when day-first is impossible", () => {
  assert.deepEqual(parseDateInput("20270603"), { ok: true, iso: "2027-06-03" });
  assert.deepEqual(parseDateInput("12122027"), { ok: true, iso: "2027-12-12" });
});

test("dates: empty is empty; junk and hostile input are refused quickly", () => {
  assert.deepEqual(parseDateInput(""), { ok: true, iso: null });
  for (const raw of ["tomorrow", "3/6", "<script>", "📅", "3/6/2027; drop table", "99999999999"]) {
    assert.equal(parseDateInput(raw).ok, false, raw);
  }
  assert.equal(parseDateInput(5 as unknown).ok, false);
  fast(() => {
    assert.equal(parseDateInput("1".repeat(1_000_000)).ok, false);
    assert.equal(parseDateInput("1 ".repeat(20)).ok, false);
    assert.equal(parseDateInput("3" + "/".repeat(30) + "6").ok, false);
  });
});

test("dates: shown back in words, and as d/m/yyyy in the box", () => {
  assert.equal(describeDate("2027-06-03"), "Thu 3 Jun 2027");
  assert.equal(isoToInput("2027-06-03"), "3/6/2027");
  assert.equal(isoToInput(null), "");
});

// --- counts and durations ---------------------------------------------------

test("durations: months however they're written", () => {
  const months = (raw: string) => {
    const r = parseDurationMonths(raw);
    return r.ok ? r.value : "invalid";
  };
  assert.equal(months("12"), 12);
  assert.equal(months(" 12 months "), 12);
  assert.equal(months("12mths"), 12);
  assert.equal(months("18m"), 18);
  assert.equal(months("1 year"), 12);
  assert.equal(months("2 yrs"), 24);
  assert.equal(months("1.5 years"), 18);
  assert.equal(months("1 year 6 months"), 18);
  assert.equal(months("1 year, 6 mths"), 18);
  assert.equal(months(""), null);
  for (const bad of ["-3", "1.3 years", "1.5 months", "twelve", "12 days", "<script>", "12 months; drop", "∞"]) {
    assert.equal(months(bad), "invalid", bad);
  }
  fast(() => assert.equal(months("1".repeat(1_000_000)), "invalid"));
});

test("day counts: days, weeks, thousands separators", () => {
  const days = (raw: string | number) => {
    const r = parseDayCount(raw);
    return r.ok ? r.value : "invalid";
  };
  assert.equal(days("45"), 45);
  assert.equal(days("45 days"), 45);
  assert.equal(days("6 weeks"), 42);
  assert.equal(days("2wks"), 14);
  assert.equal(days("1,000"), 1000);
  assert.equal(days(30), 30);
  assert.equal(days("0"), 0);
  for (const bad of ["-1", "1.5", "a week", "45 months", "<b>4</b>", "4e3", "0x10"]) {
    assert.equal(days(bad), "invalid", bad);
  }
});

// --- tokens -----------------------------------------------------------------

test("tokens: copy-paste wrapping is peeled off, the token itself is untouched", () => {
  const t = "A".repeat(20) + "_-" + "b".repeat(21);
  assert.equal(isInviteToken(t), true);
  assert.equal(cleanPastedToken(` ${t} `), t);
  assert.equal(cleanPastedToken(`${t}.`), t);
  assert.equal(cleanPastedToken(`(${t})`), t);
  assert.equal(cleanPastedToken(`"${t}",`), t);
  assert.equal(cleanPastedToken(`${t}%20`), t);
  assert.equal(cleanPastedToken("123e4567-e89b-12d3-a456-426614174000."), "123e4567-e89b-12d3-a456-426614174000");
});

test("tokens: cleaning never makes a wrong token pass the exact check", () => {
  assert.equal(isInviteToken(cleanPastedToken("short")), false);
  assert.equal(isInviteToken(cleanPastedToken("A".repeat(42) + "!")), false);
  assert.equal(isInviteToken(cleanPastedToken("A".repeat(43) + "B")), false);
  assert.equal(isInviteToken(cleanPastedToken("<script>" + "A".repeat(35))), false);
  assert.equal(cleanPastedToken("%E0%A4%A"), "%E0%A4%A"); // malformed escape: left, then refused
  assert.equal(cleanPastedToken("x".repeat(10_000)), "");
  assert.equal(cleanPastedToken(undefined), "");
});

// --- wired-in rules ---------------------------------------------------------

import { validateContractorDetails, detailsChanged } from "../contractor-details-logic.ts";
import { addDay } from "../document-types/reminder-schedule-logic.ts";
import { cleanDeletionCode } from "../auth/deletion-code-logic.ts";
import { validateNoteBody } from "../contractor-notes-logic.ts";
import { matchesSearch, searchHaystack } from "../contractor-search.ts";

const details = {
  businessName: "  Smith   Electrical ",
  contactName: " Jo  Smith ",
  email: " Jo Smith <JO@Smith.com.au> ",
  phone: "0412-345-678",
  abn: "ABN 12-345-678-901",
};

test("contractor edit: messy input is normalised, then stored canonical", () => {
  const r = validateContractorDetails(details);
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.data, {
      business_name: "Smith Electrical",
      contact_name: "Jo Smith",
      email: "jo@smith.com.au",
      phone: "+61412345678",
      abn: "12345678901",
    });
  }
});

test("contractor edit: checks are as strict as before after cleaning", () => {
  const bad = validateContractorDetails({ ...details, email: "jo@", phone: "call me", abn: "123" });
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.ok(bad.fieldErrors.email);
    assert.ok(bad.fieldErrors.phone);
    assert.ok(bad.fieldErrors.abn);
  }
  const long = validateContractorDetails({ ...details, businessName: "x".repeat(121) });
  assert.equal(long.ok, false);
  const blank = validateContractorDetails({ ...details, businessName: "\u200B \u00A0 " });
  assert.equal(blank.ok, false);
});

test("contractor edit: a pre-canonical phone saved unchanged doesn't block other edits", () => {
  const legacy = "ask for Jo at the office";
  const kept = validateContractorDetails({ ...details, phone: legacy }, { savedPhone: legacy });
  assert.ok(kept.ok && kept.data.phone === legacy);
  // ...but a NEW free-text phone is refused, and a changed one is parsed.
  assert.equal(validateContractorDetails({ ...details, phone: "ask for Sam" }, { savedPhone: legacy }).ok, false);
  const changed = validateContractorDetails({ ...details, phone: "0298765432" }, { savedPhone: legacy });
  assert.ok(changed.ok && changed.data.phone === "+61298765432");
});

test("contractor edit: re-spacing a phone or ABN, or recasing an email, isn't an unsaved change", () => {
  const saved = { businessName: "Smith Electrical", contactName: "Jo", email: "jo@x.com", phone: "0412 345 678", abn: "12 345 678 901" };
  assert.equal(detailsChanged({ ...saved, phone: "0412345678", abn: "12345678901", email: "JO@x.com " }, saved), false);
  assert.equal(detailsChanged({ ...saved, phone: "0412345679" }, saved), true);
});

test("reminder days: units are fine, the limits are unchanged", () => {
  assert.deepEqual(addDay([30], "45 days"), { ok: true, days: [45, 30] });
  assert.deepEqual(addDay([30], "6 weeks"), { ok: true, days: [42, 30] });
  assert.equal(addDay([30], "0").ok, false);
  assert.equal(addDay([30], "3651").ok, false);
  assert.equal(addDay([42], "6 weeks").ok, false); // already on the list
  assert.deepEqual(addDay([], "  "), { ok: false, error: "" });
});

test("deletion code: pasted spacing is fine, nothing else is forgiven", () => {
  assert.equal(cleanDeletionCode(" 123 456 "), "123456");
  assert.equal(cleanDeletionCode("123-456"), "123456");
  assert.equal(cleanDeletionCode("１２３４５６"), "123456");
  assert.equal(cleanDeletionCode("12345a"), "12345a"); // still won't match
  assert.equal(cleanDeletionCode("1".repeat(65)), "");
  assert.equal(cleanDeletionCode(null), "");
});

test("notes: invisible paste junk dropped, line breaks kept, limit unchanged", () => {
  assert.deepEqual(validateNoteBody("\u200B Called Jo \r\nWill send Friday \u200B"), {
    ok: true,
    value: "Called Jo\nWill send Friday",
  });
  assert.equal(validateNoteBody("\u200B\uFEFF  ").ok, false);
  assert.equal(validateNoteBody("x".repeat(2001)).ok, false);
});

test("contractor search: any order, any case, accents and apostrophes ignored", () => {
  const h = searchHaystack(["Jo's Électrical", "Jo Smith", "Electrician", "jo@smith.com.au"]);
  assert.equal(matchesSearch(h, ""), true);
  assert.equal(matchesSearch(h, "elec"), true);
  assert.equal(matchesSearch(h, "smith jos"), true);
  assert.equal(matchesSearch(h, "electrical jo"), true);
  assert.equal(matchesSearch(h, "plumb"), false);
  assert.equal(matchesSearch(h, "<script>"), false);
  fast(() => matchesSearch(h, "a ".repeat(100_000)));
});
