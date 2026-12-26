import { Skeleton, SkeletonText } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { HeaderSkeleton, TabsSkeleton } from "../_skeleton-parts";

/** Header, the three tabs, then the form card and the document types card. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <HeaderSkeleton
        title="Settings"
        description={<SkeletonText>Manage your company details, team, account and billing.</SkeletonText>}
      />
      <TabsSkeleton labels={["Company", "Team", "Account", "Billing"]} />
      <div className="max-w-3xl space-y-6">
        <Skeleton className="h-96 rounded-card" />
        <Skeleton className="h-24 rounded-card" />
      </div>
    </SkeletonFrame>
  );
}
