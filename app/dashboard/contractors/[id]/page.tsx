import type { Metadata } from "next";
import { TabStrip } from "@/app/components/tab-strip";
import { notFound } from "next/navigation";
import { Mail, Phone, Briefcase, Hash, FileCheck, History } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { getDashboardCompany } from "@/lib/billing/page-access";
import { StatusBadge } from "@/app/components/status-badge";
import { PageHeader } from "@/app/components/page-header";
import { SectionCard } from "@/app/components/section-card";
import { buildContractorActivity } from "@/lib/contractor-activity";
import {
  flattenDocumentFiles,
  groupFilesByDocument,
  type DocumentWithFiles,
  type GroupedFile,
} from "@/lib/document-files-logic";
import { formatAbn, isMissingColumnError } from "@/lib/contractor-details-logic";
import { formatPhone } from "@/lib/input/phone";
import { describeExpiry, daysUntilExpiry } from "@/lib/reminders/expiry-logic";
import { complianceToday } from "@/lib/time/compliance-today";
import { arrangeDocuments, describeRequirement } from "@/lib/document-lifecycle-logic";
import { formatNoteTimestamp } from "@/lib/contractor-notes-logic";
import type {
  ContractorStatus,
  DocumentStatus,
  ProjectStatus,
} from "@/lib/types";
import { DocumentReviewList } from "./_components/document-review-list";
import { ContractorActivity } from "./_components/contractor-activity";
import { ContractorProjects } from "./_components/contractor-projects";
import { ContractorDetailsPanel } from "./_components/contractor-details-panel";
import { ResendRequestsPanel } from "./_components/resend-requests-panel";
import { Alert } from "@/app/components/alert";
import { ArchivedBanner } from "./_components/archived-banner";
import { getSubscriptionRow } from "@/lib/billing/entitlements";
import { isContractorPaused } from "@/lib/billing/contractor-pause-server";
import { PAUSED_CONTRACTOR_MESSAGE } from "@/lib/billing/contractor-pause";
import { DocumentHistory, type HistoryItem } from "./_components/document-history";
import { NotesPanel } from "./_components/notes-panel";
import type { NoteView } from "./notes-actions";

export const metadata: Metadata = { title: "Contractor" };

const TABS = [
  { id: "documents", label: "Documents" },
  { id: "projects", label: "Projects" },
  { id: "notes", label: "Notes" },
  { id: "activity", label: "Activity" },
  { id: "details", label: "Details" },
] as const;

type TabId = (typeof TABS)[number]["id"];

interface DocRow {
  id: string;
  status: DocumentStatus;
  expiry_date: string | null;
  rejection_reason: string | null;
  archived_at: string | null;
  replaces_document_id: string | null;
  created_at: string;
  updated_at: string;
  document_types: { name: string; default_duration_months: number } | null;
}

interface ArchivedRow {
  id: string;
  expiry_date: string | null;
  archived_at: string;
  document_types: { name: string } | null;
}

/** "20 Sept 2026" for a calendar date (a Postgres `date`, no time and no zone). */
function formatDateOnly(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** "28 Sept 2026" for a moment in time, read in Sydney like the emails and notes. */
function formatMoment(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Australia/Sydney",
  }).format(new Date(iso));
}

interface AssignmentRow {
  id: string;
  role_on_project: string | null;
  assigned_at: string;
  removed_at: string | null;
  projects: { id: string; name: string; status: ProjectStatus } | null;
}

export default async function ContractorDetailPage(
  props: PageProps<"/dashboard/contractors/[id]">,
) {
  const { id } = await props.params;
  const company = await getDashboardCompany();
  if (!company) return null;

  const sp = await props.searchParams;
  const requested = typeof sp.tab === "string" ? sp.tab : "documents";
  const tab: TabId = TABS.some((t) => t.id === requested)
    ? (requested as TabId)
    : "documents";

  const supabase = await createClient();

  interface ContractorRow {
    id: string;
    business_name: string;
    contact_name: string | null;
    email: string;
    phone: string | null;
    abn?: string | null;
    trade: string | null;
    status: ContractorStatus;
    created_at: string;
    archived_at?: string | null;
  }

  const loadContractor = async () => {
    const full = await supabase
      .from("contractors")
      .select("id, business_name, contact_name, email, phone, abn, trade, status, created_at, archived_at")
      .eq("id", id)
      .eq("company_id", company.id)
      .maybeSingle<ContractorRow>();

    // `abn` and `archived_at` arrived in later migrations. On a deploy that lands before that
    // migration has run, selecting it is an error, which would otherwise read as
    // "this contractor doesn't exist" for every contractor. Fall back to the
    // columns that were always there so the page keeps working either way.
    if (full.error && isMissingColumnError(full.error)) {
      return supabase
        .from("contractors")
        .select("id, business_name, contact_name, email, phone, trade, status, created_at")
        .eq("id", id)
        .eq("company_id", company.id)
        .maybeSingle<ContractorRow>();
    }
    return full;
  };

  // Everything is asked for at once, by the id in the URL, instead of waiting
  // for the contractor row first. That row is still what decides whether this
  // page exists: nothing else is looked at until it has come back as this
  // company's. The rest carry the same company filter themselves, so another
  // company's contractor id finds nothing in any of them.
  //
  // Files are fetched as a separate query rather than embedded in the live
  // and archived contractor_documents selects below. An embed failure poisons
  // the whole query's result — with this contractor's actual document
  // requirements one of the two things riding on it, that previously meant a
  // files-table hiccup could make a contractor with a full document history
  // render as "no documents were requested from this contractor" with nothing
  // logged to say why. Kept separate, its own failure only costs filenames on
  // already-uploaded documents, logged rather than swallowed. It reads through
  // contractor_documents because that starts from this contractor's few
  // documents; joining from the files table scans every file there is.
  const [
    { data: contractor, error: contractorError },
    { data: docsData, error: docsError },
    { data: archivedData, error: archivedError },
    { data: assignmentData },
    { count: notesCount },
    fileResult,
    noteResult,
    paused,
  ] = await Promise.all([
    loadContractor(),
    supabase
      .from("contractor_documents")
      .select(
        "id, status, expiry_date, rejection_reason, archived_at, replaces_document_id, created_at, updated_at, document_types(name, default_duration_months), contractors!inner(company_id)",
      )
      .eq("contractor_id", id)
      .eq("contractors.company_id", company.id)
      .is("archived_at", null),
    supabase
      .from("contractor_documents")
      .select("id, expiry_date, archived_at, document_types(name), contractors!inner(company_id)")
      .eq("contractor_id", id)
      .eq("contractors.company_id", company.id)
      .not("archived_at", "is", null)
      .order("archived_at", { ascending: false }),
    supabase
      .from("project_contractors")
      .select(
        "id, role_on_project, assigned_at, removed_at, projects(id, name, status), contractors!inner(company_id)",
      )
      .eq("contractor_id", id)
      .eq("contractors.company_id", company.id)
      .order("assigned_at", { ascending: false }),
    supabase
      .from("contractor_notes")
      .select("id", { count: "exact", head: true })
      .eq("contractor_id", id)
      .eq("company_id", company.id),
    // Only the tabs that list or count files ask for them.
    tab === "documents" || tab === "details"
      ? supabase
          .from("contractor_documents")
          // Archived ones too: the history section lists their files.
          .select("id, archived_at, contractor_document_files(id, file_name), contractors!inner(company_id)")
          .eq("contractor_id", id)
          .eq("contractors.company_id", company.id)
      : null,
    // Only fetched on the tab that shows them.
    tab === "notes"
      ? supabase
          .from("contractor_notes")
          .select("id, body, created_at")
          .eq("contractor_id", id)
          .eq("company_id", company.id)
          .order("created_at", { ascending: false })
      : null,
    // The plan is already in hand for this render (getCompanyContext).
    getSubscriptionRow(company.id).then((sub) => isContractorPaused(company.id, id, sub?.plan ?? null)),
  ]);

  if (contractorError) {
    console.error("ContractorDetailPage: contractor query failed", contractorError);
  }
  if (!contractor) notFound();

  if (docsError) {
    console.error("ContractorDetailPage: documents query failed", docsError);
  }
  if (archivedError) {
    console.error("ContractorDetailPage: archived documents query failed", archivedError);
  }

  const docRows = (docsData ?? []) as unknown as DocRow[];
  const archivedRows = (archivedData ?? []) as unknown as ArchivedRow[];
  const assignmentRows = (assignmentData ?? []) as unknown as AssignmentRow[];

  // Live and archived documents' files came back in one query, split apart by
  // document id here.
  let filesByDoc = new Map<string, GroupedFile[]>();
  let totalFiles = 0;
  const allDocIds = [...docRows, ...archivedRows].map((d) => d.id);
  if (fileResult?.error) {
    console.error(
      "ContractorDetailPage: file list query failed, showing documents without filenames",
      fileResult.error,
    );
  } else {
    filesByDoc = groupFilesByDocument(
      flattenDocumentFiles((fileResult?.data ?? []) as unknown as DocumentWithFiles[]),
    );
    totalFiles = allDocIds.reduce((n, docId) => n + (filesByDoc.get(docId)?.length ?? 0), 0);
  }

  const now = complianceToday();

  // Live documents, ordered by name with any pending updated copy directly
  // beneath the approved one it will replace, and flagged for the UI.
  const arranged = arrangeDocuments(
    docRows.map((d) => ({
      id: d.id,
      status: d.status,
      archived_at: d.archived_at,
      replaces_document_id: d.replaces_document_id,
      documentName: d.document_types?.name ?? "Document",
      defaultDurationMonths: d.document_types?.default_duration_months ?? 12,
      expiryDate: d.expiry_date,
      rejectionReason: d.rejection_reason,
    })),
  );

  const documents = arranged.map((d) => ({
    id: d.id,
    documentName: d.documentName,
    defaultDurationMonths: d.defaultDurationMonths,
    status: d.status,
    files: filesByDoc.get(d.id) ?? [],
    expiryDate: d.expiryDate,
    // Same date maths as the reminder job, so this badge and the emails
    // can't disagree about whether something is expiring.
    expiryStatus: d.status === "approved" ? describeExpiry(d.expiryDate, now) : null,
    rejectionReason: d.rejectionReason,
    isReplacement: d.isReplacement,
    hasPendingReplacement: d.hasPendingReplacement,
    isOnlyCurrent: d.isOnlyCurrent,
  }));

  // One checklist row per REQUIREMENT: an updated copy in flight is folded
  // into the document it will replace rather than listed as a second box.
  const resendable = arranged
    .filter((d) => !d.isReplacement)
    .map((d) => {
      const days = d.expiryDate ? daysUntilExpiry(d.expiryDate, now) : null;
      return {
        id: d.id,
        name: d.documentName,
        note: describeRequirement({
          status: d.status,
          expiryLabel: d.expiryDate ? formatDateOnly(d.expiryDate) : null,
          expired: d.status === "approved" && days !== null && days < 0,
          hasPendingReplacement: d.hasPendingReplacement,
        }),
      };
    });

  const history: HistoryItem[] = archivedRows.map((d) => ({
    id: d.id,
    documentName: d.document_types?.name ?? "Document",
    expiryLabel: d.expiry_date ? formatDateOnly(d.expiry_date) : null,
    archivedLabel: formatMoment(d.archived_at),
    files: filesByDoc.get(d.id) ?? [],
  }));

  let notes: NoteView[] = [];
  if (noteResult) {
    const { data: noteRows, error: notesError } = noteResult;
    if (notesError) {
      console.error("ContractorDetailPage: notes query failed", notesError);
    }
    notes = ((noteRows ?? []) as { id: string; body: string; created_at: string }[]).map((n) => ({
      id: n.id,
      body: n.body,
      createdLabel: formatNoteTimestamp(n.created_at),
    }));
  }

  const projects = assignmentRows
    .filter((a) => a.projects)
    .map((a) => ({
      assignmentId: a.id,
      projectId: a.projects!.id,
      projectName: a.projects!.name,
      projectStatus: a.projects!.status,
      role: a.role_on_project,
      assignedAt: a.assigned_at,
      removedAt: a.removed_at,
    }));

  const activity = buildContractorActivity({
    createdAt: contractor.created_at,
    documents: docRows.map((d) => ({
      id: d.id,
      name: d.document_types?.name ?? "Document",
      status: d.status,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
      expiryDate: d.expiry_date,
      rejectionReason: d.rejection_reason,
    })),
    assignments: assignmentRows
      .filter((a) => a.projects)
      .map((a) => ({
        id: a.id,
        projectName: a.projects!.name,
        assignedAt: a.assigned_at,
        removedAt: a.removed_at,
      })),
  });

  const meta = [
    contractor.trade ? { icon: Briefcase, text: contractor.trade } : null,
    { icon: Mail, text: contractor.email },
    contractor.phone ? { icon: Phone, text: formatPhone(contractor.phone), mono: true } : null,
    contractor.abn
      ? { icon: Hash, label: "ABN", text: formatAbn(contractor.abn), mono: true }
      : null,
  ].filter(Boolean) as { icon: typeof Mail; text: string; label?: string; mono?: boolean }[];

  const activeProjectCount = projects.filter((p) => !p.removedAt).length;
  const archivedAt = contractor.archived_at ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/dashboard/contractors", label: "Contractors" }}
        title={contractor.business_name}
        description={contractor.contact_name ?? undefined}
        actions={<StatusBadge kind="contractor" status={contractor.status} />}
        rule={false}
        meta={
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-muted">
            {meta.map((m, i) => {
              const Icon = m.icon;
              return (
                <div key={i} className="inline-flex min-w-0 items-center gap-1.5">
                  <dt className="contents">
                    <Icon className="h-4 w-4 shrink-0 text-ink-subtle" strokeWidth={2} aria-hidden />
                    {m.label && <span className="label-caps text-ink-muted">{m.label}</span>}
                  </dt>
                  <dd className={`truncate ${m.mono ? "font-mono text-xs text-ink" : "text-ink"}`}>
                    {m.text}
                  </dd>
                </div>
              );
            })}
          </dl>
        }
      />

      {!archivedAt && paused && (
        <Alert tone="info">{PAUSED_CONTRACTOR_MESSAGE}</Alert>
      )}

      {archivedAt && (
        <ArchivedBanner
          contractorId={contractor.id}
          name={contractor.business_name}
          archivedLabel={formatMoment(archivedAt)}
        />
      )}

      {/* Scrolls sideways on a narrow phone rather than pushing the whole page
          wider. The bottom rule is an inset shadow, not a border, so the
          active tab's underline can sit on it without the -mb-px overhang
          that a scroll container would clip. */}
      <TabStrip
        ariaLabel="Contractor sections"
        active={tab}
        items={TABS.map((t) => {
          const count =
            t.id === "projects" && activeProjectCount > 0
              ? activeProjectCount
              : t.id === "notes" && (notesCount ?? 0) > 0
                ? (notesCount ?? 0)
                : null;
          return {
            key: t.id,
            href: `/dashboard/contractors/${contractor.id}?tab=${t.id}`,
            label: t.label,
            extra:
              count !== null ? (
                <span className="rounded-full bg-surface-muted px-2 font-mono text-2xs text-ink-muted">{count}</span>
              ) : undefined,
          };
        })}
      />

      {tab === "documents" && (
        <div className="space-y-6">
          <SectionCard
            id="documents"
            icon={FileCheck}
            tone="brand"
            title="Documents"
            subtitle="Review each submitted document, set its expiry date, and approve or reject it."
            flush
            // The last rows' menus hang below the card; don't cut them off.
            className="overflow-visible!"
          >
            <DocumentReviewList documents={documents} />
          </SectionCard>
          {!archivedAt && (
            <ResendRequestsPanel
              contractorId={contractor.id}
              contractorEmail={contractor.email}
              documents={resendable}
            />
          )}
          <DocumentHistory items={history} />
        </div>
      )}

      {tab === "projects" && (
        <ContractorProjects projects={projects} />
      )}

      {tab === "notes" && (
        <NotesPanel contractorId={contractor.id} initialNotes={notes} />
      )}

      {tab === "details" && (
        <ContractorDetailsPanel
          contractorId={contractor.id}
          initial={{
            businessName: contractor.business_name,
            contactName: contractor.contact_name ?? "",
            email: contractor.email,
            phone: formatPhone(contractor.phone),
            abn: formatAbn(contractor.abn),
          }}
          archived={Boolean(archivedAt)}
          counts={{
            // Everything that will be deleted: live, pending copies and archived.
            documents: docRows.length + archivedRows.length,
            files: totalFiles,
            projects: projects.length,
            notes: notesCount ?? 0,
          }}
        />
      )}

      {tab === "activity" && (
        <SectionCard
          id="activity"
          icon={History}
          tone="pending"
          title="Activity"
          subtitle="Everything that's happened with this contractor, most recent first."
          flush
        >
          <ContractorActivity events={activity} />
        </SectionCard>
      )}
    </div>
  );
}
