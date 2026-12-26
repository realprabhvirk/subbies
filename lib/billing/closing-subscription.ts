/**
 * Ending a subscription as part of deleting an account, in two steps, so the
 * step that can't be undone comes last.
 *
 *   1. stopRenewal: Stripe is told not to renew it. Reversible.
 *   2. (the account is deleted)
 *   3a. deleted:     endNow cancels it for good.
 *   3b. not deleted: resumeRenewal puts it back exactly as it was.
 *
 * It used to be cancelled for good first. When the delete then failed, the
 * customer kept the account and lost the subscription.
 *
 * Pure apart from the Stripe client passed in, so it runs under `node --test`.
 */

/** The parts of the Stripe client this uses. */
export interface SubscriptionsApi {
  subscriptions: {
    retrieve(id: string): Promise<{ status: string; cancel_at_period_end: boolean }>;
    update(id: string, params: { cancel_at_period_end: boolean }): Promise<unknown>;
    cancel(id: string): Promise<unknown>;
  };
}

export type Renewal =
  /** Nothing left to bill: no such subscription, or it has already ended. */
  | { state: "none" }
  /** Not ended, and won't renew. `changed`: this code turned renewal off, so it's ours to turn back on. */
  | { state: "stopped"; subscriptionId: string; changed: boolean };

const ENDED = new Set(["canceled", "incomplete_expired"]);
/** Statuses with a period that would otherwise renew. The rest (a first payment that never went through, a paused subscription) aren't charging anyone. */
const RENEWS = new Set(["trialing", "active", "past_due", "unpaid"]);
const isMissing = (err: unknown) => (err as { code?: string } | null)?.code === "resource_missing";

/** Throws if Stripe can't be reached or refuses: nothing has been changed then. */
export async function stopRenewal(stripe: SubscriptionsApi, subscriptionId: string): Promise<Renewal> {
  let sub: { status: string; cancel_at_period_end: boolean };
  try {
    sub = await stripe.subscriptions.retrieve(subscriptionId);
  } catch (err) {
    if (isMissing(err)) return { state: "none" };
    throw err;
  }
  if (ENDED.has(sub.status)) return { state: "none" };
  if (sub.cancel_at_period_end || !RENEWS.has(sub.status)) {
    return { state: "stopped", subscriptionId, changed: false };
  }
  await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
  return { state: "stopped", subscriptionId, changed: true };
}

/** Undoes stopRenewal. False if Stripe couldn't be told, so the customer can be. */
export async function resumeRenewal(stripe: SubscriptionsApi, renewal: Renewal): Promise<boolean> {
  if (renewal.state === "none" || !renewal.changed) return true;
  try {
    await stripe.subscriptions.update(renewal.subscriptionId, { cancel_at_period_end: false });
    return true;
  } catch (err) {
    console.error("resumeRenewal: couldn't turn renewal back on", { code: (err as { code?: string }).code });
    return false;
  }
}

const ATTEMPTS = 3;

/**
 * Cancels for good. Tried a few times, because the account is already gone and
 * nobody is left to press the button again. If it still fails, renewal is
 * already off, so it ends with the current period; false so that's logged.
 */
export async function endNow(stripe: SubscriptionsApi, renewal: Renewal): Promise<boolean> {
  if (renewal.state === "none") return true;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      await stripe.subscriptions.cancel(renewal.subscriptionId);
      return true;
    } catch (err) {
      if (isMissing(err)) return true;
      if (attempt === ATTEMPTS) return false;
    }
  }
  return false;
}
