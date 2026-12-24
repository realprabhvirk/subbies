import { Lock } from "lucide-react";

import { Logo } from "@/app/components/logo";
import { Skeleton } from "@/app/components/skeleton";

/**
 * The contractor's upload page, as grey placeholders, while the link is
 * looked up. Contractors open this from an email on a phone, often on a
 * patchy site connection: a skeleton of the real page reads as "loading"
 * where a blank screen reads as "broken link". The logo and the "Secure
 * upload link" line are real from the first frame.
 */
export default function Loading() {
  return (
    <main
      className="mx-auto w-full max-w-xl px-(--page-padding) pb-12 pt-6 sm:pt-10"
      aria-busy="true"
      aria-label="Loading your upload link"
    >
      <div className="flex items-center justify-between gap-3">
        <Logo size="brand" />
        <span className="flex items-center gap-2 text-xs font-medium text-ink-muted">
          <Lock className="h-4 w-4" strokeWidth={2.25} aria-hidden />
          Secure upload link
        </span>
      </div>

      <div className="mt-8 space-y-3 sm:mt-12">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-9 w-4/5" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-2/3" />
      </div>

      <div className="mt-6 space-y-2">
        <Skeleton className="h-4 w-32" />
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-2.5 flex-1 rounded-full" />
          ))}
        </div>
      </div>

      <Skeleton className="mt-6 h-16 rounded-card" />
      <div className="mt-4 space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-36 rounded-card" />
        ))}
      </div>
    </main>
  );
}
