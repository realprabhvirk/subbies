import type { Metadata } from "next";

import { PageHeader } from "@/app/components/page-header";
import { getCompanyContext, getUser } from "@/lib/supabase/dal";
import { getEntitlement, getUsageCounts } from "@/lib/billing/entitlements";
import { reconcileCompanyFromStripe } from "@/lib/billing/sync";
import { PLANS, PLAN_IDS, limitFor } from "@/lib/billing/plans";
import { createClient } from "@/lib/supabase/server";
import { seatUsage } from "@/lib/team/seats";
import { SettingsTabs } from "./_components/settings-tabs";
import { isTabId, tabsForRole, type TabId } from "./tabs";

export const metadata: Metadata = { title: "Settings" };

/**
 * Everything this page needs — company, user, entitlement, and usage — is
 * fetched exactly once here, regardless of which tab is initially requested.
 * Previously entitlement/usage were only fetched when `tab === "billing"`,
 * which sounds efficient but wasn't: since tabs were separate URLs, EVERY
 * tab click was a full navigation back through this component, so a company
 * that clicked Company → Billing → Company → Billing across one visit paid
 * for that Stripe-shaped query chain (a subscription read plus three usage
 * counts) on every single Billing click, not once. Tab switching itself no
 * longer navigates at all — see settings-tabs.tsx — so this component now
 * only runs once per real page load, and fetching everything up front is
 * both simpler and, for anyone who looks at more than one tab, cheaper than
 * before. The one honest tradeoff: a visit that only ever looks at Company
 * or Account now pays for the billing queries too, where previously it paid
 * nothing for them. Given Settings tabs exist specifically so people click
 * between them, that trade is the right one.
 */
export default async function SettingsPage(
  props: PageProps<"/dashboard/settings">,
) {
  const sp = await props.searchParams;
  // Company and user don't depend on each other, so they go out together
  // instead of one after the other.
  const [context, user] = await Promise.all([getCompanyContext(), getUser()]);
  if (!context) return null;
  const { company, role } = context;

  // A tab the role can't see (e.g. a member following an old Billing link)
  // falls back to the first tab they can.
  const allowed = tabsForRole(role);
  const requested = typeof sp.tab === "string" ? sp.tab : allowed[0];
  const tab: TabId = isTabId(requested) && allowed.includes(requested) ? requested : allowed[0];

  const checkoutParam =
    sp.checkout === "success" || sp.checkout === "cancelled"
      ? sp.checkout
      : null;

  // On return from a successful checkout, pull the truth from Stripe directly
  // so billing reflects the new plan even if the webhook hasn't landed yet.
  // Still gated on the real ?tab=billing&checkout=success redirect Stripe
  // sends back — a one-time event, not something routine tab-switching
  // triggers — and still has to happen before the entitlement read below, so
  // that read sees the reconciled row rather than a pre-reconcile one.
  if (role === "owner" && tab === "billing" && checkoutParam === "success") {
    await reconcileCompanyFromStripe(company.id).catch((e) =>
      console.error("checkout reconcile failed", e),
    );
  }

  const [entitlement, usage, seatRows] = await Promise.all([
    getEntitlement(company.id),
    getUsageCounts(company.id),
    // Seats only show on Billing, which is the owner's alone.
    role === "owner" ? loadSeatRows(company.id) : Promise.resolve(null),
  ]);
  // The lock screen covers this page, but doesn't stop it being sent (see
  // page-access.ts). After the Stripe check above, which has to run even for a
  // lapsed company: it's what picks up the plan they just paid for.
  if (!entitlement.hasAccess || entitlement.needsOnboarding) return null;
  const seats = seatRows
    ? seatUsage(seatRows.members, seatRows.invites, Math.max(1, limitFor(entitlement.plan, "seats") ?? 1))
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description={role === "owner" ? "Manage your company details, team, account and billing." : role === "manager" ? "Manage your company details, team and account." : "Manage your account."}
        rule={false}
      />

      <SettingsTabs
        initialTab={tab}
        role={role}
        company={company}
        userEmail={user?.email}
        entitlement={{
          status: entitlement.status,
          planName: entitlement.planName,
          planAmount: entitlement.plan ? PLANS[entitlement.plan].amount : null,
          paidAccess: entitlement.paidAccess,
          onTrial: entitlement.onTrial,
          trialEndsAt: entitlement.trialEndsAt,
          currentPeriodEnd: entitlement.currentPeriodEnd,
          cancelAtPeriodEnd: entitlement.cancelAtPeriodEnd,
        }}
        usage={usage}
        limits={entitlement.limits}
        seats={seats ? { used: seats.used, limit: seats.limit } : null}
        plans={PLAN_IDS.map((id) => ({
          id,
          name: PLANS[id].name,
          amount: PLANS[id].amount,
          blurb: PLANS[id].blurb,
          featured: PLANS[id].featured,
          features: PLANS[id].features,
          tag: PLANS[id].tag,
          comingSoon: PLANS[id].comingSoon,
        }))}
        checkout={checkoutParam}
      />
    </div>
  );
}

/** Members plus open invites, the same count the seat check in SQL uses. */
async function loadSeatRows(companyId: string) {
  const supabase = await createClient();
  const [members, invites] = await Promise.all([
    supabase.from("company_members").select("id", { count: "exact", head: true }).eq("company_id", companyId),
    supabase
      .from("company_invites")
      .select("accepted_at, revoked_at, expires_at")
      .eq("company_id", companyId)
      .is("accepted_at", null)
      .is("revoked_at", null),
  ]);
  if (members.error || invites.error) {
    console.error("settings: seat count failed", { members: members.error?.code, invites: invites.error?.code });
    return null;
  }
  return { members: members.count ?? 0, invites: invites.data ?? [] };
}
