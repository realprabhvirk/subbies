import type { Metadata } from "next";
import { Plus, Users } from "lucide-react";

import { PageHeader } from "@/app/components/page-header";
import { complianceTodayUtcMs } from "@/lib/time/compliance-today";
import { bucketContractors } from "@/lib/dashboard-buckets";
import { Segmented } from "@/app/components/segmented";
import { CONTRACTOR_FILTERS, parseContractorFilter, type ContractorFilter } from "@/lib/contractor-filter";

import { createClient } from "@/lib/supabase/server";
import { getDashboardCompany } from "@/lib/billing/page-access";
import { canAddContractor } from "@/lib/billing/entitlements";
import { DAILY_LIMIT_MESSAGE } from "@/lib/email/send-cap";
import { Alert } from "@/app/components/alert";
import { EmptyState } from "@/app/components/empty-state";
import { ButtonLink } from "@/app/components/button";
import type { Contractor, DocumentStatus } from "@/lib/types";
import { UpgradePrompt } from "@/app/components/upgrade-prompt";
import { LimitBanner } from "@/app/dashboard/_components/limit-banner";
import { getSubscriptionRow } from "@/lib/billing/entitlements";
import { contractorLimitFor, pausedContractorIds } from "@/lib/billing/contractor-pause";
import { bannerName } from "@/lib/contractor-banner";
import { ContractorSearchList } from "./_components/contractor-search";

export const metadata: Metadata = { title: "Contractors" };

type ContractorRow = Pick<
  Contractor,
  "id" | "business_name" | "contact_name" | "email" | "trade" | "status" | "created_at" | "archived_at"
>;

export default async function ContractorsPage(
  props: PageProps<"/dashboard/contractors">,
) {
  const company = await getDashboardCompany();
  if (!company) return null;

  const searchParams = await props.searchParams;
  const createdParam = searchParams.created;
  const emailIssue =
    typeof searchParams.email === "string" ? searchParams.email : null;
  const deleted = searchParams.deleted === "1";
  const archivedParam = searchParams.archived;
  const filter = parseContractorFilter(searchParams.status);

  const supabase = await createClient();
  // Independent of each other: the limit check never reads the list, and the
  // documents are found by company, not by the ids the list returns.
  const [{ data, error }, limitCheck, { data: docs }] = await Promise.all([
    supabase
      .from("contractors")
      .select("id, business_name, contact_name, email, trade, status, created_at, archived_at")
      .eq("company_id", company.id)
      .order("created_at", { ascending: false }),
    canAddContractor(company.id),
    supabase
      .from("contractor_documents")
      .select("contractor_id, status, expiry_date, contractors!inner(company_id)")
      .eq("contractors.company_id", company.id)
      // Live documents only, so "2/3 approved" isn't inflated by archived
      // records or a replacement still waiting on the contractor.
      .is("archived_at", null)
      .is("replaces_document_id", null),
  ]);

  const everyone = (data ?? []) as ContractorRow[];
  // The register is live contractors only. Archived ones keep all their data
  // and are listed under their own filter.
  const contractors = everyone.filter((c) => !c.archived_at);
  const archived = everyone.filter((c) => c.archived_at);
  // Redirects carry an id, never a name (lib/contractor-banner.ts).
  const created = bannerName(createdParam, everyone);
  const archivedName = bannerName(archivedParam, everyone);
  // Over the plan's limit after a downgrade: paused, not deleted.
  const paused = pausedContractorIds(everyone, contractorLimitFor((await getSubscriptionRow(company.id))?.plan));

  // Per-contractor document progress, plus the expiry dates the filter chips
  // need (the same buckets the dashboard tiles use).
  const progress = new Map<string, { approved: number; total: number }>();
  // If the list itself failed to load, count nothing, as if it were empty.
  const docRows = (everyone.length > 0 ? (docs ?? []) : []) as unknown as {
    contractor_id: string;
    status: DocumentStatus;
    expiry_date: string | null;
  }[];
  for (const doc of docRows) {
    const entry = progress.get(doc.contractor_id) ?? { approved: 0, total: 0 };
    entry.total += 1;
    if (doc.status === "approved") entry.approved += 1;
    progress.set(doc.contractor_id, entry);
  }

  const buckets = bucketContractors({
    contractors,
    docs: docRows,
    todayMs: complianceTodayUtcMs(),
  });
  const matches: Record<ContractorFilter, (c: ContractorRow) => boolean> = {
    all: () => true,
    approved: (c) => c.status === "approved" && !buckets.expiredIds.has(c.id),
    pending: (c) =>
      c.status === "pending" || c.status === "awaiting_review" || c.status === "attention_required",
    expiring: (c) => buckets.expiringIds.has(c.id),
    expired: (c) => buckets.expiredIds.has(c.id),
    archived: () => true,
  };
  const filterCounts: Record<ContractorFilter, number> = {
    all: contractors.length,
    approved: buckets.approvedCount,
    pending: buckets.pendingCount,
    expiring: buckets.expiringIds.size,
    expired: buckets.expiredIds.size,
    archived: archived.length,
  };
  const visible = filter === "archived" ? archived : contractors.filter(matches[filter]);

  const dateFmt = new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const counts = {
    total: contractors.length,
    approved: contractors.filter((c) => c.status === "approved").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contractors"
        description={
          contractors.length === 0
            ? "Everyone you've requested compliance documents from."
            : `${counts.total} on the register · ${counts.approved} fully approved`
        }
        actions={
          limitCheck.allowed ? (
            <ButtonLink href="/dashboard/contractors/new">
              <Plus className="h-5 w-5" strokeWidth={2.25} aria-hidden />
              Add contractor
            </ButtonLink>
          ) : undefined
        }
      />

      {!limitCheck.allowed &&
        (limitCheck.planError ? (
          <UpgradePrompt error={limitCheck.planError} />
        ) : (
          <LimitBanner resource="contractors" limit={limitCheck.limit} accessLapsed={limitCheck.accessLapsed} />
        ))}

      {created && (
        <Alert tone={emailIssue ? "warning" : "success"}>
          {emailIssue === "not_configured" ? (
            <>
              <strong>{created}</strong> was added, but the onboarding email
              couldn&apos;t be sent because email isn&apos;t configured yet. Use{" "}
              <em>Resend request</em> once it&apos;s set up.
            </>
          ) : emailIssue === "send_failed" ? (
            <>
              <strong>{created}</strong> was added, but the onboarding email
              failed to send. Try <em>Resend request</em> in a moment.
            </>
          ) : emailIssue === "daily_limit" ? (
            <>
              <strong>{created}</strong> was added, but the onboarding email
              wasn&apos;t sent: {DAILY_LIMIT_MESSAGE} Use <em>Resend request</em>{" "}
              then.
            </>
          ) : (
            <>
              <strong>{created}</strong> was added and the onboarding request
              has been emailed.
            </>
          )}
        </Alert>
      )}

      {archivedName && (
        <Alert tone="success">
          <strong>{archivedName}</strong> was archived. Their documents and history are
          kept, and you can restore them from the Archived filter.
        </Alert>
      )}

      {deleted && (
        <Alert tone="success">
          The contractor was deleted, along with their documents and files.
        </Alert>
      )}

      {error && (
        <Alert tone="error">
          We couldn&apos;t load your contractors. Refresh to try again.
        </Alert>
      )}

      {everyone.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No contractors yet"
          description="Add a contractor to request their compliance documents and send them a secure upload link."
          action={
            limitCheck.allowed ? (
              <ButtonLink href="/dashboard/contractors/new">
                <Plus className="h-5 w-5" strokeWidth={2} aria-hidden />
                Add contractor
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <>
          <Segmented
            ariaLabel="Filter contractors by status"
            active={filter}
            items={CONTRACTOR_FILTERS.map((f) => ({
              key: f.id,
              label: f.label,
              href: f.id === "all" ? "/dashboard/contractors" : `/dashboard/contractors?status=${f.id}`,
              count: filterCounts[f.id],
            }))}
          />

          {visible.length === 0 ? (
            <EmptyState
              icon={Users}
              title={filter === "archived" ? "No archived contractors" : "No contractors match this filter"}
              description={
                filter === "archived"
                  ? "Contractors you archive are kept here with all their documents, and can be restored."
                  : "Nothing on the register is in this state right now."
              }
              action={
                <ButtonLink href="/dashboard/contractors" variant="secondary">
                  Show all contractors
                </ButtonLink>
              }
            />
          ) : (
            <ContractorSearchList
              rows={visible.map((c) => ({
                id: c.id,
                name: c.business_name,
                contact: c.contact_name,
                trade: c.trade,
                email: c.email,
                status: c.status,
                added: c.archived_at
                  ? `Archived ${dateFmt.format(new Date(c.archived_at))}`
                  : `Added ${dateFmt.format(new Date(c.created_at))}`,
                approved: progress.get(c.id)?.approved ?? 0,
                total: progress.get(c.id)?.total ?? 0,
                paused: paused.has(c.id),
                canResend:
                  !c.archived_at &&
                  !paused.has(c.id) &&
                  (c.status === "pending" ||
                    c.status === "awaiting_review" ||
                    c.status === "attention_required"),
              }))}
            />
          )}
        </>
      )}
    </div>
  );
}
