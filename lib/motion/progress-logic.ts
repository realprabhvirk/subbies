/**
 * Turning work done into a bar position. Pure, so the honesty rules are tested:
 * a bar moves only on something that really happened, and stops at 90% until
 * the server has confirmed the whole job.
 */

/** Where a bar waits until the job is confirmed. */
export const UNCONFIRMED_MAX = 90;

/**
 * Percent for a batch of files: bytes that have really left the device, over
 * all the bytes in the batch. `current` is the request in flight.
 */
export function uploadPercent(
  sizes: readonly number[],
  doneCount: number,
  current: { loaded: number; total: number } | null,
): number {
  const all = sizes.reduce((sum, s) => sum + s, 0);
  if (all <= 0) return 0;
  const sent = sizes.slice(0, doneCount).reduce((sum, s) => sum + s, 0);
  const size = sizes[doneCount] ?? 0;
  // The request is slightly bigger than the file (form wrapping), so use its
  // own fraction, applied to the file's size.
  const inFlight = current && current.total > 0 ? Math.min(1, current.loaded / current.total) * size : 0;
  return Math.floor(Math.min(1, (sent + inFlight) / all) * UNCONFIRMED_MAX);
}

export type ReportStep = "map" | "build" | "download";

/**
 * The PDF report has no byte count while the server builds it, so its bar only
 * steps on: each value is a stage that has started, not a guess at time left.
 */
export function reportPercent(step: ReportStep, hasMap: boolean): number {
  if (step === "map") return 10;
  if (step === "build") return hasMap ? 35 : 15;
  return 80;
}
