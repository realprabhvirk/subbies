/**
 * Upload retries that don't duplicate anything (scenario 6: "switch apps
 * mid-upload").
 *
 * A contractor's batch goes up file by file, then one confirm call registers
 * the lot. Two things go wrong in real life:
 *
 * 1. The connection drops halfway. Re-sending every file would put a second
 *    copy of the ones that already made it into Storage. So the browser
 *    remembers which files finished (by a fingerprint of the File) and a retry
 *    only sends the rest.
 * 2. The confirm call *succeeded* but its answer never arrived (tab
 *    backgrounded, radio dropped). The retry then sends the very same paths
 *    again. That must be treated as "already done", not as an error and never
 *    as a second set of records.
 *
 * Pure, so it runs under plain `node --test`.
 */

/** Stable within one page session for the same picked File. */
export function fileFingerprint(file: { name: string; size: number; lastModified: number }): string {
  return `${file.name}\u0000${file.size}\u0000${file.lastModified}`;
}

/**
 * True when every submitted path is already registered against *this*
 * document and nothing else is: the earlier confirm went through, so this is
 * a replay of it.
 */
export function isReplayOfRegisteredBatch(
  submittedPaths: string[],
  registered: { file_path: string; contractor_document_id: string }[],
  documentId: string,
): boolean {
  if (submittedPaths.length === 0 || registered.length !== submittedPaths.length) return false;
  const submitted = new Set(submittedPaths);
  if (submitted.size !== submittedPaths.length) return false;
  return registered.every((r) => r.contractor_document_id === documentId && submitted.has(r.file_path));
}
