import { Skeleton } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { CardRowsSkeleton } from "../../../_skeleton-parts";

/** Requirements list, then the add card. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <CardRowsSkeleton rows={4} />
      <Skeleton className="h-36 rounded-card" />
    </SkeletonFrame>
  );
}
