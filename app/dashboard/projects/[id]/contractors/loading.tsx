import { Skeleton } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { CardRowsSkeleton } from "../../../_skeleton-parts";

/** The assign card, then the contractors list. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <Skeleton className="h-36 rounded-card" />
      <CardRowsSkeleton rows={5} />
    </SkeletonFrame>
  );
}
