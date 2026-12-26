"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileDown, Lock } from "lucide-react";

import { Button } from "@/app/components/button";
import { DialogFrame } from "@/app/components/dialog";
import { ProgressButton } from "@/app/components/progress-button";
import { UpgradePrompt } from "@/app/components/upgrade-prompt";
import type { PlanError } from "@/lib/billing/plans";
import { reportPercent } from "@/lib/motion/progress-logic";

/**
 * "Download PDF". On plans without reports it shows a lock and opens the
 * upgrade prompt (the server also refuses the route, this is only the UI).
 * Fetches rather than linking, so a refusal (rate limit, access) shows as a
 * message instead of downloading an error as a file. The map image is
 * fetched first, in the browser, and posted with the request (see
 * lib/pdf/client-map.ts).
 */
const STEP_LABEL = { map: "Adding site map…", build: "Building report…", download: "Downloading…" } as const;
/** How long the tick stays before the button is a button again. */
const DONE_MS = 1600;

/** The map image for the report, fetched here so the public token works. */
async function fetchMapImage(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.type.startsWith("image/") ? blob : null;
  } catch {
    return null; // the report still builds, just without the map
  }
}

export function ReportButton({
  projectId,
  locked,
  mapUrl = null,
}: {
  projectId: string;
  locked: PlanError | null;
  /** Static map URL (public token) when the project has a location. */
  mapUrl?: string | null;
}) {
  // Labor illusion, honestly: each label is a real step this function is in
  // the middle of, in order, and the bar only moves when one of them starts.
  // No made-up counter, no percentage written down.
  const [step, setStep] = useState<null | "map" | "build" | "download">(null);
  const [done, setDone] = useState(false);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(doneTimer.current), []);
  const [error, setError] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const titleId = useId();

  if (locked) {
    return (
      <>
        <Button type="button" variant="secondary" onClick={() => setShowPrompt(true)}>
          <Lock className="h-4 w-4" strokeWidth={2.25} aria-hidden />
          Download PDF
        </Button>
        {showPrompt && (
          <DialogFrame titleId={titleId} title="PDF compliance reports" onClose={() => setShowPrompt(false)} size="lg">
            <UpgradePrompt error={locked} variant="dialog" />
          </DialogFrame>
        )}
      </>
    );
  }

  const download = async () => {
    setError(null);
    clearTimeout(doneTimer.current);
    setDone(false);
    try {
      const form = new FormData();
      if (mapUrl) setStep("map");
      const map = mapUrl ? await fetchMapImage(mapUrl) : null;
      if (map) form.append("map", map, "map.png");
      setStep("build");
      const res = await fetch(`/api/projects/${projectId}/report`, { method: "POST", body: form });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error ?? "Couldn't create the report. Try again.");
        return;
      }
      setStep("download");
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "compliance-report.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone(true);
      doneTimer.current = setTimeout(() => setDone(false), DONE_MS);
    } catch {
      setError("Couldn't create the report. Check your connection and try again.");
    } finally {
      setStep(null);
    }
  };

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <ProgressButton
        type="button"
        variant="secondary"
        // One width for every label, so the header doesn't shuffle.
        className="min-w-48"
        onClick={download}
        progress={step && { percent: reportPercent(step, Boolean(mapUrl)), label: STEP_LABEL[step] }}
        done={done ? "Downloaded" : null}
      >
        <FileDown className="h-4 w-4" strokeWidth={2.25} aria-hidden />
        Download PDF
      </ProgressButton>
      {error && <span role="alert" className="max-w-64 text-right text-xs text-expired">{error}</span>}
    </span>
  );
}
