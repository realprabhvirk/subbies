import { Skeleton, SkeletonText } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { HeaderSkeleton } from "../_skeleton-parts";

/** Header, then the project cards. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <HeaderSkeleton
        title="Projects"
        description="Which contractors are on which job, and whether everyone on site is compliant."
        action="w-42"
      />
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex flex-col rounded-card border border-line bg-surface p-card shadow-sm sm:p-6">
            <div className="flex h-9 items-start">
              <Skeleton className="h-8 w-28 rounded-full" />
            </div>
            <p className="mt-4 font-display text-card-title font-semibold leading-tight">
              <SkeletonText>Project name</SkeletonText>
            </p>
            <p className="mt-2 text-xs">
              <SkeletonText>1 Street Road, Suburb</SkeletonText>
            </p>
            <div className="mt-auto pt-6">
              <div className="border-t border-line pt-4">
                <p className="flex items-center justify-between text-sm">
                  <SkeletonText>0 contractors</SkeletonText>
                  <SkeletonText>All compliant</SkeletonText>
                </p>
                <div className="mt-3 h-2 rounded-full bg-line" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </SkeletonFrame>
  );
}
