/**
 * L7: account deletion removes the auth user BEFORE wiping stored files, so
 * a failed delete leaves the account and its documents intact. Runs the real
 * confirmAccountDeletion; Stripe, the code check and storage are stubbed and
 * record the order things happen in.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";
import { resetFake, fakeModuleSource } from "../test-support/fake-supabase.ts";

const st = { events: [] as string[], deleteUserFails: false, wipeFails: false, alreadyInLedger: false, role: "owner" as "owner" | "manager" | "member" };
(globalThis as Record<string, unknown>).__del = st;

installServerModuleStubs({
  "server-only": ``,
  "@/lib/supabase/dal": `
    export async function requireUser(){ return { id: "u1", email: "Owner@Acme.test" }; }
    export async function getCompany(){ return { id: "c1", name: "Acme" }; }
    export async function getCompanyContext(){
      return { company: { id: "c1", name: "Acme" }, subscription: null, role: globalThis.__del.role };
    }
  `,
  "@/lib/supabase/admin": fakeModuleSource(`
    export function createAdminClient(){
      const client = F.makeClient();
      client.auth = { admin: { deleteUser: async () => {
        globalThis.__del.events.push("deleteUser");
        return { error: globalThis.__del.deleteUserFails ? { message: "auth down" } : null };
      } } };
      return client;
    }
  `),
  "@/lib/billing/stripe": `export function getStripe(){ return { subscriptions: { cancel: async () => { globalThis.__del.events.push("stripeCancel"); } } }; }`,
  "@/lib/billing/entitlements": `export async function getEntitlement(){ return { stripeSubscriptionId: "sub_1" }; }`,
  "@/lib/billing/trial-eligibility": `
    export async function isTrialLedgerReachable(){ return true; }
    export async function hasUsedTrial(){ return globalThis.__del.alreadyInLedger; }
    export async function recordUsedTrial(){ globalThis.__del.events.push("ledger"); }
  `,
  "@/lib/storage": `export async function deleteAllCompanyDocuments(){
    globalThis.__del.events.push("wipe");
    return { deletedCount: 3, failedPaths: globalThis.__del.wipeFails ? ["c1/k/d/x.pdf"] : [] };
  }
  export async function deleteAllCompanyPhotos(){
    globalThis.__del.events.push("wipePhotos");
    return { deletedCount: 2, failedPaths: [] };
  }`,
  "@/lib/auth/deletion-codes": `
    export async function requestDeletionCode(){ return { ok: true, code: "000000" }; }
    export async function verifyDeletionCode(){ return { ok: true }; }
  `,
  "@/lib/email/account-deletion": `export async function sendAccountDeletionCodeEmail(){ return { ok: true }; }`,
  "@/lib/rate-limit": `
    export const RATE_LIMITS = { deletionCodeRequest: { bucket: "a", limit: 5, windowSeconds: 3600 }, deletionCodeCheck: { bucket: "b", limit: 15, windowSeconds: 3600 } };
    export const TOO_MANY_REQUESTS_MESSAGE = "Too many attempts.";
    export async function checkRateLimit(){ return true; }
  `,
});

const { confirmAccountDeletion } = await import("../../app/dashboard/settings/deletion-actions.ts");

function reset() {
  const s = resetFake();
  s.tables.used_trial_emails = [{ email: "owner@acme.test" }];
  st.events = [];
  st.deleteUserFails = false;
  st.wipeFails = false;
  st.alreadyInLedger = false;
  st.role = "owner";
  return s;
}

const quiet = async <T>(fn: () => Promise<T>) => {
  const e = console.error;
  console.error = () => {};
  try { return await fn(); } finally { console.error = e; }
};

test("L7 normal path: cancel billing, record the ledger, delete the user, THEN wipe files", async () => {
  reset();
  assert.deepEqual(await confirmAccountDeletion("123456", true), { ok: true });
  // Jobsite photos are wiped at once too, not left for the nightly sweep.
  assert.deepEqual(st.events, ["stripeCancel", "ledger", "deleteUser", "wipePhotos", "wipe"]);
});

test("L7: if deleting the auth user fails, no files are wiped and the ledger is rolled back", async () => {
  const s = reset();
  st.deleteUserFails = true;
  const r = await quiet(() => confirmAccountDeletion("123456", true));
  assert.equal(r.ok, false);
  assert.ok(!r.error?.includes("—"), "no em dash in the message");
  assert.ok(!st.events.includes("wipe") && !st.events.includes("wipePhotos"), "the files of a still-existing account are untouched");
  assert.deepEqual(s.tables.used_trial_emails, [], "ledger entry undone");
});

test("L7: a partial file wipe after the user is gone still reports success (and is logged)", async () => {
  reset();
  st.wipeFails = true;
  const logged: unknown[] = [];
  const e = console.error;
  console.error = (...a: unknown[]) => { logged.push(a); };
  try {
    assert.deepEqual(await confirmAccountDeletion("123456", true), { ok: true });
  } finally {
    console.error = e;
  }
  assert.equal(logged.length, 1);
  assert.ok(!JSON.stringify(logged).includes("x.pdf"), "paths aren't logged, only counts");
});

test("Phase 5: a member or manager deleting their account removes only their login", async () => {
  for (const role of ["member", "manager"] as const) {
    const s = reset();
    st.role = role;
    assert.deepEqual(await confirmAccountDeletion("123456", true), { ok: true });
    assert.deepEqual(st.events, ["deleteUser"], `${role}: no Stripe cancel, no ledger, no file wipe`);
    assert.deepEqual(s.tables.used_trial_emails, [{ email: "owner@acme.test" }], `${role}: ledger untouched`);
  }
});

test("Phase 5: a member whose delete fails gets an error and nothing else happens", async () => {
  reset();
  st.role = "member";
  st.deleteUserFails = true;
  const r = await quiet(() => confirmAccountDeletion("123456", true));
  assert.equal(r.ok, false);
  assert.deepEqual(st.events, ["deleteUser"]);
});

test("a failed delete never removes a ledger row from an EARLIER deletion (that would re-open the trial)", async () => {
  const s = reset();
  st.alreadyInLedger = true;
  st.deleteUserFails = true;
  const r = await quiet(() => confirmAccountDeletion("123456", true));
  assert.equal(r.ok, false);
  assert.deepEqual(s.tables.used_trial_emails, [{ email: "owner@acme.test" }]);
});
