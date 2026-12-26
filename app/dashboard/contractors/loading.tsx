import { ListRow } from "@/app/components/list-row";
import { Skeleton, SkeletonText } from "@/app/components/skeleton";
import { SkeletonFrame } from "@/app/components/skeleton-frame";
import { CONTRACTOR_FILTERS } from "@/lib/contractor-filter";
import { FilterBarSkeleton, HeaderSkeleton } from "../_skeleton-parts";

const progress = (
  <div className="w-28">
    <p className="font-mono text-xs">
      <SkeletonText>1/3 done</SkeletonText>
    </p>
    <div className="mt-1.5 h-1.5 rounded-full bg-line" />
  </div>
);
const added = (
  <span className="whitespace-nowrap font-mono text-xs">
    <SkeletonText>Added 1 Jan 2026</SkeletonText>
  </span>
);

/** Header, the status filters, search, then the register. */
export default function Loading() {
  return (
    <SkeletonFrame className="space-y-6">
      <HeaderSkeleton
        title="Contractors"
        description={<SkeletonText>14 on the register · 3 fully approved</SkeletonText>}
        action="w-48"
      />
      <FilterBarSkeleton labels={CONTRACTOR_FILTERS.map((f) => f.label)} />
      <div className="space-y-3">
        <Skeleton className="h-13 sm:max-w-md" />
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-sm">
          <ul className="divide-y divide-line">
            {Array.from({ length: 6 }).map((_, i) => (
              <ListRow
                key={i}
                leading={<Skeleton className="h-11 w-11 shrink-0 rounded-full" />}
                title={<SkeletonText>Contractor name</SkeletonText>}
                meta={<SkeletonText>Trade · name@example.com</SkeletonText>}
                footer={
                  <>
                    <Skeleton className="h-7 w-40 rounded-full" />
                    {progress}
                    {added}
                  </>
                }
                trailing={
                  <>
                    {progress}
                    <span className="flex w-52">
                      <Skeleton className="h-8 w-44 rounded-full" />
                    </span>
                    <span className="hidden w-44 xl:block">{added}</span>
                  </>
                }
              />
            ))}
          </ul>
        </div>
      </div>
    </SkeletonFrame>
  );
}
