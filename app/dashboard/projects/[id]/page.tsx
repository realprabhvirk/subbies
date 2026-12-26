import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CircleCheck, ClipboardList, History, ShieldCheck, TriangleAlert, Users } from "lucide-react";

import { StatTile } from "@/app/components/stat-tile";
import { SectionCard } from "@/app/components/section-card";
import { ListRow, RowList } from "@/app/components/list-row";
import { Avatar } from "@/app/components/avatar";
import { StatusBadge } from "@/app/components/status-badge";
import { Alert } from "@/app/components/alert";
import { ButtonLink } from "@/app/components/button";
import { can } from "@/lib/billing/plans";
import { EXPIRING_WINDOW_DAYS } from "@/lib/compliance/project";
import { getCompanyPlan, getProjectWorkspace } from "./_lib/workspace";
import { loadProjectActivity } from "./_lib/activity";
import { RequestButton } from "./_components/request-button";
import { ActivityFeed } from "./_components/activity-feed";
import { LocationCard } from "./_components/location-card";
import { PhotosCard } from "./_components/photos-card";
import { loadProjectLocation } from "./_lib/location";
import { loadProjectPhotos } from "./_lib/photos";

export const metadata: Metadata = { title: "Project" };

const ATTENTION_SHOWN = 8;

export default async function ProjectOverviewPage(props: PageProps<"/dashboard/projects/[id]">) {
  const { id } = await props.params;
  const context = await getCompanyPlan();
  if (!context) return null;
  const { company, plan } = context;
  const showActivity = can(plan, "activityView");
  // All at once, each filtered by the company. Nothing is shown unless the
  // workspace confirms the project is this company's.
  const [ws, activity, location, photos] = await Promise.all([
    getProjectWorkspace(id),
    showActivity ? loadProjectActivity(id, company.id, { limit: 5 }) : null,
    loadProjectLocation(id, company.id),
    loadProjectPhotos(id, company.id),
  ]);
  if (!ws) return null;
  const { compliance: c, project } = ws;
  const base = `/dashboard/projects/${id}`;

  const attention = c.needsAttention.slice(0, ATTENTION_SHOWN);

  return (
    <div className="space-y-6">
      {ws.loadError && <Alert tone="error">Some compliance data couldn&apos;t be loaded. Refresh to try again.</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          tone="brand"
          icon={ShieldCheck}
          label="Project compliance"
          value={c.percent === null ? "–" : `${c.percent}%`}
          caption={c.percent === null ? "No contractors assigned" : c.mode === "requirements" ? "Against this project's requirements" : "From each contractor's overall status"}
        />
        <StatTile
          tone="approved"
          icon={Users}
          label="Contractors cleared"
          value={
            <span className="whitespace-nowrap">
              {c.clearedCount}
              <span className="text-xl font-bold text-ink-muted"> of {c.assignedCount}</span>
            </span>
          }
          caption="Cleared for site"
        />
        <StatTile
          tone="expired"
          icon={ClipboardList}
          label={c.mode === "requirements" ? "Outstanding requirements" : "Not cleared"}
          value={c.outstandingMandatory}
          caption={c.mode === "requirements" ? "Mandatory documents not yet valid" : "Contractors with an outstanding issue"}
        />
        <StatTile
          tone="expiring"
          icon={CalendarClock}
          label="Expiring soon"
          value={c.expiringCount}
          caption={`Within ${EXPIRING_WINDOW_DAYS} days`}
        />
      </div>

      {/* Phone order: needs attention, location, photos, activity. Desktop:
          compliance on the left two-thirds, location and photos on the right. */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2 lg:row-start-1">
        <SectionCard
          id="attention"
          icon={TriangleAlert}
          tone="brand"
          title="Needs attention"
          count={c.needsAttention.length}
          action={c.needsAttention.length > ATTENTION_SHOWN && can(plan, "documentRegister") ? { href: `${base}/documents`, label: "View all" } : undefined}
          flush={attention.length > 0}
        >
          {c.assignedCount === 0 ? (
            <div className="rounded-lg border border-dashed border-line-strong px-card py-8 text-center">
              <p className="text-sm text-ink-muted">No contractors assigned yet.</p>
              <ButtonLink href={`${base}/contractors`} variant="secondary" className="mt-4">
                Assign contractors
              </ButtonLink>
            </div>
          ) : attention.length === 0 ? (
            <div className="flex flex-col items-center px-card py-8 text-center">
              <CircleCheck className="h-8 w-8 text-approved" strokeWidth={2} aria-hidden />
              <p className="mt-3 text-sm font-semibold text-ink">Everyone on this project is cleared</p>
              <p className="mt-1 text-sm text-ink-muted">Nothing is missing, expired or waiting for review.</p>
            </div>
          ) : (
            <RowList>
              {attention.map((item, i) => {
                const canRequest = item.issue === "missing" || item.issue === "expired" || item.issue === "rejected";
                const action = canRequest ? (
                  <RequestButton projectId={project.id} contractorId={item.contractorId} documentTypeId={item.documentTypeId} />
                ) : (
                  <ButtonLink href={`/dashboard/contractors/${item.contractorId}?tab=documents`} variant="secondary" size="sm">
                    Review
                  </ButtonLink>
                );
                return (
                  <ListRow
                    key={`${item.contractorId}-${item.documentTypeId ?? "c"}-${i}`}
                    leading={<Avatar name={item.businessName} />}
                    title={
                      <Link href={`/dashboard/contractors/${item.contractorId}`} className="hover:underline">
                        {item.businessName}
                      </Link>
                    }
                    meta={item.text}
                    wrapMeta
                    footer={<StatusBadge kind="requirement" status={item.issue} size="sm" />}
                    trailing={<StatusBadge kind="requirement" status={item.issue} />}
                    actions={action}
                  />
                );
              })}
            </RowList>
          )}
        </SectionCard>

        </div>

        <div className="min-w-0 space-y-6 lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <LocationCard projectId={project.id} location={location} freeTextAddress={project.address} />
          <PhotosCard projectId={project.id} photos={photos} />
        </div>

        <div className="min-w-0 lg:col-span-2 lg:row-start-2">
        {showActivity ? (
          <SectionCard
            id="recent-activity"
            icon={History}
            tone="neutral"
            title="Recent activity"
            action={activity && activity.events.length > 0 ? { href: `${base}/activity`, label: "View all" } : undefined}
          >
            {activity && activity.events.length > 0 ? (
              <ActivityFeed projectId={project.id} initial={activity.events} compact />
            ) : (
              <p className="text-sm text-ink-muted">Activity appears here as things change on this project.</p>
            )}
          </SectionCard>
        ) : (
          <SectionCard id="recent-activity" icon={History} tone="neutral" title="Recent activity">
            <p className="text-sm text-ink-muted">
              Changes on this project are being recorded. Activity history is on the Business plan; see the Activity tab.
            </p>
          </SectionCard>
        )}
        </div>
      </div>
    </div>
  );
}
