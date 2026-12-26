/**
 * Account deletion does nothing that can't be undone until the account is
 * really gone: billing is only told not to renew first, and cancelled after;
 * stored files are wiped last (L7). A failed delete leaves everything as it
 * was. Runs the real confirmAccountDeletion; Stripe, the code check and
 * storage are stubbed and record the order things happen in.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";
import { resetFake, fakeModuleSource } from "../test-support/fake-supabase.ts";

const st = {
  events: [] as string[],
  /** One entry per deleteUser call: an error message, or null for success. Runs out: success. */
  deleteUserErrors: [] as (string | null)[],
  sub: { status: "active", cancel_at_period_end: false },
  storageThrows: false,
  stripeFails: "" as "" | "retrieve" | "update" | "resume" | "cancel", wipeFails: false, alreadyInLedger: false, role: "owner" as "owner" | "manager" | "member" };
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
        const message = globalThis.__del.deleteUserErrors.shift() ?? null;
        return { error: message ? { message } : null };
      } } };
      return client;
    }
  `),
  "@/lib/billing/stripe": `export function getStripe(){
    const d = globalThis.__del;
    const boom = (step) => { if (d.stripeFails === step) throw Object.assign(new Error("stripe down"), { code: "api_error" }); };
    return { subscriptions: {
      retrieve: async () => { boom("retrieve"); if (d.sub === null) throw Object.assign(new Error("gone"), { code: "resource_missing" }); return { ...d.sub }; },
      update: async (_id, p) => {
        boom(p.cancel_at_period_end ? "update" : "resume");
        d.sub.cancel_at_period_end = p.cancel_at_period_end;
        d.events.push(p.cancel_at_period_end ? "stopRenewal" : "resumeRenewal");
      },
      cancel: async () => { d.events.push("stripeCancel"); boom("cancel"); d.sub.status = "canceled"; },
    } };
  }`,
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
    if (globalThis.__del.storageThrows) throw new Error("storage down");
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
  s.tables.contractors = [
    { id: "k1", company_id: "c1" },
    { id: "k2", company_id: "c1" },
    { id: "other", company_id: "c2" },
  ];
  st.events = [];
  st.deleteUserErrors = [];
  st.sub = { status: "active", cancel_at_period_end: false };
  st.stripeFails = "";
  st.storageThrows = false;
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

test("normal path: stop the renewal, record the ledger, delete the user, THEN cancel billing and wipe files", async () => {
  reset();
  assert.deepEqual(await confirmAccountDeletion("123456", true), { ok: true });
  // Jobsite photos are wiped at once too, not left for the nightly sweep.
  assert.deepEqual(st.events, ["stopRenewal", "ledger", "deleteUser", "stripeCancel", "wipePhotos", "wipe"]);
});

test("L7: if deleting the auth user fails, no files are wiped and the ledger is rolled back", async () => {
  const s = reset();
  st.deleteUserErrors = ["auth down"];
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
  st.deleteUserErrors = ["auth down"];
  const r = await quiet(() => confirmAccountDeletion("123456", true));
  assert.equal(r.ok, false);
  assert.deepEqual(st.events, ["deleteUser"]);
});

test("a failed delete never removes a ledger row from an EARLIER deletion (that would re-open the trial)", async () => {
  const s = reset();
  st.alreadyInLedger = true;
  st.deleteUserErrors = ["auth down"];
  const r = await quiet(() => confirmAccountDeletion("123456", true));
  assert.equal(r.ok, false);
  assert.deepEqual(s.tables.used_trial_emails, [{ email: "owner@acme.test" }]);
});

const REFUSED = "Database error deleting user";
const contractorIds = (s: ReturnType<typeof reset>) => (s.tables.contractors as { id: string }[]).map((c) => c.id);

test("a company with documents: the database refuses, so its contractors go first and the delete is run again", async () => {
  const s = reset();
  st.deleteUserErrors = [REFUSED, null];
  assert.deepEqual(await confirmAccountDeletion("123456", true), { ok: true });
  assert.deepEqual(st.events, ["stopRenewal", "ledger", "deleteUser", "deleteUser", "stripeCancel", "wipePhotos", "wipe"]);
  assert.deepEqual(contractorIds(s), ["other"], "only this company's contractors");
});

test("a failed delete never cancels the subscription: renewal is switched back on", async () => {
  for (const errors of [["auth down"], [REFUSED, REFUSED]]) {
    reset();
    st.deleteUserErrors = [...errors];
    const r = await quiet(() => confirmAccountDeletion("123456", true));
    assert.equal(r.ok, false);
    assert.match(r.error ?? "", /subscription hasn't changed/);
    assert.ok(!st.events.includes("stripeCancel"), "not cancelled");
    assert.deepEqual(st.sub, { status: "active", cancel_at_period_end: false }, "exactly as it was");
  }
});

test("the auth server being down never costs anyone their contractors", async () => {
  const s = reset();
  st.deleteUserErrors = ["fetch failed"];
  await quiet(() => confirmAccountDeletion("123456", true));
  assert.deepEqual(contractorIds(s), ["k1", "k2", "other"]);
});

test("a subscription the customer had already set to end stays that way when the delete fails", async () => {
  reset();
  st.sub.cancel_at_period_end = true;
  st.deleteUserErrors = ["auth down"];
  await quiet(() => confirmAccountDeletion("123456", true));
  assert.equal(st.sub.cancel_at_period_end, true);
  assert.ok(!st.events.includes("resumeRenewal"));
});

test("Stripe unreachable at the start: nothing is deleted", async () => {
  for (const step of ["retrieve", "update"] as const) {
    const s = reset();
    st.stripeFails = step;
    const r = await quiet(() => confirmAccountDeletion("123456", true));
    assert.equal(r.ok, false);
    assert.deepEqual(st.events, []);
    assert.deepEqual(contractorIds(s), ["k1", "k2", "other"]);
  }
});

test("Stripe unreachable at the end: the account is gone, it's retried, and it still won't renew", async () => {
  reset();
  st.stripeFails = "cancel";
  assert.deepEqual(await quiet(() => confirmAccountDeletion("123456", true)), { ok: true });
  assert.equal(st.events.filter((e) => e === "stripeCancel").length, 3);
  assert.equal(st.sub.cancel_at_period_end, true);
});

test("if renewal can't be switched back on, the customer is told", async () => {
  reset();
  st.stripeFails = "resume";
  st.deleteUserErrors = ["auth down"];
  const r = await quiet(() => confirmAccountDeletion("123456", true));
  assert.match(r.error ?? "", /set to end with the current billing period/);
});

test("nothing to bill (already ended, or Stripe has no such subscription): the delete still goes through", async () => {
  for (const sub of [{ status: "canceled", cancel_at_period_end: false }, null]) {
    reset();
    (st as { sub: unknown }).sub = sub;
    assert.deepEqual(await confirmAccountDeletion("123456", true), { ok: true });
    assert.deepEqual(st.events, ["ledger", "deleteUser", "wipePhotos", "wipe"]);
  }
});

test("storage being down after the account is gone doesn't turn a finished deletion into an error", async () => {
  reset();
  st.storageThrows = true;
  assert.deepEqual(await quiet(() => confirmAccountDeletion("123456", true)), { ok: true });
});
