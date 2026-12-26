import { Skeleton } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { HeaderSkeleton } from "../../_skeleton-parts";

/** Header, the two-step strip, then the details card. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <HeaderSkeleton
        back
        title="Add contractor"
        description="Enter their details, choose which documents to request, and we'll email them a secure upload link."
      />
      <div className="max-w-2xl space-y-5">
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-9 rounded-none" />
          <Skeleton className="h-9 rounded-none" />
        </div>
        <Skeleton className="h-96 rounded-card" />
      </div>
    </SkeletonFrame>
  );
}
