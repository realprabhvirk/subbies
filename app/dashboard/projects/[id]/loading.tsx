import { CalendarClock, Camera, ClipboardList, MapPin, ShieldCheck, TriangleAlert, Users } from "lucide-react";

import { SectionCard } from "@/app/components/section-card";
import { Skeleton } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { EXPIRING_WINDOW_DAYS } from "@/lib/dashboard-buckets";
import { RowsSkeleton, TileSkeleton } from "../../_skeleton-parts";

/** Overview: four stat tiles, needs attention, then location and photos. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <TileSkeleton tone="brand" icon={ShieldCheck} label="Project compliance" caption="Against this project's requirements" />
        <TileSkeleton tone="approved" icon={Users} label="Contractors cleared" caption="Cleared for site" captionReady />
        <TileSkeleton tone="expired" icon={ClipboardList} label="Outstanding requirements" caption="Mandatory documents not yet valid" />
        <TileSkeleton tone="expiring" icon={CalendarClock} label="Expiring soon" caption={`Within ${EXPIRING_WINDOW_DAYS} days`} captionReady />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard icon={TriangleAlert} tone="brand" title="Needs attention" flush className="lg:col-span-2">
          <RowsSkeleton rows={4} disc="h-11 w-11" />
        </SectionCard>
        <div className="min-w-0 space-y-6">
          <SectionCard icon={MapPin} tone="neutral" title="Location">
            <Skeleton className="aspect-video rounded-lg" />
          </SectionCard>
          <SectionCard icon={Camera} tone="neutral" title="Jobsite photos">
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </SkeletonFrame>
  );
}
