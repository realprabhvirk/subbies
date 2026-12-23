/**
 * One free trial per card, fail-closed (audit finding 4). Runs the real
 * enforceOneTrialPerCard with a stand-in Stripe client and ledger.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";

installServerModuleStubs({
  "server-only": ``,
  "@/lib/supabase/admin": `export function createAdminClient(){ throw new Error("ledger not stubbed"); }`,
});

const { enforceOneTrialPerCard, trialDecision } = await import("./trial-card.ts");

type Pm = { card?: { fingerprint?: string } } | null;

function fakeStripe(pm: Pm, opts: { pmLookupFails?: boolean } = {}) {
  const updates: unknown[] = [];
  const stripe = {
    customers: { retrieve: async () => ({ invoice_settings: { default_payment_method: null } }) },
    paymentMethods: {
      retrieve: async () => {
        if (opts.pmLookupFails) throw Object.assign(new Error("stripe down"), { code: "api_error" });
        return pm;
      },
    },
    subscriptions: {
      update: async (id: string, params: unknown) => {
        updates.push({ id, params });
        return { id, status: "active" };
      },
    },
  };
  return { stripe: stripe as never, updates };
}

const sub = (pm: string | null) => ({ id: "sub_1", status: "trialing", customer: "cus_1", default_payment_method: pm }) as never;
const quiet = async <T>(fn: () => Promise<T>) => {
  const w = console.warn;
  console.warn = () => {};
  try { return await fn(); } finally { console.warn = w; }
};

test("decision: no fingerprint ends the trial; a used card ends it; a fresh card keeps it", () => {
  assert.equal(trialDecision({ fingerprint: null, allowed: null }), "end_no_card");
  assert.equal(trialDecision({ fingerprint: "fp", allowed: false }), "end_card_used");
  assert.equal(trialDecision({ fingerprint: "fp", allowed: true }), "keep");
});

test("a legitimate first-time card keeps its trial", async () => {
  const { stripe, updates } = fakeStripe({ card: { fingerprint: "fp_new" } });
  const out = await enforceOneTrialPerCard(stripe, sub("pm_1"), "c1", async () => true);
  assert.deepEqual(out, { removed: false });
  assert.equal(updates.length, 0);
});

test("no card fingerprint (e.g. Stripe Link) no longer means a free trial", async () => {
  const { stripe, updates } = fakeStripe({});
  const out = await quiet(() => enforceOneTrialPerCard(stripe, sub("pm_link"), "c1", async () => true));
  assert.equal(out.removed, true);
  assert.equal(out.removed && out.reason, "no_card");
  assert.deepEqual(updates, [{ id: "sub_1", params: { trial_end: "now", proration_behavior: "none" } }]);
});

test("no payment method at all ends the trial too", async () => {
  const { stripe, updates } = fakeStripe(null);
  const out = await quiet(() => enforceOneTrialPerCard(stripe, sub(null), "c1", async () => true));
  assert.equal(out.removed, true);
  assert.equal(updates.length, 1);
});

test("a card that already had a trial elsewhere ends the trial", async () => {
  const { stripe } = fakeStripe({ card: { fingerprint: "fp_used" } });
  const out = await quiet(() => enforceOneTrialPerCard(stripe, sub("pm_1"), "c2", async () => false));
  assert.equal(out.removed && out.reason, "card_used");
});

test("a Stripe or ledger error throws (the webhook retries) instead of keeping the trial", async () => {
  const down = fakeStripe({ card: { fingerprint: "fp" } }, { pmLookupFails: true });
  await assert.rejects(() => enforceOneTrialPerCard(down.stripe, sub("pm_1"), "c1", async () => true));
  const ok = fakeStripe({ card: { fingerprint: "fp" } });
  await assert.rejects(() =>
    enforceOneTrialPerCard(ok.stripe, sub("pm_1"), "c1", async () => {
      throw new Error("ledger down");
    }),
  );
  assert.equal(ok.updates.length, 0);
});

test("a subscription that isn't trialing is left alone", async () => {
  const { stripe, updates } = fakeStripe({});
  const active = { id: "sub_1", status: "active", customer: "cus_1", default_payment_method: null } as never;
  assert.deepEqual(await enforceOneTrialPerCard(stripe, active, "c1", async () => true), { removed: false });
  assert.equal(updates.length, 0);
});
