"use client";

import { useEffect, useState } from "react";
import { FileText, ArrowRight, Users } from "lucide-react";
import Link from "next/link";

import { Card } from "@/app/components/card";
import { IconDisc } from "@/app/components/icon-disc";
import { CompanyProfileForm } from "./company-profile-form";
import { ChangePasswordForm } from "./change-password-form";
import { DeleteAccountSection } from "./delete-account-section";
import { BillingPanel, type BillingEntitlementView } from "./billing-panel";
import type { LimitedResource } from "@/lib/billing/plans";
import type { BillingPlan } from "@/app/components/plan-cards";
import type { Company } from "@/lib/types";
import { TABS, isTabId, tabsForRole, type TabId } from "../tabs";
import type { TeamRole } from "@/lib/team/roles";

/**
 * Every tab used to be its own URL (`?tab=x`), which made a tab click a real
 * Next.js navigation: a fresh request, a fresh render of this whole Server
 * Component, and — critically — a fresh set of Supabase queries (company,
 * and for Billing, the subscription plus three usage counts), every single
 * time, even switching back to a tab already open a second ago. Buttons on
 * this same page felt instant by comparison because they're client-side
 * state changes or small Server Actions, not full-page navigations.
 *
 * The actual data (company, user, entitlement, usage) is now fetched exactly
 * once, up front, by the Server Component in page.tsx, and handed down as
 * props. This component owns which tab is showing as plain client state —
 * switching tabs is a re-render, not a request. All three tab bodies mount
 * once and stay mounted (toggled with the native `hidden` attribute rather
 * than conditional JSX), so an in-progress edit in one tab survives a trip
 * to another and back, and nothing needs to refetch to "come back fresh" —
 * it was never thrown away.
 *
 * The URL still updates (via the History API directly, not next/router) so
 * the tab is still bookmarkable/shareable/back-button-able — but that's a
 * plain client-side history entry, not a navigation, so it triggers no
 * request of any kind.
 */
export function SettingsTabs({
  initialTab,
  role,
  company,
  userEmail,
  entitlement,
  usage,
  limits,
  seats,
  plans,
  checkout,
}: {
  initialTab: TabId;
  role: TeamRole;
  company: Company;
  userEmail: string | null | undefined;
  entitlement: BillingEntitlementView;
  usage: Record<LimitedResource, number>;
  limits: Record<LimitedResource, number | null>;
  seats: { used: number; limit: number } | null;
  plans: BillingPlan[];
  checkout: "success" | "cancelled" | null;
}) {
  const [tab, setTab] = useState<TabId>(initialTab);
  const allowed = tabsForRole(role);
  const visibleTabs = TABS.filter((t) => allowed.includes(t.id));

  // Back/forward between tabs still works, since each click below pushes a
  // real history entry — this just keeps the visible tab in sync with it.
  useEffect(() => {
    const roleTabs = tabsForRole(role);
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const requested = params.get("tab") ?? roleTabs[0];
      setTab(isTabId(requested) && roleTabs.includes(requested) ? requested : roleTabs[0]);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [role]);

  const switchTab = (id: TabId) => {
    if (id !== tab) {
      window.history.pushState(null, "", `/dashboard/settings?tab=${id}`);
    }
    setTab(id);
  };

  return (
    <>
      <div className="-mx-(--page-padding) flex gap-1 overflow-x-auto px-(--page-padding) shadow-[inset_0_-1px_0_var(--color-line)] sm:mx-0 sm:px-0">
        {visibleTabs.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              aria-current={active ? "page" : undefined}
              className={`flex h-12 shrink-0 items-center border-b-[3px] px-4 text-sm transition-colors ${
                active
                  ? "border-brand font-semibold text-ink"
                  : "border-transparent font-medium text-ink-muted hover:border-line-strong hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          );
        })}
        {role !== "member" && (
          <Link
            href="/dashboard/settings/team"
            className="flex h-12 shrink-0 items-center gap-1.5 border-b-[3px] border-transparent px-4 text-sm font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            <Users className="h-4 w-4" strokeWidth={2} aria-hidden />
            Team
          </Link>
        )}
      </div>

      {allowed.includes("company") && (
      <div className="mt-8 max-w-3xl space-y-6" hidden={tab !== "company"}>
        <CompanyProfileForm company={company} />

        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <IconDisc icon={FileText} tone="brand" size="sm" />
            <div>
              <p className="text-sm font-semibold">Document types</p>
              <p className="text-sm text-ink-muted">
                The compliance documents you collect from contractors.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/document-types"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            Manage
            <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />
          </Link>
        </Card>
      </div>

      )}

      <div className="mt-8 max-w-3xl space-y-6" hidden={tab !== "account"}>
        <Card>
          <h3 className="label-caps text-ink-muted">Account email</h3>
          <p className="mt-2 text-sm font-semibold text-ink">{userEmail}</p>
        </Card>
        <ChangePasswordForm />
        <DeleteAccountSection role={role} companyName={company.name} />
      </div>

      {allowed.includes("billing") && (
      <div className="mt-8" hidden={tab !== "billing"}>
        <BillingPanel
          entitlement={entitlement}
          usage={usage}
          limits={limits}
          seats={seats}
          plans={plans}
          checkout={checkout}
        />
      </div>
      )}
    </>
  );
}
