"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { resolveOnboardingToken, getCompanyOwnerEmail } from "@/lib/onboarding";
import { getAppUrl } from "@/lib/app-url";
import { recomputeContractorStatus } from "@/lib/contractor-status";
import { afterTokenUpload } from "@/lib/projects/server-events";
import { sendDocumentSubmittedEmail } from "@/lib/email/company";
import {
  MAX_UPLOAD_BYTES,
  isAllowedMimeType,
  buildDocumentPath,
  createSignedUpload,
  createSignedDownload,
  getObjectInfo,
  deleteObject,
  deleteObjects,
  readObjectHead,
  listObjectsUnder,
  downloadObject,
  overwriteObject,
} from "@/lib/storage";
import { stripDocumentMetadata } from "@/lib/document-metadata";
import {
  MAX_PENDING_UPLOADS_PER_DOCUMENT,
  STALE_PENDING_UPLOAD_MS,
  olderThan,
  unregisteredObjects,
} from "@/lib/storage-cleanup-logic";
import {
  canSubmitDocument,
  MAX_FILES_PER_SUBMISSION,
  validateSubmittedFiles,
} from "@/lib/document-actions-logic";
import { isPathOwnedByCompany } from "@/lib/storage-path-ownership";
import { SIGNATURE_HEAD_BYTES, signatureMatchesDeclared } from "@/lib/document-signature";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { companyHasAccess } from "@/lib/billing/require-active";
import { classifySubmissionError } from "@/lib/save-error-logic";
import { isReplayOfRegisteredBatch } from "@/lib/uploads/retry-logic";
import { TERMS_VERSION } from "@/lib/legal/terms";
import { PRIVACY_VERSION } from "@/lib/legal/privacy";
import type { DocumentStatus } from "@/lib/types";

interface DocRow {
  id: string;
  contractor_id: string;
  status: DocumentStatus;
  archived_at: string | null;
  file_url: string | null;
  document_types: { name: string } | null;
}

async function loadOwnedDocument(
  contractorId: string,
  contractorDocumentId: string,
): Promise<DocRow | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("contractor_documents")
    .select("id, contractor_id, status, archived_at, file_url, document_types(name)")
    .eq("id", contractorDocumentId)
    .maybeSingle<DocRow>();

  if (!data || data.contractor_id !== contractorId) return null;
  // An archived document is the company's record, not something the
  // contractor can upload against, however they came by its id.
  if (data.archived_at !== null) return null;
  return data;
}

export type RequestUploadResult =
  | { ok: true; path: string; signedUrl: string; uploadToken: string }
  | { ok: false; error: string };

/** Issues a signed upload URL for one staged file. Called once per file. */
export async function requestDocumentUpload(
  token: string,
  contractorDocumentId: string,
  file: { name: string; type: string; size: number },
  agreedToTerms: boolean,
): Promise<RequestUploadResult> {
  const resolved = await resolveOnboardingToken(token);
  if (!resolved) return { ok: false, error: "This upload link is no longer valid." };
  if (!agreedToTerms) return { ok: false, error: AGREEMENT_REQUIRED_ERROR };
  // A link belonging to a company without a live plan can't be used to store
  // files (or trigger the company emails that follow a submit).
  if (!(await companyHasAccess(resolved.companyId))) return { ok: false, error: LINK_INACTIVE_ERROR };

  // Keyed on the token, not the IP, so several contractors sharing a site's
  // network don't throttle each other, and the limit survives a page reload.
  if (!(await checkRateLimit(RATE_LIMITS.onboardAction, `upload:${token}`))) {
    return { ok: false, error: "Too many uploads just now. Wait a moment and try again." };
  }

  const doc = await loadOwnedDocument(resolved.contractorId, contractorDocumentId);
  if (!doc) return { ok: false, error: "That document isn't part of this request." };
  if (!canSubmitDocument(doc.status)) {
    return { ok: false, error: "This document has already been submitted." };
  }

  if (!isAllowedMimeType(file.type)) {
    return {
      ok: false,
      error: "Upload a PDF, JPG, PNG, or HEIC file.",
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "That file is over the 15 MB limit." };
  }

  if (!(await hasRoomForAnotherUpload(resolved.companyId, resolved.contractorId, doc))) {
    return { ok: false, error: TOO_MANY_PENDING_ERROR };
  }

  const path = buildDocumentPath({
    companyId: resolved.companyId,
    contractorId: resolved.contractorId,
    contractorDocumentId: doc.id,
    mime: file.type,
  });

  const { data, error } = await createSignedUpload(path);
  if (error || !data) {
    console.error("requestDocumentUpload: signed url failed", error);
    return { ok: false, error: "Couldn't start the upload. Try again." };
  }

  return {
    ok: true,
    path: data.path,
    signedUrl: data.signedUrl,
    uploadToken: data.token,
  };
}

export type SubmitStagedResult = { ok: boolean; error?: string };

/** The owner hears about repeat submissions of one document at most this often. */
const OWNER_RENOTIFY_MS = 60 * 60 * 1000;

/**
 * Claims the right to tell the owner about this submission, by stamping
 * last_owner_notified_at (migration 0020). For a document that was already
 * awaiting review, the stamp is only taken if the last one is over an hour
 * old, in one conditional update, so two quick resubmits can't both notify.
 * Fails open (logged): a broken stamp must not hide a real submission.
 */
async function shouldNotifyOwner(doc: DocRow): Promise<boolean> {
  const admin = createAdminClient();
  const now = new Date();
  let query = admin
    .from("contractor_documents")
    .update({ last_owner_notified_at: now.toISOString() })
    .eq("id", doc.id);
  if (doc.status === "uploaded") {
    const cutoff = new Date(now.getTime() - OWNER_RENOTIFY_MS).toISOString();
    query = query.or(`last_owner_notified_at.is.null,last_owner_notified_at.lt.${cutoff}`);
  }
  const { data, error } = await query.select("id");
  if (error) {
    console.error("shouldNotifyOwner: couldn't stamp, notifying anyway", { code: error.code, message: error.message });
    return true;
  }
  return (data?.length ?? 0) > 0;
}

const TOO_MANY_PENDING_ERROR =
  "There are too many unfinished uploads for this document. Wait 10 minutes, then try again.";

/** The paths a document's database rows point at: its files, plus the legacy file_url. */
async function registeredPathsFor(doc: DocRow): Promise<string[] | null> {
  const { data, error } = await createAdminClient()
    .from("contractor_document_files")
    .select("file_path")
    .eq("contractor_document_id", doc.id);
  if (error) {
    console.error("registeredPathsFor: lookup failed", { code: error.code });
    return null;
  }
  return [...(data ?? []).map((r) => r.file_path as string), ...(doc.file_url ? [doc.file_url] : [])];
}

/**
 * M1: a signed upload URL used to be issued for every request, so one link
 * could fill the bucket with files that were never submitted. Now at most
 * MAX_PENDING_UPLOADS_PER_DOCUMENT unsubmitted files may sit under a
 * document. Leftovers from a failed attempt (older than a few minutes) are
 * cleared first, so a genuine retry isn't blocked.
 *
 * Fails open (logged) when Storage or the database can't be read: a broken
 * listing must not stop a contractor sending their documents.
 */
async function hasRoomForAnotherUpload(
  companyId: string,
  contractorId: string,
  doc: DocRow,
): Promise<boolean> {
  const prefix = `${companyId}/${contractorId}/${doc.id}`;
  const [objects, registered] = await Promise.all([listObjectsUnder(prefix), registeredPathsFor(doc)]);
  if (!objects || !registered) {
    console.error("hasRoomForAnotherUpload: couldn't count pending uploads, allowing", { documentId: doc.id });
    return true;
  }

  let pending = unregisteredObjects(objects, registered);
  if (pending.length < MAX_PENDING_UPLOADS_PER_DOCUMENT) return true;

  const stale = olderThan(pending, Date.now(), STALE_PENDING_UPLOAD_MS);
  if (stale.length > 0) {
    const removed = await deleteObjects(
      stale.map((o) => o.path),
      { documentId: doc.id, reason: "stale pending uploads" },
    );
    const failed = new Set(removed.failedPaths);
    const gone = new Set(stale.map((o) => o.path).filter((p) => !failed.has(p)));
    pending = pending.filter((o) => !gone.has(o.path));
  }
  return pending.length < MAX_PENDING_UPLOADS_PER_DOCUMENT;
}

const LINK_INACTIVE_ERROR =
  "This upload link isn't active right now. Please contact the company that sent it.";

const AGREEMENT_REQUIRED_ERROR =
  "Tick the box to agree to the Privacy Policy and Terms before uploading.";

/**
 * Confirms a whole batch of already-uploaded files (their bytes are already
 * sitting in Storage via requestDocumentUpload + a direct browser upload —
 * this is the one call that actually registers them against the document
 * requirement, once the contractor hits the real "Submit" button) and marks
 * the requirement submitted.
 *
 * Replaces whatever files (if any) this requirement already had, the same
 * way a single-file replace always has — a resubmission is "here is the
 * complete, current set of files for this", not an addition to a growing
 * pile every time something gets fixed and resent.
 */
export async function submitStagedDocuments(
  token: string,
  contractorDocumentId: string,
  files: { path: string; fileName: string }[],
  agreedToTerms: boolean,
): Promise<SubmitStagedResult> {
  const resolved = await resolveOnboardingToken(token);
  if (!resolved) return { ok: false, error: "This upload link is no longer valid." };
  if (!agreedToTerms) return { ok: false, error: AGREEMENT_REQUIRED_ERROR };
  // A link belonging to a company without a live plan can't be used to store
  // files (or trigger the company emails that follow a submit).
  if (!(await companyHasAccess(resolved.companyId))) return { ok: false, error: LINK_INACTIVE_ERROR };

  if (!(await checkRateLimit(RATE_LIMITS.onboardAction, `submit:${token}`))) {
    return { ok: false, error: "Too many submissions just now. Wait a moment and try again." };
  }

  if (files.length === 0) {
    return { ok: false, error: "Add at least one file before submitting." };
  }
  if (files.length > MAX_FILES_PER_SUBMISSION) {
    return { ok: false, error: `Submit up to ${MAX_FILES_PER_SUBMISSION} files at a time.` };
  }
  // L4: names are stored and shown to the company, so they're held to a
  // length and character rule; and no path may appear twice.
  const filesCheck = validateSubmittedFiles(files);
  if (!filesCheck.ok) return { ok: false, error: filesCheck.error };

  const doc = await loadOwnedDocument(resolved.contractorId, contractorDocumentId);
  if (!doc) return { ok: false, error: "That document isn't part of this request." };
  if (!canSubmitDocument(doc.status)) {
    return { ok: false, error: "This document has already been submitted." };
  }

  const expectedPrefix = `${resolved.companyId}/${resolved.contractorId}/${doc.id}/`;

  // L4: a path that's already registered (on this document or any other)
  // can't be submitted again. Re-registering one would let the replace step
  // below delete the very file being submitted, or point two documents at
  // one object.
  //
  // Checked before the per-file work below, because of one real-life case:
  // the previous confirm *succeeded* but its answer never reached the phone
  // (app backgrounded, signal dropped), so the contractor presses Submit
  // again with the exact same paths. That's a replay of something already
  // done: answer "done" and create nothing (lib/uploads/retry-logic.ts).
  const { data: alreadyRegistered, error: registeredError } = await createAdminClient()
    .from("contractor_document_files")
    .select("file_path, contractor_document_id")
    .in("file_path", files.map((f) => f.path));
  if (registeredError) {
    const classified = classifySubmissionError(registeredError);
    console.error("submitStagedDocuments: registered path check failed", {
      code: registeredError.code,
      category: classified.category,
    });
    return { ok: false, error: classified.message };
  }
  if ((alreadyRegistered ?? []).length > 0) {
    if (
      doc.status === "uploaded" &&
      isReplayOfRegisteredBatch(
        files.map((f) => f.path),
        (alreadyRegistered ?? []) as { file_path: string; contractor_document_id: string }[],
        doc.id,
      )
    ) {
      revalidatePath(`/onboard/${token}`);
      return { ok: true };
    }
    return { ok: false, error: "One of those files was already submitted. Upload it again and resubmit." };
  }

  // Verify every file against its real stored object before touching the
  // database — the same defense the single-file flow always applied,
  // repeated per file. Any one bad file fails the whole batch: a partial
  // submission (2 of 3 files registered) would be a confusing thing for the
  // contractor to land back on and re-attempt.
  for (const f of files) {
    // These paths come from the browser. startsWith alone would let
    // "<prefix>../../<other company>/x" through, so the shared ownership check
    // (which rejects traversal and encoding tricks) runs as well.
    if (
      typeof f.path !== "string" ||
      !f.path.startsWith(expectedPrefix) ||
      !isPathOwnedByCompany(f.path, resolved.companyId)
    ) {
      return { ok: false, error: "Upload path mismatch. Try again." };
    }
    const info = await getObjectInfo(f.path);
    if (!info) {
      return { ok: false, error: "We couldn't find one of the uploaded files. Try again." };
    }
    if (
      (info.mimetype && !isAllowedMimeType(info.mimetype)) ||
      (info.size != null && info.size > MAX_UPLOAD_BYTES)
    ) {
      await deleteObject(f.path);
      return { ok: false, error: "One of those files isn't an accepted type or size." };
    }
    // The mimetype above is whatever Content-Type the browser sent, so check
    // the bytes too: a file that isn't really a PDF/JPG/PNG/HEIC (or isn't
    // the kind it was labelled) is deleted and the batch refused. Can't read
    // it: refused too, without deleting, so a retry can succeed.
    const head = await readObjectHead(f.path, SIGNATURE_HEAD_BYTES);
    if (!head) {
      return { ok: false, error: "We couldn't check one of the uploaded files. Try again." };
    }
    if (!signatureMatchesDeclared(head, info.mimetype)) {
      await deleteObject(f.path);
      return { ok: false, error: "One of those files isn't a real PDF, JPG, PNG or HEIC file." };
    }

    // Photos of certificates routinely carry the GPS position of where they
    // were taken (often the contractor's home) plus camera and owner
    // details. Strip that before the file is registered and the company can
    // open it. PDFs are left as they are. Only after the byte checks above,
    // so this only ever handles a genuine JPG, PNG or HEIC.
    if (info.mimetype && info.mimetype.startsWith("image/")) {
      const original = await downloadObject(f.path);
      if (!original) {
        return { ok: false, error: "We couldn't check one of the uploaded files. Try again." };
      }
      const stripped = await stripDocumentMetadata(original, info.mimetype);
      if (!stripped.ok) {
        await deleteObject(f.path);
        return {
          ok: false,
          error: "One of those photos couldn't be processed. Please upload it as a JPG, PNG or PDF instead.",
        };
      }
      if (stripped.changed && !(await overwriteObject(f.path, stripped.bytes, info.mimetype))) {
        return { ok: false, error: "We couldn't process one of the uploaded files. Try again." };
      }
    }
  }

  const admin = createAdminClient();

  // Replace whatever was there before.
  //
  // This select is the FIRST thing in this action to touch
  // contractor_document_files, so whatever is wrong with that table surfaces
  // here first. It used to discard its error and carry on with
  // `existingFiles` as null, which meant a broken table (missing, not in the
  // schema cache, unreachable) looked identical to "this document has no
  // files yet" — and the failure only became visible two statements later at
  // the insert, pointing the log at the wrong operation. Same class of bug as
  // the embedded-query failure that made the onboarding link read as invalid.
  const { data: existingFiles, error: existingError } = await admin
    .from("contractor_document_files")
    .select("id, file_path")
    .eq("contractor_document_id", doc.id);

  if (existingError) {
    const classified = classifySubmissionError(existingError);
    console.error("submitStagedDocuments: existing file lookup failed", {
      code: existingError.code,
      message: existingError.message,
      category: classified.category,
    });
    return { ok: false, error: classified.message };
  }

  // These paths come from the database, which the owning company can write.
  // Deleting with the service role would remove whatever they point at, so a
  // path outside this company's folder is never deleted (its row is still
  // cleared below, which just drops the reference).
  const newBatch = new Set(files.map((f) => f.path));
  for (const old of existingFiles ?? []) {
    // Never delete a file that's part of what is being submitted now.
    if (newBatch.has(old.file_path)) continue;
    if (!isPathOwnedByCompany(old.file_path, resolved.companyId)) {
      console.error("submitStagedDocuments: refused to delete a file_path outside the company's folder", {
        documentId: doc.id,
        companyId: resolved.companyId,
      });
      continue;
    }
    await deleteObject(old.file_path);
  }
  if (existingFiles && existingFiles.length > 0) {
    // Bail if the old rows can't be cleared: inserting the new batch on top
    // of rows that were supposed to be gone leaves the requirement showing
    // both the replaced files and the replacements.
    const { error: deleteError } = await admin
      .from("contractor_document_files")
      .delete()
      .eq("contractor_document_id", doc.id);

    if (deleteError) {
      const classified = classifySubmissionError(deleteError);
      console.error("submitStagedDocuments: clearing previous files failed", {
        code: deleteError.code,
        message: deleteError.message,
        category: classified.category,
      });
      return { ok: false, error: classified.message };
    }
  }

  const { error: insertError } = await admin.from("contractor_document_files").insert(
    files.map((f) => ({
      contractor_document_id: doc.id,
      file_path: f.path,
      file_name: f.fileName,
    })),
  );
  if (insertError) {
    const classified = classifySubmissionError(insertError);
    console.error(
      "submitStagedDocuments: file insert failed",
      { code: insertError.code, message: insertError.message, category: classified.category },
    );
    return { ok: false, error: classified.message };
  }

  const { error: updateError } = await admin
    .from("contractor_documents")
    // file_url kept as a legacy mirror of the first file — nothing new reads
    // it, but nothing has to change to keep it accurate either.
    .update({
      status: "uploaded",
      file_url: files[0].path,
      rejection_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", doc.id);

  if (updateError) {
    const classified = classifySubmissionError(updateError);
    console.error(
      "submitStagedDocuments: status update failed",
      { code: updateError.code, message: updateError.message, category: classified.category },
    );
    return { ok: false, error: classified.message };
  }

  // Record what the contractor agreed to (migration 0019). Deliberately a
  // separate statement from the status update above: if this code is deployed
  // before the migration has been run, the columns don't exist yet, and
  // folding them into that update would fail every upload. The submission has
  // already succeeded and the contractor did tick the box, so a failure here
  // is logged loudly and never shown to them.
  const { error: consentError } = await admin
    .from("contractor_documents")
    .update({
      agreed_at: new Date().toISOString(),
      agreed_terms_version: TERMS_VERSION,
      agreed_privacy_version: PRIVACY_VERSION,
    })
    .eq("id", doc.id);
  if (consentError) {
    console.error(
      "submitStagedDocuments: couldn't record the contractor's agreement — has migration 0019 been run?",
      { code: consentError.code, message: consentError.message, documentId: doc.id },
    );
  }

  // Clear leftovers from earlier failed attempts at this document. The new
  // batch and anything a row points at are never touched.
  const leftovers = await listObjectsUnder(expectedPrefix.slice(0, -1));
  if (leftovers) {
    const keep = [...files.map((f) => f.path), ...(doc.file_url ? [doc.file_url] : [])];
    const stray = unregisteredObjects(leftovers, keep).map((o) => o.path);
    if (stray.length > 0) {
      await deleteObjects(stray, { documentId: doc.id, reason: "leftover uploads after submit" });
    }
  }

  await recomputeContractorStatus(admin, resolved.contractorId);

  const documentName = doc.document_types?.name ?? "A document";

  // Project audit trail (every project they're on) and per-project status.
  await afterTokenUpload({
    companyId: resolved.companyId,
    contractorId: resolved.contractorId,
    businessName: resolved.businessName,
    documentName,
    documentId: doc.id,
  });

  // M3: a contractor re-submitting a document that's still awaiting review
  // used to email the owner (and add a notification) every time. Now the
  // owner hears about a resubmission at most once an hour per document. A
  // first upload, or one after a rejection, always notifies.
  if (await shouldNotifyOwner(doc)) {
    await admin.from("notifications").insert({
      company_id: resolved.companyId,
      contractor_id: resolved.contractorId,
      type: "document_uploaded",
      message: `${resolved.businessName} uploaded ${documentName}`,
    });

    // Best-effort email to the company.
    const ownerEmail = await getCompanyOwnerEmail(resolved.companyId);
    if (ownerEmail) {
      const appUrl = await getAppUrl();
      await sendDocumentSubmittedEmail({
        to: ownerEmail,
        contractorName: resolved.businessName,
        documentNames: [documentName],
        reviewUrl: `${appUrl}/dashboard/contractors/${resolved.contractorId}`,
      });
    }
  }

  revalidatePath(`/onboard/${token}`);
  return { ok: true };
}

/** A short-lived link the contractor can use to view a file they submitted. */
export async function getSubmittedFileUrl(
  token: string,
  fileId: string,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const resolved = await resolveOnboardingToken(token);
  if (!resolved) return { ok: false, error: "This link is no longer valid." };

  const admin = createAdminClient();
  const { data: file } = await admin
    .from("contractor_document_files")
    .select("file_path, contractor_documents(contractor_id, archived_at)")
    .eq("id", fileId)
    .maybeSingle<{
      file_path: string;
      contractor_documents: {
        contractor_id: string;
        archived_at: string | null;
      } | null;
    }>();

  // A file id the contractor saw while its document was live must stop
  // working the moment the company archives that document: archived files are
  // the company's private record, and this is the only door a contractor has
  // to a file.
  if (
    !file ||
    file.contractor_documents?.contractor_id !== resolved.contractorId ||
    file.contractor_documents?.archived_at
  ) {
    return { ok: false, error: "No file to view." };
  }

  // The row belonging to this contractor doesn't make the path safe: the
  // company that owns the contractor can write any file_path it likes on its
  // own rows, and the signing below uses the service role. Only a path inside
  // that company's own folder is signed.
  if (!isPathOwnedByCompany(file.file_path, resolved.companyId)) {
    console.error("getSubmittedFileUrl: refused a file_path outside the company's folder", {
      fileId,
      companyId: resolved.companyId,
    });
    return { ok: false, error: "No file to view." };
  }

  const { data, error } = await createSignedDownload(file.file_path, 120);
  if (error || !data) return { ok: false, error: "Couldn't open the file." };
  return { ok: true, url: data.signedUrl };
}
