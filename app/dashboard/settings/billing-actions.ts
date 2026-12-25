"use server";

import { revalidatePath } from "next/cache";

import { getUser } from "@/lib/supabase/dal";
import { requireOwner } from "@/lib/billing/require-active";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/app-url";
import { getStripe } from "@/lib/billing/stripe";
import { getEntitlement } from "@/lib/billing/entitlements";
import { hasUsedTrial, shouldSkipTrial } from "@/lib/billing/trial-eligibility";
import {
  priceIdForPlan,
  PLANS,
  PLAN_IDS,
  TRIAL_DAYS,
  type PlanId,
} from "@/lib/billing/plans";
import { describeBillingError } from "@/lib/billing/errors";

type Result = { ok: boolean; url?: string; error?: string };

async function resolveCustomerId(
  companyId: string,
  fallbackEmail: string | null,
  companyName: string,
): Promise<string> {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe not configured");
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("company_id", companyId)
    .maybeSingle<{ stripe_customer_id: string | null }>();

  if (existing?.stripe_customer_id) return existing.stripe_customer_id;

  const customer = await stripe.customers.create({
    email: fallbackEmail ?? undefined,
    name: companyName,
    metadata: { company_id: companyId },
  });

  const { error } = await admin.from("subscriptions").upsert(
    {
      company_id: companyId,
      stripe_customer_id: customer.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "company_id" },
  );

  // Not fatal to this checkout, but it means we'd mint a fresh Stripe customer
  // on every attempt and lose track of the one that actually pays — so it has
  // to be loud rather than swallowed.
  if (error) {
    console.error("resolveCustomerId: failed to persist stripe_customer_id", {
      companyId,
      customerId: customer.id,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
  }

  return customer.id;
}

/** Closes every still-payable Checkout Session for this customer. Never throws. */
async function expireOpenCheckoutSessions(customerId: string): Promise<void> {
  const stripe = getStripe();
  if (!stripe) return;
  try {
    const open = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 10 });
    for (const session of open.data) {
      await stripe.checkout.sessions.expire(session.id).catch((err: unknown) => {
        // Already completed or expired in the meantime: nothing to close.
        console.error("startCheckout: couldn't expire an open checkout session", {
          sessionId: session.id,
          message: err instanceof Error ? err.message : String(err),
        });
      });
    }
  } catch (err) {
    console.error("startCheckout: couldn't list open checkout sessions", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function startCheckout(planId: PlanId): Promise<Result> {
  if (!PLAN_IDS.includes(planId)) return { ok: false, error: "Unknown plan." };

  // Billing is the owner's alone (Phase 5): managers and members are refused.
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };
  const company = owner.company;
  const user = await getUser();

  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Billing isn't configured yet." };

  const entitlement = await getEntitlement(company.id);
  if (entitlement.paidAccess && entitlement.status !== "past_due") {
    return {
      ok: false,
      error: "You already have an active plan. Use “Manage billing” to change it.",
    };
  }

  // Resolved before anything is created in Stripe so a misconfigured Price ID
  // fails with a message that names the env var instead of a generic retry.
  const priceId = priceIdForPlan(planId);
  if (!priceId) {
    console.error(
      `startCheckout: ${PLANS[planId].priceIdEnv} is not set in this environment`,
    );
    return {
      ok: false,
      error: `Billing isn't fully configured: ${PLANS[planId].priceIdEnv} is missing from this deployment's environment settings.`,
    };
  }

  // The 7-day trial is a first-subscription offer. Without this, a company
  // could cancel and re-subscribe through the soft-lock screen every week and
  // never pay. `stripe_subscription_id` is only ever written by the webhook /
  // reconcile path, so its presence means this company has subscribed before.
  const hadSubscriptionBefore = entitlement.stripeSubscriptionId !== null;

  // The second, wider check: this *company* may be brand new, but the email
  // behind it might not be — a deleted account's owner signing up again under
  // the same address gets a fresh company row with no subscription history,
  // which hadSubscriptionBefore alone wouldn't catch. See lib/billing/trial-eligibility.ts.
  const emailUsedTrialBefore = user?.email ? await hasUsedTrial(user.email) : false;
  const skipTrial = shouldSkipTrial({ hadSubscriptionBefore, emailUsedTrialBefore });

  try {
    const customerId = await resolveCustomerId(
      company.id,
      user?.email ?? null,
      company.name,
    );
    const appUrl = await getAppUrl();

    // Real life: "Start" tapped twice, a second tab, or Back from Stripe and
    // Start again. Each would leave its own open Checkout page that could be
    // paid, and paying two would make two subscriptions. So any Checkout
    // still open for this customer is closed before a new one opens: only the
    // newest can ever be paid. Best-effort and logged: a failure here must
    // not block a checkout (the webhook still reconciles what's real).
    await expireOpenCheckoutSessions(customerId);

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: company.id,
      line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: {
        // Card required up front, A$0 taken today, first real charge on day
        // TRIAL_DAYS unless the company cancels before then. Skipped
        // entirely (charged immediately) if this company or this email has
        // already had a trial before.
        ...(skipTrial
          ? {}
          : {
              trial_period_days: TRIAL_DAYS,
              trial_settings: {
                end_behavior: { missing_payment_method: "cancel" as const },
              },
            }),
        metadata: { company_id: company.id },
      },
      // Collect the card even though nothing is charged during the trial.
      payment_method_collection: "always",
      // Cards only (Apple Pay and Google Pay are cards too). The one-trial-
      // per-card rule needs a card fingerprint, and methods like Stripe Link
      // or bank debits don't have one, so with them the trial would be ended.
      payment_method_types: ["card"],
      allow_promotion_codes: true,
      billing_address_collection: "auto",
      success_url: `${appUrl}/billing/return`,
      cancel_url: `${appUrl}/billing/return?state=cancelled`,
    });

    if (!session.url) {
      console.error("startCheckout: Stripe returned a session with no URL", session.id);
      return { ok: false, error: "Couldn't start checkout. Try again." };
    }
    return { ok: true, url: session.url };
  } catch (err) {
    const failure = describeBillingError(err, "Couldn't start checkout. Try again.");
    console.error("startCheckout failed", { plan: planId, ...failure.log });
    return { ok: false, error: failure.message };
  }
}

export async function openBillingPortal(): Promise<Result> {
  // Billing is the owner's alone (Phase 5): managers and members are refused.
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };
  const company = owner.company;

  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Billing isn't configured yet." };

  const entitlement = await getEntitlement(company.id);
  if (!entitlement.stripeCustomerId) {
    return { ok: false, error: "No billing account yet. Start a plan first." };
  }

  try {
    const appUrl = await getAppUrl();
    const session = await stripe.billingPortal.sessions.create({
      customer: entitlement.stripeCustomerId,
      return_url: `${appUrl}/dashboard/settings?tab=billing`,
    });
    return { ok: true, url: session.url };
  } catch (err) {
    const failure = describeBillingError(
      err,
      "Couldn't open the billing portal. If this persists, the Stripe customer portal may need to be enabled in your Stripe dashboard.",
    );
    console.error("openBillingPortal failed", failure.log);
    return { ok: false, error: failure.message };
  }
}

export async function cancelSubscription(): Promise<{ ok: boolean; error?: string }> {
  // Billing is the owner's alone (Phase 5): managers and members are refused.
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };
  const company = owner.company;

  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Billing isn't configured yet." };

  const entitlement = await getEntitlement(company.id);
  if (!entitlement.stripeSubscriptionId) {
    return { ok: false, error: "No active subscription to cancel." };
  }

  try {
    await stripe.subscriptions.update(entitlement.stripeSubscriptionId, {
      cancel_at_period_end: true,
    });
    const admin = createAdminClient();
    await admin
      .from("subscriptions")
      .update({ cancel_at_period_end: true, updated_at: new Date().toISOString() })
      .eq("company_id", company.id);

    revalidatePath("/dashboard/settings");
    return { ok: true };
  } catch (err) {
    const failure = describeBillingError(err, "Couldn't cancel. Try again.");
    console.error("cancelSubscription failed", failure.log);
    return { ok: false, error: failure.message };
  }
}

export async function resumeSubscription(): Promise<{ ok: boolean; error?: string }> {
  // Billing is the owner's alone (Phase 5): managers and members are refused.
  const owner = await requireOwner();
  if (!owner.ok) return { ok: false, error: owner.error };
  const company = owner.company;

  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Billing isn't configured yet." };

  const entitlement = await getEntitlement(company.id);
  if (!entitlement.stripeSubscriptionId) {
    return { ok: false, error: "No subscription to resume." };
  }

  try {
    await stripe.subscriptions.update(entitlement.stripeSubscriptionId, {
      cancel_at_period_end: false,
    });
    const admin = createAdminClient();
    await admin
      .from("subscriptions")
      .update({ cancel_at_period_end: false, updated_at: new Date().toISOString() })
      .eq("company_id", company.id);

    revalidatePath("/dashboard/settings");
    return { ok: true };
  } catch (err) {
    const failure = describeBillingError(err, "Couldn't resume. Try again.");
    console.error("resumeSubscription failed", failure.log);
    return { ok: false, error: failure.message };
  }
}
