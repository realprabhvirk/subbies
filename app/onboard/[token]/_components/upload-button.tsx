"use client";

import { useEffect, useState } from "react";
import { UploadCloud } from "lucide-react";

import { ProgressButton } from "@/app/components/progress-button";
import { uploadPercent } from "@/lib/motion/progress-logic";
import { onUploadProgress } from "@/lib/supabase/upload-progress";

/** How long the tick stays before the button goes. */
const DONE_MS = 1600;

/**
 * "Submit 2 files", which fills with the bytes really sent, holds at 90% until
 * the server has recorded the files, then ticks. The upload itself lives in
 * the checklist; this only watches it.
 */
export function UploadButton({
  documentId,
  files,
  doneCount,
  submitted,
  disabled,
  onClick,
}: {
  documentId: string;
  files: File[];
  /** Files fully sent so far, or null when nothing is running. */
  doneCount: number | null;
  /** Changes identity each time a batch is confirmed. */
  submitted: object | null;
  disabled: boolean;
  onClick: () => void;
}) {
  const uploading = doneCount !== null;
  const [sent, setSent] = useState<{ index: number; loaded: number; total: number } | null>(null);
  // The batch whose tick has had its time. Until then the tick shows.
  const [acknowledged, setAcknowledged] = useState(submitted);

  useEffect(() => {
    if (doneCount === null) return;
    // Storage paths are company/contractor/document/file.
    return onUploadProgress((path, loaded, total) => {
      if (path.includes(`/${documentId}/`)) setSent({ index: doneCount, loaded, total });
    });
  }, [doneCount, documentId]);

  useEffect(() => {
    if (submitted === acknowledged) return;
    const t = setTimeout(() => setAcknowledged(submitted), DONE_MS);
    return () => clearTimeout(t);
  }, [submitted, acknowledged]);

  const justDone = submitted !== null && submitted !== acknowledged && !uploading && files.length === 0;
  if (files.length === 0 && !justDone) return null;

  const allSent = uploading && doneCount >= files.length;
  return (
    <ProgressButton
      type="button"
      size="lg"
      fullWidth
      onClick={onClick}
      disabled={disabled || justDone}
      progress={
        uploading
          ? {
              percent: uploadPercent(
                files.map((f) => f.size),
                doneCount,
                sent?.index === doneCount ? sent : null,
              ),
              label: allSent ? "Saving…" : `Uploading ${doneCount + 1} of ${files.length}…`,
            }
          : null
      }
      showPercent
      done={justDone ? "Submitted" : null}
    >
      <UploadCloud className="h-5 w-5" strokeWidth={2} aria-hidden />
      Submit {files.length === 1 ? "file" : `${files.length} files`}
    </ProgressButton>
  );
}
