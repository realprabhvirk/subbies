import test from "node:test";
import assert from "node:assert/strict";

import { canManage, isOwner, isAssignableRole, isTeamRole } from "./roles.ts";
import { hashInviteToken, isInviteToken, newInviteToken } from "./tokens.ts";
import { isOpenInvite, seatLine, seatUsage } from "./seats.ts";
import { teamErrorCode, teamErrorMessage } from "./errors.ts";

test("roles: owner and manager manage, only the owner bills", () => {
  assert.deepEqual(["owner", "manager", "member", null].map((r) => canManage(r as never)), [true, true, false, false]);
  assert.deepEqual(["owner", "manager", "member", undefined].map((r) => isOwner(r as never)), [true, false, false, false]);
  assert.equal(isAssignableRole("owner"), false);
  assert.equal(isAssignableRole("manager"), true);
  assert.equal(isTeamRole("admin"), false);
});

test("tokens: 43-char base64url, hash is sha256 hex of the UTF-8 token", () => {
  const { token, hash } = newInviteToken();
  assert.ok(isInviteToken(token));
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hashInviteToken(token), hash);
  // Matches SQL: encode(sha256(convert_to('abc', 'UTF8')), 'hex')
  assert.equal(hashInviteToken("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.notEqual(newInviteToken().token, token);
  assert.equal(isInviteToken("short"), false);
  assert.equal(isInviteToken("x".repeat(42) + "!"), false);
});

test("seats: members plus open, unexpired invites", () => {
  const now = new Date("2026-12-06T00:00:00Z");
  const open = { accepted_at: null, revoked_at: null, expires_at: "2026-12-10T00:00:00Z" };
  const expired = { accepted_at: null, revoked_at: null, expires_at: "2026-12-01T00:00:00Z" };
  const revoked = { accepted_at: null, revoked_at: "2026-12-02T00:00:00Z", expires_at: "2026-12-10T00:00:00Z" };
  const accepted = { accepted_at: "2026-12-02T00:00:00Z", revoked_at: null, expires_at: "2026-12-10T00:00:00Z" };
  assert.equal(isOpenInvite(open, now), true);
  assert.equal(isOpenInvite(expired, now), false);
  assert.deepEqual(seatUsage(2, [open, expired, revoked, accepted], 5, now), { used: 3, limit: 5, canInvite: true, overCap: false });
  assert.deepEqual(seatUsage(4, [open], 5, now), { used: 5, limit: 5, canInvite: false, overCap: false });
  assert.deepEqual(seatUsage(3, [], 1, now), { used: 3, limit: 1, canInvite: false, overCap: true });
  assert.equal(seatLine({ used: 3, limit: 5 }), "3 of 5 seats");
  assert.equal(seatLine({ used: 1, limit: 1 }), "1 of 1 seat");
});

test("team errors: longest code wins, unknown is generic", () => {
  assert.equal(teamErrorCode({ message: "SUBBIES_INVITE_EXISTS" }), "SUBBIES_INVITE_EXISTS");
  assert.equal(teamErrorCode({ message: 'P0001: SUBBIES_INVITE_EMAIL_MISMATCH' }), "SUBBIES_INVITE_EMAIL_MISMATCH");
  assert.match(teamErrorMessage({ message: "SUBBIES_LIMIT_REACHED" }), /seat/);
  assert.match(teamErrorMessage({ message: "SUBBIES_FORBIDDEN" }), /owner or a manager/);
  assert.equal(teamErrorMessage({ message: "boom" }), "Something went wrong. Try again.");
  assert.equal(teamErrorMessage(null), "Something went wrong. Try again.");
});
