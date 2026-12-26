import { CalendarClock, ChartPie, CircleCheck, CircleDashed, CircleX } from "lucide-react";

import { PageHeader } from "@/app/components/page-header";
import { SectionCard } from "@/app/components/section-card";
import { Skeleton, SkeletonText } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { EXPIRING_WINDOW_DAYS } from "@/lib/dashboard-buckets";
import { CardRowsSkeleton, TileSkeleton } from "./_skeleton-parts";

const LEGEND = ["Approved, not expiring", "Pending onboarding", "Expiring soon", "Expired"];

/**
 * The dashboard with grey bars for the data: greeting, the four stat tiles,
 * then "Needs you" and the compliance overview.
 */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-8">
      <PageHeader
        size="hero"
        eyebrow={<SkeletonText>Wednesday, 30 Dec 2026</SkeletonText>}
        title={
          <>
            <SkeletonText>Good morning</SkeletonText>
            <span className="mt-2 block text-card-title font-semibold">
              <SkeletonText>Company name</SkeletonText>
            </span>
          </>
        }
        description={<SkeletonText>14 contractors on the register · 9 need you</SkeletonText>}
        actions={<Skeleton className="h-12 w-46" />}
      />

      <div className="relative z-10 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <TileSkeleton tone="approved" icon={CircleCheck} label="Approved" caption="of 14 contractors" progress />
        <TileSkeleton tone="pending" icon={CircleDashed} label="Pending onboarding" caption="Still collecting documents" captionReady />
        <TileSkeleton tone="expiring" icon={CalendarClock} label="Expiring soon" caption={`Within ${EXPIRING_WINDOW_DAYS} days`} captionReady />
        <TileSkeleton tone="expired" icon={CircleX} label="Expired" caption="Not cleared for site" captionReady />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <CardRowsSkeleton rows={5} title="Needs you" subtitle="Most urgent first." />
        <SectionCard icon={ChartPie} tone="brand" title="Compliance overview">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-6">
            <Skeleton className="h-48 w-48 shrink-0 rounded-full" />
            <ul className="min-w-56 flex-1 space-y-3.5">
              {LEGEND.map((label) => (
                <li key={label} className="flex items-center gap-3 text-sm">
                  <Skeleton className="h-3 w-3 shrink-0 rounded-full" />
                  <span className="min-w-0 flex-1 text-ink">{label}</span>
                  <Skeleton className="h-6 w-16 rounded-full" />
                </li>
              ))}
            </ul>
          </div>
        </SectionCard>
      </div>
    </SkeletonFrame>
  );
}
