"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { Lock } from "lucide-react";

import { TabStrip } from "@/app/components/tab-strip";

export interface ProjectTab {
  /** URL segment under the project; null is the overview. */
  segment: string | null;
  label: string;
  /** Shown with a lock: the tab opens the plan's locked state. */
  locked?: boolean;
}

/**
 * The workspace tab strip. Each tab is a nested route sharing the project
 * layout, so switching tabs keeps the header and shows that tab's own
 * skeleton while it loads.
 */
export function ProjectTabs({ projectId, tabs }: { projectId: string; tabs: ProjectTab[] }) {
  const segment = useSelectedLayoutSegment();
  return (
    <TabStrip
      ariaLabel="Project sections"
      active={segment ?? "overview"}
      items={tabs.map((t) => ({
        key: t.segment ?? "overview",
        href: `/dashboard/projects/${projectId}${t.segment ? `/${t.segment}` : ""}`,
        label: t.label,
        extra: t.locked ? (
          <>
            <Lock className="h-3.5 w-3.5 text-ink-subtle" strokeWidth={2.25} aria-hidden />
            <span className="sr-only">(not in your plan)</span>
          </>
        ) : undefined,
      }))}
    />
  );
}
