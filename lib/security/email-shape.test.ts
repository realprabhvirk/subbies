import test from "node:test";
import assert from "node:assert/strict";

import { isEmailShaped, MAX_EMAIL_LENGTH } from "./email-shape.ts";

test("isEmailShaped: accepts the same ordinary addresses as before", () => {
  for (const ok of ["sam@sparky.test", "first.last+tag@sub.example.com.au", "a@b.co"]) {
    assert.equal(isEmailShaped(ok), true, ok);
  }
});

test("isEmailShaped: rejects what the old pattern rejected", () => {
  for (const bad of ["", "sam", "sam@", "@x.com", "sam@localhost", "sa m@x.com", "a@b@c.com"]) {
    assert.equal(isEmailShaped(bad), false, bad);
  }
});

test("isEmailShaped: rejects anything over 254 characters", () => {
  const local = "a".repeat(64);
  const fits = `${local}@${"b".repeat(MAX_EMAIL_LENGTH - local.length - 5)}.com`;
  assert.equal(fits.length, MAX_EMAIL_LENGTH);
  assert.equal(isEmailShaped(fits), true);
  assert.equal(isEmailShaped(`a${fits}`), false);
});

test("isEmailShaped: a 1 MB run of dots returns at once (ReDoS)", () => {
  // Unbounded, this input takes minutes: the pattern backtracks quadratically.
  const evil = "a@" + ".".repeat(1_000_000) + "\t";
  const started = process.hrtime.bigint();
  assert.equal(isEmailShaped(evil), false);
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(ms < 50, `took ${ms}ms`);
});

test("isEmailShaped: the worst case at the length cap is still fast", () => {
  const evil = "a@" + ".".repeat(MAX_EMAIL_LENGTH - 3) + "\t";
  assert.equal(evil.length, MAX_EMAIL_LENGTH);
  const started = process.hrtime.bigint();
  for (let i = 0; i < 100; i++) isEmailShaped(evil);
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(ms < 500, `100 runs took ${ms}ms`);
});
