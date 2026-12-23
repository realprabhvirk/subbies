/**
 * #9: the account-deletion code can't be brute-forced by asking for a fresh
 * code every minute. Each code still locks after 5 wrong guesses (see
 * deletion-attempts.test.ts); this caps codes and checks per user per hour
 * across ALL codes. Runs the real deletion actions and the real rate limiter
 * against the in-memory fake; the code store and email are stubbed.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";
import { resetFake, fakeModuleSource } from "../test-support/fake-supabase.ts";

const st = { user: "u1", issued: 0, checked: 0, emails: 0 };
(globalThis as Record<string, unknown>).__drl = st;

installServerModuleStubs({
  "server-only": ``,
  "next/headers": `export async function headers(){ return new Map(); }`,
  "@/lib/supabase/dal": `
    export async function requireUser(){ return { id: globalThis.__drl.user, email: "owner@acme.test" }; }
    export async function getCompanyContext(){ return null; }
  `,
  "@/lib/supabase/admin": fakeModuleSource(`export function createAdminClient(){ return F.makeClient(); }`),
  "@/lib/billing/stripe": `export function getStripe(){ return null; }`,
  "@/lib/billing/entitlements": `export async function getEntitlement(){ return { stripeSubscriptionId: null }; }`,
  "@/lib/billing/trial-eligibility": `export async function isTrialLedgerReachable(){ return true; } export async function hasUsedTrial(){ return false; } export async function recordUsedTrial(){}`,
  "@/lib/storage": `export async function deleteAllCompanyDocuments(){ return { deletedCount: 0, failedPaths: [] }; } export async function deleteAllCompanyPhotos(){ return { deletedCount: 0, failedPaths: [] }; }`,
  "@/lib/auth/deletion-codes": `
    export async function requestDeletionCode(){ globalThis.__drl.issued++; return { ok: true, code: "000000" }; }
    export async function verifyDeletionCode(){ globalThis.__drl.checked++; return { ok: false, reason: "incorrect" }; }
  `,
  "@/lib/email/account-deletion": `export async function sendAccountDeletionCodeEmail(){ globalThis.__drl.emails++; return { ok: true }; }`,
});

const { requestAccountDeletionCode, verifyAccountDeletionCode, confirmAccountDeletion } = await import(
  "../../app/dashboard/settings/deletion-actions.ts"
);
const { RATE_LIMITS, TOO_MANY_REQUESTS_MESSAGE } = await import("../rate-limit.ts");

function reset(user = "u1") {
  resetFake();
  Object.assign(st, { user, issued: 0, checked: 0, emails: 0 });
}

test("#9: at most 5 deletion codes an hour are issued and emailed", async () => {
  reset();
  for (let i = 0; i < RATE_LIMITS.deletionCodeRequest.limit; i++) {
    assert.deepEqual(await requestAccountDeletionCode(), { ok: true });
  }
  assert.deepEqual(await requestAccountDeletionCode(), { ok: false, error: TOO_MANY_REQUESTS_MESSAGE });
  assert.equal(st.issued, 5);
  assert.equal(st.emails, 5);
});

test("#9: guesses are capped across codes, on the code screen and the final confirm alike", async () => {
  reset();
  const limit = RATE_LIMITS.deletionCodeCheck.limit;
  for (let i = 0; i < limit; i++) {
    const r = i % 2 ? await verifyAccountDeletionCode("123456") : await confirmAccountDeletion("123456", true);
    assert.equal(r.ok, false);
    assert.notEqual(r.error, TOO_MANY_REQUESTS_MESSAGE);
  }
  assert.deepEqual(await verifyAccountDeletionCode("999999"), { ok: false, error: TOO_MANY_REQUESTS_MESSAGE });
  assert.deepEqual(await confirmAccountDeletion("999999", true), { ok: false, error: TOO_MANY_REQUESTS_MESSAGE });
  assert.equal(st.checked, limit, "no code is even looked at once the cap is hit");
});

test("#9 normal path: another user isn't affected by someone else hitting the cap", async () => {
  reset("u1");
  for (let i = 0; i < RATE_LIMITS.deletionCodeCheck.limit + 1; i++) await verifyAccountDeletionCode("000001");
  st.user = "u2";
  st.checked = 0;
  const r = await verifyAccountDeletionCode("000001");
  assert.notEqual(r.error, TOO_MANY_REQUESTS_MESSAGE);
  assert.equal(st.checked, 1);
});
