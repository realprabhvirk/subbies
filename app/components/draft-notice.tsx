"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";

import { describeDraftAge } from "@/lib/drafts/draft-logic";

/**
 * "We restored your unsaved draft from 3 days ago. [Discard]" — shown once a
 * form has been refilled from this device after an interruption.
 */
export function DraftNotice({
  restored,
  onDiscard,
  onDismiss,
}: {
  restored: { savedAt: number; baseChanged: boolean } | null;
  onDiscard: () => void;
  onDismiss?: () => void;
}) {
  // Read the clock once the draft is known, on the client only, so server and
  // client HTML agree.
  const [now, setNow] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (restored) setNow(Date.now());
  }, [restored]);
  if (!restored || now === 0) return null;
  const age = describeDraftAge(restored.savedAt, now);
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-md border border-review-line bg-review-bg/60 px-4 pb-1.5 pt-3 text-sm text-review"
    >
      <History className="mt-0.5 h-4.5 w-4.5 shrink-0" strokeWidth={2.25} aria-hidden />
      <div className="min-w-0 flex-1">
        <p>
          <span className="font-semibold">Draft restored.</span> We kept what you
          typed {age === "just now" ? "a moment ago" : age} on this device.
          {restored.baseChanged && (
            <> This was changed somewhere else since, so check it before saving.</>
          )}
        </p>
        <div className="-ml-2.5 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={onDiscard}
            className="inline-flex min-h-11 items-center rounded-md px-2.5 font-semibold underline-offset-2 hover:underline"
          >
            Discard draft
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex min-h-11 items-center rounded-md px-2.5 font-semibold underline-offset-2 hover:underline"
            >
              Keep
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
