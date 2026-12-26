import { FillBar } from "@/app/components/fill-bar";
import { SkeletonText } from "@/app/components/skeleton";
import { getProjectWorkspace } from "../_lib/workspace";

/**
 * The project's compliance as one big number and a bar, next to the title.
 * Async, rendered inside a Suspense boundary in the layout so the header and
 * tabs paint first.
 */
export async function ComplianceFigure({ projectId }: { projectId: string }) {
  const ws = await getProjectWorkspace(projectId);
  if (!ws) return null;
  const { percent, clearedCount, assignedCount } = ws.compliance;

  if (percent === null) {
    return <p className="text-sm text-ink-muted">No contractors assigned</p>;
  }
  return (
    <div className="w-full max-w-64" aria-label={`Project compliance ${percent}%, ${clearedCount} of ${assignedCount} contractors cleared`}>
      <div className="flex items-baseline gap-2">
        <span className="figure text-5xl text-ink">{percent}%</span>
        <span className="text-sm text-ink-muted">compliant</span>
      </div>
      <div aria-hidden className="mt-2">
        <FillBar percent={percent} color="bg-brand" />
      </div>
      <p className="mt-1.5 font-mono text-xs text-ink-muted">
        {clearedCount} of {assignedCount} cleared
      </p>
    </div>
  );
}

/** The same three lines, so the tabs below don't move when the number lands. */
export function ComplianceFigureSkeleton() {
  return (
    <div className="w-full max-w-64" aria-hidden>
      <div className="flex items-baseline gap-2">
        <span className="figure text-5xl">
          <SkeletonText>50%</SkeletonText>
        </span>
        <span className="text-sm">
          <SkeletonText>compliant</SkeletonText>
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-line" />
      <p className="mt-1.5 font-mono text-xs">
        <SkeletonText>3 of 6 cleared</SkeletonText>
      </p>
    </div>
  );
}
