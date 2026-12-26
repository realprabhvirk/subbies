/**
 * How many contractors are assigned to, and cleared for, each of a company's
 * projects: the counts on the projects list and the dashboard. Same engine as
 * the project workspace, with only what a count needs.
 *
 * Every query is filtered by the company id rather than by ids from an earlier
 * query, so they all go out together. Meant for the signed-in client, so RLS
 * applies as well.
 *
 * Only approved documents are loaded: whether a contractor is cleared depends
 * on nothing else (an uploaded, rejected or requested document only decides
 * which kind of "not cleared" to show, and a count never shows that).
 * rollup.test.ts holds the engine to it.
 */
import { computeProjectCompliance, type EngineContractor, type EngineRequirement } from "../compliance/project.ts";
import { complianceToday } from "../time/compliance-today.ts";
import type { ContractorStatus } from "../types.ts";
import { isMissingTable } from "./compliance-data.ts";

/** The parts of the Supabase query builder this uses. Loose so tests can fake it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from(table: string): any };

export interface ApprovedDoc {
  contractorId: string;
  documentTypeId: string;
  expiryDate: string | null;
  replacesDocumentId: string | null;
}

/** PostgREST silently stops at this many rows. */
const MAX_ROWS = 1000;

/**
 * Every live approved document of the company's unarchived contractors.
 * A response that stopped at the row limit is loaded again in pages, so a big
 * company never gets counts from part of its documents. Empty on an error.
 */
export async function loadApprovedDocs(db: Db, companyId: string): Promise<ApprovedDoc[]> {
  const query = () =>
    db
      .from("contractor_documents")
      .select("document_type_id, expiry_date, replaces_document_id, contractors!inner(id)")
      .eq("contractors.company_id", companyId)
      .is("contractors.archived_at", null)
      .eq("status", "approved")
      // History rows are records, never evidence of compliance.
      .is("archived_at", null);
  type Row = { document_type_id: string; expiry_date: string | null; replaces_document_id: string | null; contractors: { id: string } };

  const first = await query();
  let rows = (first.data ?? []) as Row[];
  if (rows.length > 0 && rows.length % MAX_ROWS === 0) {
    rows = [];
    for (let from = 0; ; from += MAX_ROWS) {
      const { data, error } = await query()
        .order("id", { ascending: true })
        .range(from, from + MAX_ROWS - 1);
      if (error) return [];
      rows.push(...((data ?? []) as Row[]));
      if ((data ?? []).length < MAX_ROWS) break;
    }
  }
  return rows.map((d) => ({
    contractorId: d.contractors.id,
    documentTypeId: d.document_type_id,
    expiryDate: d.expiry_date,
    replacesDocumentId: d.replaces_document_id,
  }));
}

export interface ProjectCounts {
  assigned: number;
  cleared: number;
}

/** Projects with nobody assigned are left out of the map. */
export async function loadProjectRollup(
  db: Db,
  companyId: string,
  opts: {
    /** From loadApprovedDocs, as a promise so it loads alongside. */
    docs: Promise<ApprovedDoc[]>;
    mode: "requirements" | "basic";
    /** Leave out completed projects. */
    openOnly?: boolean;
  },
): Promise<Map<string, ProjectCounts>> {
  let assignQuery = db
    .from("project_contractors")
    .select("project_id, contractors!inner(id, status), projects!inner(status)")
    .eq("projects.company_id", companyId)
    .is("contractors.archived_at", null)
    .is("removed_at", null);
  let reqQuery = db
    .from("project_requirements")
    .select("id, project_id, document_type_id, is_mandatory, min_days_valid, projects!inner(status)")
    .eq("company_id", companyId);
  if (opts.openOnly) {
    assignQuery = assignQuery.neq("projects.status", "completed");
    reqQuery = reqQuery.neq("projects.status", "completed");
  }
  const [assignRes, reqRes, docs] = await Promise.all([assignQuery, reqQuery, opts.docs]);

  const out = new Map<string, ProjectCounts>();
  if (assignRes.error) return out;
  // Before migration 0022 there are no requirements: basic mode everywhere.
  if (reqRes.error && !isMissingTable(reqRes.error)) return out;

  const contractors = new Map<string, EngineContractor[]>();
  for (const a of (assignRes.data ?? []) as { project_id: string; contractors: { id: string; status: ContractorStatus } }[]) {
    const list = contractors.get(a.project_id) ?? [];
    list.push({ id: a.contractors.id, status: a.contractors.status, businessName: "", trade: null, archived: false });
    contractors.set(a.project_id, list);
  }

  const requirements = new Map<string, EngineRequirement[]>();
  for (const r of ((reqRes.error ? [] : reqRes.data) ?? []) as {
    id: string; project_id: string; document_type_id: string; is_mandatory: boolean; min_days_valid: number | null;
  }[]) {
    const list = requirements.get(r.project_id) ?? [];
    list.push({ id: r.id, documentTypeId: r.document_type_id, documentTypeName: "", isMandatory: r.is_mandatory, minDaysValid: r.min_days_valid });
    requirements.set(r.project_id, list);
  }

  const documents = docs.map((d, i) => ({
    id: String(i),
    contractorId: d.contractorId,
    documentTypeId: d.documentTypeId,
    documentTypeName: "",
    status: "approved" as const,
    expiryDate: d.expiryDate,
    createdAt: "",
    updatedAt: "",
  }));
  const now = complianceToday();
  for (const [projectId, assigned] of contractors) {
    const ids = new Set(assigned.map((c) => c.id));
    const r = computeProjectCompliance({
      requirements: requirements.get(projectId) ?? [],
      contractors: assigned,
      documents: documents.filter((d) => ids.has(d.contractorId)),
      now,
      mode: opts.mode,
    });
    out.set(projectId, { assigned: r.assignedCount, cleared: r.clearedCount });
  }
  return out;
}
