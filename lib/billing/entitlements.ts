import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { getCompanyContext } from "@/lib/supabase/dal";
import type { Subscription, SubscriptionStatus } from "@/lib/types";
import {
  PLANS,
  checkLimit,
  type LimitCheck,
  type PlanId,
  type PlanLimits,
  type LimitedResource,
} from "./plans";

export type { LimitCheck } from "./plans";
import { statusHasAccess } from "./access-statuses";

/**
 * Limits for an account that has no plan at all (pre-onboarding, or lapsed).
 * Nothing is creatable in that state — access is gated before the count is,
 * so these are a floor, not a tier.
 */
const NO_PLAN_LIMITS: PlanLimits = {
  contractors: 0,
  documentTypes: 0,
  projects: 0,
};

export interface Entitlement {
  status: SubscriptionStatus;
  plan: PlanId | null;
  planName: string | null;

  /** The forced plan-selection screen has been passed. */
  onboardingCompleted: boolean;
  /** Redirect the user to /onboarding. */
  needsOnboarding: boolean;

  /** Inside the chosen plan's free trial — card on file, nothing charged yet. */
  onTrial: boolean;
  /** When the trial converts to a real charge. */
  trialEndsAt: string | null;

  /** Access from a real subscription: trialing / active / past_due. */
  paidAccess: boolean;
  /** The product is usable right now. */
  hasAccess: boolean;
  /** Onboarded, but the subscription has lapsed — show the soft-lock screen. */
  softLocked: boolean;

  /** Effective limits for creation checks. */
  limits: PlanLimits;

  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export const getSubscriptionRow = cache(
  async (companyId: string): Promise<Subscription | null> => {
    // The signed-in user's own subscription already came back embedded in the
    // company query (see getCompanyContext), so the common case costs nothing.
    // Any other company id still falls through to a real query.
    const context = await getCompanyContext();
    if (context && context.company.id === companyId) {
      return context.subscription;
    }

    const supabase = await createClient();
    const { data } = await supabase
      .from("subscriptions")
      .select("*")
      .eq("company_id", companyId)
      .maybeSingle<Subscription>();
    return data ?? null;
  },
);

export const getEntitlement = cache(
  /** `row`: this company's subscription, when the caller has already read it. */
  async (companyId: string, row?: Subscription | null): Promise<Entitlement> => {
    const sub = row !== undefined ? row : await getSubscriptionRow(companyId);
    const status: SubscriptionStatus = sub?.status ?? "none";
    const plan = sub?.plan ?? null;

    const onboardingCompleted = Boolean(sub?.onboarding_completed_at);

    const paidAccess = statusHasAccess(status);

    const onTrial = status === "trialing";
    const trialEndsAt = onTrial ? (sub?.trial_end ?? null) : null;

    const hasAccess = paidAccess;
    const needsOnboarding = !onboardingCompleted;
    const softLocked = onboardingCompleted && !hasAccess;

    // Every account is on a real plan from the moment of onboarding, so the
    // plan's own limits apply from day one of the trial.
    const limits: PlanLimits =
      paidAccess && plan ? PLANS[plan].limits : NO_PLAN_LIMITS;

    // A live, paying subscription whose Stripe price doesn't map to any
    // STRIPE_PRICE_* in this deployment (price changed in Stripe, env var
    // from the other mode, or missing). The company is charged but every
    // creation limit above is 0 — they can't add a single contractor — and
    // until this line nothing said why. The limits are deliberately NOT
    // widened here (that's a billing decision); this makes it loud instead.
    // /api/health/billing is the check that catches the misconfiguration.
    if (paidAccess && !plan) {
      console.error(
        "getEntitlement: paying subscription with no recognised plan — every creation limit is 0 for this company. Check STRIPE_PRICE_* against the subscription's price (see /api/health/billing).",
        { companyId, status },
      );
    }

    return {
      status,
      plan,
      planName: plan ? PLANS[plan].name : null,
      onboardingCompleted,
      needsOnboarding,
      onTrial,
      trialEndsAt,
      paidAccess,
      hasAccess,
      softLocked,
      limits,
      currentPeriodEnd: sub?.current_period_end ?? null,
      cancelAtPeriodEnd: sub?.cancel_at_period_end ?? false,
      stripeCustomerId: sub?.stripe_customer_id ?? null,
      stripeSubscriptionId: sub?.stripe_subscription_id ?? null,
    };
  },
);

const RESOURCE_TABLE: Record<LimitedResource, string> = {
  contractors: "contractors",
  documentTypes: "document_types",
  projects: "projects",
};

/**
 * What counts towards a plan (D8): contractors that aren't archived, projects
 * that aren't completed, and every document type. Same rule as
 * subbies_assert_can_add in migration 0021.
 */
async function countResource(
  companyId: string,
  resource: LimitedResource,
): Promise<number> {
  const supabase = await createClient();
  let query = supabase
    .from(RESOURCE_TABLE[resource])
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId);
  if (resource === "contractors") query = query.is("archived_at", null);
  if (resource === "projects") query = query.neq("status", "completed");
  const { count } = await query;
  return count ?? 0;
}

export const getContractorCount = cache((companyId: string) =>
  countResource(companyId, "contractors"),
);

export const getUsageCounts = cache(
  async (
    companyId: string,
  ): Promise<Record<LimitedResource, number>> => {
    const [contractors, documentTypes, projects] = await Promise.all([
      countResource(companyId, "contractors"),
      countResource(companyId, "documentTypes"),
      countResource(companyId, "projects"),
    ]);
    return { contractors, documentTypes, projects };
  },
);

export async function checkResourceLimit(
  companyId: string,
  resource: LimitedResource,
): Promise<LimitCheck> {
  const [sub, used] = await Promise.all([
    getSubscriptionRow(companyId),
    countResource(companyId, resource),
  ]);
  return checkLimit({ plan: sub?.plan ?? null, status: sub?.status ?? "none", resource, used });
}

export const canAddContractor = (companyId: string) =>
  checkResourceLimit(companyId, "contractors");
export const canAddDocumentType = (companyId: string) =>
  checkResourceLimit(companyId, "documentTypes");
export const canAddProject = (companyId: string) =>
  checkResourceLimit(companyId, "projects");

/** Consistent user-facing copy for a blocked create. */
export function limitMessage(check: LimitCheck, label: string): string {
  if (check.accessLapsed) {
    return `Your Subbies access has ended. Choose a plan in Settings → Billing to keep adding ${label}.`;
  }
  if (check.limit === 0) {
    // Not a cap that's been hit — the plan simply doesn't include this.
    const name = label.charAt(0).toUpperCase() + label.slice(1);
    return `${name} aren't included in your plan. Upgrade your plan in Settings → Billing to use them.`;
  }
  return `You've reached your ${check.limit} ${label} limit. Upgrade your plan in Settings → Billing to add more.`;
}
