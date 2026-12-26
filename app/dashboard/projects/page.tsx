import type { Metadata } from "next";

import { createClient } from "@/lib/supabase/server";
import { getDashboardCompany } from "@/lib/billing/page-access";
import { canAddProject, getSubscriptionRow } from "@/lib/billing/entitlements";
import { can, isPlanId } from "@/lib/billing/plans";
import { loadApprovedDocs, loadProjectRollup } from "@/lib/projects/rollup";
import type { ProjectStatus } from "@/lib/types";
import {
  ProjectsManager,
  type ProjectListItem,
} from "./_components/projects-manager";

export const metadata: Metadata = { title: "Projects" };

const STATUS_ORDER: Record<ProjectStatus, number> = {
  active: 0,
  on_hold: 1,
  completed: 2,
};

export default async function ProjectsPage() {
  const company = await getDashboardCompany();
  if (!company) return null;

  const supabase = await createClient();

  const sub = await getSubscriptionRow(company.id);
  const plan = isPlanId(sub?.plan) ? sub!.plan : null;

  // Compliance per project from the one engine: issues = assigned contractors
  // not cleared for that project. Nothing here needs the project ids first.
  const [{ data: projectData, error }, limitCheck, rollup] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, address, status, start_date, end_date")
      .eq("company_id", company.id)
      .order("created_at", { ascending: false }),
    canAddProject(company.id),
    loadProjectRollup(supabase, company.id, {
      docs: loadApprovedDocs(supabase, company.id),
      mode: can(plan, "requirements") ? "requirements" : "basic",
    }),
  ]);

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <p className="rounded-md border border-expired-line bg-expired-bg/70 px-4 py-3 text-sm text-expired">
          We couldn&apos;t load your projects. Refresh to try again.
        </p>
      </div>
    );
  }

  const projects = (projectData ?? []) as {
    id: string;
    name: string;
    address: string | null;
    status: ProjectStatus;
    start_date: string | null;
    end_date: string | null;
  }[];

  const items: ProjectListItem[] = projects
    .map((p) => {
      const c = rollup.get(p.id) ?? { assigned: 0, cleared: 0 };
      return {
        id: p.id,
        name: p.name,
        address: p.address,
        status: p.status,
        startDate: p.start_date,
        endDate: p.end_date,
        contractorCount: c.assigned,
        issueCount: c.assigned - c.cleared,
      };
    })
    .sort(
      (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status],
    );

  return (
    <ProjectsManager
      projects={items}
      atLimit={!limitCheck.allowed}
      limit={limitCheck.limit}
      planError={limitCheck.planError}
    />
  );
}
