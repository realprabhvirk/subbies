import test from "node:test";
import assert from "node:assert/strict";

import {
  DRAFT_TTL_MS,
  decodeDraft,
  describeDraftAge,
  draftDiffers,
  draftKey,
  draftKeysIn,
  encodeDraft,
  isSensitiveFieldName,
  sanitizeDraftValues,
} from "./draft-logic.ts";

const NOW = Date.UTC(2026, 11, 25, 9, 0, 0);

test("sensitive field names are recognised", () => {
  for (const name of [
    "password",
    "new_password",
    "confirmPassword",
    "passcode",
    "token",
    "uploadToken",
    "code",
    "deletion_code",
    "otp",
    "one_time_code",
    "card_number",
    "cvc",
    "bsb",
    "account_number",
    "tfn",
    "api_key",
    "pin",
  ]) {
    assert.equal(isSensitiveFieldName(name), true, name);
  }
  for (const name of ["business_name", "contact_name", "email", "phone", "trade", "address", "message", "document_type_ids", "postcode", "step"]) {
    assert.equal(isSensitiveFieldName(name), false, name);
  }
});

test("sanitize drops secrets, files and non-plain values, keeps strings/booleans/string arrays", () => {
  const out = sanitizeDraftValues({
    business_name: "Acme Electrical",
    password: "hunter2hunter2",
    token: "abc",
    agreed: true,
    document_type_ids: ["a", "b"],
    file: { name: "cert.pdf" },
    count: 3,
    mixed: ["a", 1],
  });
  assert.deepEqual(out, {
    business_name: "Acme Electrical",
    agreed: true,
    document_type_ids: ["a", "b"],
  });
});

test("an encoded draft never contains a password even if a form passes one in", () => {
  const raw = encodeDraft({ email: "a@b.co", password: "correct horse battery" }, NOW);
  assert.equal(raw.includes("correct horse"), false);
  assert.equal(raw.includes("password"), false);
});

test("round trip, with a base", () => {
  const raw = encodeDraft({ name: "New" }, NOW, { name: "Old" });
  const back = decodeDraft(raw, NOW + 1000);
  assert.deepEqual(back, { v: 1, savedAt: NOW, values: { name: "New" }, base: { name: "Old" } });
});

test("expired, malformed, wrong-version and future drafts are rejected", () => {
  assert.equal(decodeDraft(encodeDraft({ a: "x" }, NOW), NOW + DRAFT_TTL_MS + 1), null);
  assert.notEqual(decodeDraft(encodeDraft({ a: "x" }, NOW), NOW + DRAFT_TTL_MS - 1), null);
  assert.equal(decodeDraft("{not json", NOW), null);
  assert.equal(decodeDraft(JSON.stringify({ v: 2, savedAt: NOW, values: {} }), NOW), null);
  assert.equal(decodeDraft(JSON.stringify({ v: 1, savedAt: NOW + 10 * 60_000, values: {} }), NOW), null);
  assert.equal(decodeDraft(null, NOW), null);
  assert.equal(decodeDraft("", NOW), null);
});

test("a stored draft tampered to hold a secret is sanitised on the way back out", () => {
  const raw = JSON.stringify({ v: 1, savedAt: NOW, values: { email: "a@b.co", password: "x" } });
  assert.deepEqual(decodeDraft(raw, NOW)?.values, { email: "a@b.co" });
});

test("draftDiffers ignores whitespace-only edits and array order", () => {
  assert.equal(draftDiffers({ a: "x " }, { a: "x" }), false);
  assert.equal(draftDiffers({ a: "y" }, { a: "x" }), true);
  assert.equal(draftDiffers({ ids: ["b", "a"] }, { ids: ["a", "b"] }), false);
  assert.equal(draftDiffers({ ids: ["a"] }, { ids: ["a", "b"] }), true);
  assert.equal(draftDiffers({ agreed: true }, { agreed: false }), true);
  assert.equal(draftDiffers({ password: "new" }, { password: "" }), false);
});

test("describeDraftAge", () => {
  assert.equal(describeDraftAge(NOW - 10_000, NOW), "just now");
  assert.equal(describeDraftAge(NOW - 60_000, NOW), "1 minute ago");
  assert.equal(describeDraftAge(NOW - 5 * 60_000, NOW), "5 minutes ago");
  assert.equal(describeDraftAge(NOW - 3 * 3600_000, NOW), "3 hours ago");
  assert.equal(describeDraftAge(NOW - 3 * 86400_000, NOW), "3 days ago");
  assert.equal(describeDraftAge(NOW + 5000, NOW), "just now");
});

test("keys are scoped and findable for sign-out clearing", () => {
  assert.equal(draftKey("new-contractor", "co_1"), "subbies:draft:v1:new-contractor:co_1");
  assert.equal(draftKey("contact"), "subbies:draft:v1:contact");
  assert.deepEqual(draftKeysIn(["subbies:draft:v1:a", "last-sign-in-method", "subbies:draft:v1:b:c"]), [
    "subbies:draft:v1:a",
    "subbies:draft:v1:b:c",
  ]);
});
