import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { getDashboardCompany } from "@/lib/billing/page-access";
import { getSubscriptionRow } from "@/lib/billing/entitlements";
import { can, isPlanId, type PlanId } from "@/lib/billing/plans";
import { computeProjectCompliance, type ProjectCompliance } from "@/lib/compliance/project";
import { loadComplianceInputs, type ProjectComplianceInputs } from "@/lib/projects/compliance-data";
import { complianceToday } from "@/lib/time/compliance-today";
import type { ProjectStatus } from "@/lib/types";

export interface ProjectBasics {
  company: { id: string; name: string };
  plan: PlanId | null;
  project: {
    id: string;
    name: string;
    address: string | null;
    status: ProjectStatus;
    start_date: string | null;
    end_date: string | null;
  };
}

/**
 * The signed-in company and its plan. Both come from the per-request company
 * lookup, so this costs no query, and queries that carry the company id can
 * start alongside the project's ownership check instead of after it.
 */
export const getCompanyPlan = cache(async (): Promise<Pick<ProjectBasics, "company" | "plan"> | null> => {
  const company = await getDashboardCompany();
  if (!company) return null;
  const sub = await getSubscriptionRow(company.id);
  return { company: { id: company.id, name: company.name }, plan: isPlanId(sub?.plan) ? sub!.plan : null };
});

/**
 * The project row and the company's plan: one light query, shared by the
 * layout header and every tab in the same request (React cache).
 */
export const getProjectBasics = cache(async (id: string): Promise<ProjectBasics | null> => {
  const context = await getCompanyPlan();
  if (!context) return null;
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, name, address, status, start_date, end_date")
    .eq("id", id)
    .eq("company_id", context.company.id)
    .maybeSingle<ProjectBasics["project"]>();
  if (!project) return null;
  return { ...context, project };
});

export interface ProjectWorkspace extends ProjectBasics {
  inputs: ProjectComplianceInputs;
  compliance: ProjectCompliance;
  loadError: boolean;
}

/**
 * Everything the compliance figures need, computed once per request by the
 * one engine. Requirements only count on plans that include them; a
 * downgraded company keeps its requirements (D7) and sees basic mode.
 *
 * The inputs load alongside the ownership check, filtered by the same company
 * id, and are thrown away if the project isn't this company's.
 */
export const getProjectWorkspace = cache(async (id: string): Promise<ProjectWorkspace | null> => {
  const context = await getCompanyPlan();
  if (!context) return null;
  const supabase = await createClient();
  const [basics, { byProject, error }] = await Promise.all([
    getProjectBasics(id),
    loadComplianceInputs(supabase, [id], { companyId: context.company.id }),
  ]);
  if (!basics) return null;
  const inputs = byProject.get(id)!;
  const compliance = computeProjectCompliance({
    requirements: inputs.requirements,
    contractors: inputs.contractors,
    documents: inputs.documents,
    now: complianceToday(),
    mode: can(basics.plan, "requirements") ? "requirements" : "basic",
  });
  return { ...basics, inputs, compliance, loadError: Boolean(error) };
});
