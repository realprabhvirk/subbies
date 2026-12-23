import "server-only";

import type Stripe from "stripe";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The fingerprint of the card behind a subscription: Stripe's stable id for
 * a physical card, the same across customers and accounts. null when there's
 * no card (or the payment method isn't a card, e.g. Stripe Link or a bank
 * debit). Stripe API errors are thrown, not swallowed.
 */
async function cardFingerprint(stripe: Stripe, sub: Stripe.Subscription): Promise<string | null> {
  let pm: string | Stripe.PaymentMethod | null = sub.default_payment_method ?? null;
  if (!pm) {
    const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const customer = await stripe.customers.retrieve(customerId);
    if (!("deleted" in customer && customer.deleted)) {
      pm = (customer as Stripe.Customer).invoice_settings?.default_payment_method ?? null;
    }
  }
  if (!pm) return null;
  const method = typeof pm === "string" ? await stripe.paymentMethods.retrieve(pm) : pm;
  return method.card?.fingerprint ?? null;
}

export type TrialCardOutcome =
  | { removed: false }
  | { removed: true; subscription: Stripe.Subscription; reason: "card_used" | "no_card" };

/** Records the card's first trial; true if this company may have it. Throws on a ledger error. */
export type ClaimFingerprint = (fingerprint: string, companyId: string) => Promise<boolean>;

const claimInLedger: ClaimFingerprint = async (fingerprint, companyId) => {
  const { data, error } = await createAdminClient().rpc("claim_trial_fingerprint", {
    p_fingerprint: fingerprint,
    p_company_id: companyId,
  });
  if (error) throw Object.assign(new Error("trial fingerprint ledger unavailable"), { code: error.code });
  return data === true;
};

/**
 * Pure: what to do with a trialing subscription. A trial needs a card we can
 * fingerprint, and that card must not have had a trial on another company.
 */
export function trialDecision(input: { fingerprint: string | null; allowed: boolean | null }): "keep" | "end_no_card" | "end_card_used" {
  if (!input.fingerprint) return "end_no_card";
  return input.allowed ? "keep" : "end_card_used";
}

/**
 * One free trial per card (M6). Runs for a trialing subscription on
 * checkout.session.completed AND on the /billing/return reconcile (so a
 * missing or broken webhook can't skip it).
 *
 * Fails CLOSED. It used to fail open, which made the rule optional:
 *  - No fingerprint (no card on file, or a non-card method such as Stripe
 *    Link): the trial is ended. Checkout is card-only, so a real customer
 *    always has a card here; anything else is the abuse case.
 *  - A Stripe or ledger error is THROWN. The webhook answers 500 and Stripe
 *    retries the event, so the check runs again rather than being skipped.
 *    (The /billing/return caller logs and leaves it to the webhook.)
 *
 * Idempotent: the same company re-claiming its own card is allowed, and a
 * subscription that is no longer trialing is left alone. The fingerprint is
 * never logged.
 */
export async function enforceOneTrialPerCard(
  stripe: Stripe,
  sub: Stripe.Subscription,
  companyId: string,
  claim: ClaimFingerprint = claimInLedger,
): Promise<TrialCardOutcome> {
  if (sub.status !== "trialing") return { removed: false };

  const fingerprint = await cardFingerprint(stripe, sub);
  const allowed = fingerprint ? await claim(fingerprint, companyId) : null;
  const decision = trialDecision({ fingerprint, allowed });
  if (decision === "keep") return { removed: false };

  const updated = await stripe.subscriptions.update(sub.id, {
    trial_end: "now",
    proration_behavior: "none",
  });
  const reason = decision === "end_no_card" ? "no_card" : "card_used";
  console.warn("enforceOneTrialPerCard: trial ended", { companyId, reason });
  return { removed: true, subscription: updated, reason };
}
