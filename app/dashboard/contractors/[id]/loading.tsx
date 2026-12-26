import { FileCheck } from "lucide-react";

import { SectionCard } from "@/app/components/section-card";
import { Skeleton, SkeletonText } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { HeaderSkeleton, TabsSkeleton } from "../../_skeleton-parts";

/** Back link, name, contact, status, contact details, tabs, documents. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <HeaderSkeleton
        back
        title={<SkeletonText>Contractor name</SkeletonText>}
        description={<SkeletonText>Contact name</SkeletonText>}
        meta={
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {["Trade name", "name@example.com"].map((t) => (
              <span key={t} className="inline-flex items-center">
                <SkeletonText>{t}</SkeletonText>
              </span>
            ))}
            <span className="inline-flex items-center font-mono text-xs">
              <SkeletonText>0400 000 000</SkeletonText>
            </span>
          </div>
        }
        action="h-8! w-44 rounded-full"
      />
      <TabsSkeleton labels={["Documents", "Projects", "Notes", "Activity", "Details"]} />
      <SectionCard
        icon={FileCheck}
        tone="brand"
        title="Documents"
        subtitle="Review each submitted document, set its expiry date, and approve or reject it."
        flush
      >
        <ul className="divide-y divide-line border-t border-line">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="px-card py-4 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="font-semibold">
                  <SkeletonText>Document name here</SkeletonText>
                </p>
                <div className="flex h-11 items-center gap-2">
                  <Skeleton className="h-6 w-36" />
                  <Skeleton className="h-8 w-28 rounded-full" />
                </div>
              </div>
              <Skeleton className="mt-3 h-9 w-36 pointer-coarse:h-11" />
            </li>
          ))}
        </ul>
      </SectionCard>
    </SkeletonFrame>
  );
}
