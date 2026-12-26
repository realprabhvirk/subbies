import type { LucideIcon } from "lucide-react";

import { ListRow, RowList } from "@/app/components/list-row";
import { PageHeader } from "@/app/components/page-header";
import { Skeleton, SkeletonText } from "@/app/components/skeleton";
import { StatTile, type StatTileTone } from "@/app/components/stat-tile";

/*
  Loading placeholders are built from the real components with grey bars where
  the data goes, so they are the same size as the page that replaces them.
  Words and icons that never change are shown for real straight away; anything
  tappable is a grey bar until it works.
*/

/** The real page header. Pass real text for anything that never changes. */
export function HeaderSkeleton({
  title = <SkeletonText>Loading</SkeletonText>,
  description,
  back = false,
  action,
  meta,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  back?: boolean;
  /** Width class of the button on the right, e.g. "w-48". */
  action?: string;
  meta?: React.ReactNode;
}) {
  return (
    <div>
      {back && (
        <div className="mb-4 flex h-11 items-center">
          <Skeleton className="h-5 w-28" />
        </div>
      )}
      <PageHeader
        title={title}
        description={description}
        actions={action && <Skeleton className={`h-12 ${action}`} />}
        meta={meta}
      />
    </div>
  );
}

/** A stat tile with everything but its number (and, if passed as one, its caption). */
export function TileSkeleton({
  caption,
  captionReady = false,
  progress = false,
  ...tile
}: {
  tone: StatTileTone;
  icon: LucideIcon;
  label: string;
  caption: string;
  captionReady?: boolean;
  progress?: boolean;
}) {
  return (
    <StatTile
      {...tile}
      value={<SkeletonText>00</SkeletonText>}
      caption={captionReady ? caption : <SkeletonText>{caption}</SkeletonText>}
      progress={progress ? 0 : undefined}
      progressLabel="Loading"
    />
  );
}

/**
 * A SectionCard with `rows` list rows. Use it where the heading depends on the
 * data; where it never changes, wrap <RowsSkeleton> in the real SectionCard.
 */
export function CardRowsSkeleton({
  rows = 3,
  className = "",
  title = "Loading title",
  subtitle,
}: {
  rows?: number;
  className?: string;
  /** About as long as the real title and subtitle. */
  title?: string;
  subtitle?: string;
}) {
  return (
    <div className={`min-w-0 overflow-hidden rounded-card border border-line bg-surface shadow-sm ${className}`}>
      <div className="flex min-w-0 items-center gap-3.5 px-card pb-4 pt-card sm:px-6 sm:pt-6">
        <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
        <div className="min-w-0">
          <p className="font-display text-card-title font-semibold">
            <SkeletonText>{title}</SkeletonText>
          </p>
          {subtitle && (
            <p className="mt-0.5 text-sm">
              <SkeletonText>{subtitle}</SkeletonText>
            </p>
          )}
        </div>
      </div>
      <RowsSkeleton rows={rows} />
    </div>
  );
}

/** Rows as RowList draws them: disc, name, one line, status pill. */
export function RowsSkeleton({ rows, disc = "h-10 w-10" }: { rows: number; disc?: string }) {
  return (
    <RowList>
      {Array.from({ length: rows }).map((_, i) => (
        <ListRow
          key={i}
          leading={<Skeleton className={`${disc} shrink-0 rounded-full`} />}
          title={<SkeletonText>Contractor name</SkeletonText>}
          meta={<SkeletonText>One line about this row</SkeletonText>}
          trailing={<Skeleton className="hidden h-8 w-36 rounded-full sm:block" />}
        />
      ))}
    </RowList>
  );
}

/** The underlined tab strip (contractor detail, settings). */
export function TabsSkeleton({ labels }: { labels: string[] }) {
  return (
    <div className="-mx-(--page-padding) flex gap-1 overflow-hidden px-(--page-padding) shadow-[inset_0_-1px_0_var(--color-line)] sm:mx-0 sm:px-0">
      {labels.map((label) => (
        <span key={label} className="flex h-12 shrink-0 items-center px-4 text-sm font-medium">
          <SkeletonText>{label}</SkeletonText>
        </span>
      ))}
    </div>
  );
}

/** The frosted filter bar (contractors, project documents). */
export function FilterBarSkeleton({ labels }: { labels: string[] }) {
  return (
    <div className="glass-bar flex w-fit max-w-full items-center gap-1 overflow-hidden rounded-full p-1">
      {labels.map((label) => (
        <span key={label} className="inline-flex min-h-10 shrink-0 items-center gap-2 px-4 text-sm font-semibold">
          <SkeletonText>{label}</SkeletonText>
          <span className="px-2 py-0.5 font-mono text-2xs">
            <SkeletonText>0</SkeletonText>
          </span>
        </span>
      ))}
    </div>
  );
}
