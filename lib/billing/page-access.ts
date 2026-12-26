import "server-only";

import { cache } from "react";

import { getCompany } from "@/lib/supabase/dal";
import { getEntitlement } from "@/lib/billing/entitlements";
import type { Company } from "@/lib/types";

/**
 * The signed-in company, but only while it has live access. Every dashboard
 * page loads its company through this, not getCompany().
 *
 * The lock screen in the dashboard layout is not enough by itself. Next
 * renders a page and its layout separately, so a lapsed company's pages were
 * still rendered and sent, hidden behind the lock screen, and a request can
 * also ask for the page without its layout. The page has to check for itself.
 *
 * Same rule as the lock screen (dashboard-gate.tsx). Cached per request and
 * reads what the layout already loaded, so it costs no query.
 */
export const getDashboardCompany = cache(async (): Promise<Company | null> => {
  const company = await getCompany();
  if (!company) return null;
  const entitlement = await getEntitlement(company.id);
  return entitlement.hasAccess && !entitlement.needsOnboarding ? company : null;
});
