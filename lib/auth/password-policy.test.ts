import test from "node:test";
import assert from "node:assert/strict";

import { validatePassword, MIN_PASSWORD_LENGTH } from "./password-policy.ts";

test("minimum length is 8", () => {
  assert.equal(MIN_PASSWORD_LENGTH, 8);
});

test("a password under 8 characters is rejected", () => {
  assert.equal(validatePassword("short").ok, false);
  assert.equal(validatePassword("seven77").ok, false); // 7
  assert.match(validatePassword("seven77").error!, /at least 8/);
});

test("an 8+ character non-obvious password is accepted", () => {
  assert.equal(validatePassword("brick-42").ok, true); // exactly 8
  assert.equal(validatePassword("correct-horse").ok, true);
  assert.equal(validatePassword("Tradie!Build42").ok, true);
});

test("common 8 and 9 character passwords are rejected now that they clear the length", () => {
  for (const pw of ["12345678", "123456789", "iloveyou", "Football", "qwerty123", "abcd1234", "1q2w3e4r", "P@ssw0rd", "trustno1", "subbies1"]) {
    assert.equal(validatePassword(pw).ok, false, pw);
  }
});

test("common passwords are rejected even at length", () => {
  assert.equal(validatePassword("password123").ok, false);
  assert.equal(validatePassword("Password123").ok, false); // case-insensitive
  assert.equal(validatePassword("qwertyuiop").ok, false);
  assert.equal(validatePassword("subbies123").ok, false);
});

test("a single repeated character is rejected", () => {
  assert.equal(validatePassword("aaaaaaaa").ok, false);
  assert.equal(validatePassword("11111111").ok, false);
});

test("the old 'password' (which the server used to accept) is rejected", () => {
  assert.equal(validatePassword("password").ok, false);
});
