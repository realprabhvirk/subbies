"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload, FileText, X, UploadCloud } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/app/components/status-badge";
import { Button } from "@/app/components/button";
import { Spinner } from "@/app/components/spinner";
import {
  CONTRACTOR_DOCS_BUCKET,
  MAX_UPLOAD_BYTES,
  UPLOAD_ACCEPT_ATTR,
  isAllowedMimeType,
} from "@/lib/storage-constants";
import { canSubmitDocument, cleanFileName, validateStagedBatch } from "@/lib/document-actions-logic";
import { actionFailureMessage, classifyActionFailure } from "@/lib/network/action-failure";
import { fileFingerprint } from "@/lib/uploads/retry-logic";
import { useLeaveGuard, useOnline } from "@/app/components/use-form-draft";
import type { OnboardingChecklistItem } from "@/lib/onboarding";
import {
  requestDocumentUpload,
  submitStagedDocuments,
  getSubmittedFileUrl,
} from "../actions";

type ItemState =
  | { phase: "idle" }
  | { phase: "submitting"; doneCount: number; total: number }
  /** Every file is in Storage; the one confirm call is running. */
  | { phase: "saving"; total: number }
  | { phase: "error"; message: string };

/** Shown whenever a submit stops part-way: the picked files are still staged. */
const FILES_KEPT = "Your files are still attached";

/**
 * Files the contractor has picked for one document requirement but hasn't
 * submitted yet — plain in-memory File objects, nothing touches the network
 * until "Submit" is clicked. Keyed by document requirement id.
 */
type StagedByItem = Record<string, File[]>;

/**
 * What the contractor just submitted, shown until the refreshed server data
 * arrives. `basedOn` is the `items` array the submit happened against: once
 * router.refresh() delivers new props that reference changes, the entry stops
 * applying on its own, so the row never shows a stale "Not uploaded" in the
 * gap, and never lingers past the real data.
 */
type JustSubmitted = Record<string, { fileNames: string[]; basedOn: OnboardingChecklistItem[] }>;

export function OnboardChecklist({
  token,
  items,
}: {
  token: string;
  items: OnboardingChecklistItem[];
}) {
  const router = useRouter();
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const [staged, setStaged] = useState<StagedByItem>({});
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState<JustSubmitted>({});
  const [, startRefresh] = useTransition();
  const online = useOnline();
  const anyStageable = items.some((item) => canSubmitDocument(item.status));

  /**
   * Files of a batch that already reached Storage, per requirement, keyed by
   * a fingerprint of the picked File. A retry after a dropped connection
   * sends only what's missing, and re-confirms the same paths (which the
   * server recognises as a replay), so nothing is stored or recorded twice.
   */
  const uploadedRef = useRef<Record<string, Map<string, { path: string; fileName: string }>>>({});

  // Closing or reloading the tab mid-upload, or with picked files not yet
  // sent, asks first.
  const busy = Object.values(states).some((s) => s.phase === "submitting" || s.phase === "saving");
  const anyStaged = Object.values(staged).some((files) => files.length > 0);
  useLeaveGuard(busy || anyStaged);

  const setItemState = (id: string, state: ItemState) =>
    setStates((prev) => ({ ...prev, [id]: state }));

  const addFiles = (itemId: string, picked: FileList) => {
    const incoming = Array.from(picked);
    const combined = [...(staged[itemId] ?? []), ...incoming];
    const validity = validateStagedBatch(combined, {
      isAllowedMimeType,
      maxBytes: MAX_UPLOAD_BYTES,
    });
    if (!validity.ok) {
      setItemState(itemId, { phase: "error", message: validity.error! });
      return;
    }

    setItemState(itemId, { phase: "idle" });
    setStaged((prev) => ({ ...prev, [itemId]: combined }));
  };

  const removeStagedFile = (itemId: string, index: number) => {
    const file = staged[itemId]?.[index];
    if (file) uploadedRef.current[itemId]?.delete(fileFingerprint(file));
    setStaged((prev) => ({
      ...prev,
      [itemId]: (prev[itemId] ?? []).filter((_, i) => i !== index),
    }));
  };

  const submit = async (itemId: string) => {
    const files = staged[itemId] ?? [];
    if (files.length === 0) return;

    if (!navigator.onLine) {
      setItemState(itemId, { phase: "error", message: actionFailureMessage("offline", FILES_KEPT) });
      return;
    }

    const done = (uploadedRef.current[itemId] ??= new Map());
    const progress = () => files.filter((f) => done.has(fileFingerprint(f))).length;
    setItemState(itemId, { phase: "submitting", doneCount: progress(), total: files.length });

    try {
      const supabase = createClient();

      for (const file of files) {
        const fp = fileFingerprint(file);
        // Already in Storage from an attempt that was cut short.
        if (done.has(fp)) continue;

        const type = file.type || "";
        const requested = await requestDocumentUpload(
          token,
          itemId,
          { name: file.name, type, size: file.size },
          agreed,
        );
        if (!requested.ok) {
          setItemState(itemId, { phase: "error", message: requested.error });
          return;
        }

        const { error: uploadError } = await supabase.storage
          .from(CONTRACTOR_DOCS_BUCKET)
          .uploadToSignedUrl(requested.path, requested.uploadToken, file, {
            contentType: type,
          });
        if (uploadError) {
          setItemState(itemId, {
            phase: "error",
            message: navigator.onLine
              ? `The upload didn't complete. ${FILES_KEPT}: check your connection and press Submit again.`
              : actionFailureMessage("offline", FILES_KEPT),
          });
          return;
        }

        done.set(fp, { path: requested.path, fileName: cleanFileName(file.name) });
        setItemState(itemId, { phase: "submitting", doneCount: progress(), total: files.length });
      }

      // In the order they were picked, whichever attempt sent them.
      const uploaded = files.map((f) => done.get(fileFingerprint(f))!);
      setItemState(itemId, { phase: "saving", total: files.length });

      const confirmed = await submitStagedDocuments(token, itemId, uploaded, agreed);
      if (!confirmed.ok) {
        // A refused file was deleted server-side; send them all fresh next time.
        done.clear();
        setItemState(itemId, {
          phase: "error",
          message: confirmed.error ?? "Couldn't save the upload.",
        });
        return;
      }

      done.clear();
      setJustSubmitted((prev) => ({
        ...prev,
        [itemId]: { fileNames: uploaded.map((u) => u.fileName), basedOn: items },
      }));
      setStaged((prev) => ({ ...prev, [itemId]: [] }));
      setItemState(itemId, { phase: "idle" });
      startRefresh(() => router.refresh());
    } catch (error) {
      // The call itself never came back (signal dropped, app backgrounded,
      // page outlived a deploy). Nothing is lost: the files stay staged, and
      // whatever already reached Storage isn't sent again.
      unstable_rethrow(error);
      console.error("onboard submit did not complete", error);
      setItemState(itemId, {
        phase: "error",
        message: actionFailureMessage(classifyActionFailure(error, navigator.onLine), FILES_KEPT),
      });
    }
  };

  const viewFile = async (fileId: string) => {
    setOpeningFileId(fileId);
    const result = await getSubmittedFileUrl(token, fileId).catch(() => null);
    setOpeningFileId(null);
    if (result?.ok && result.url) {
      window.open(result.url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <>
      {anyStageable && (
        <label
          htmlFor="agree-terms"
          className="mt-6 flex min-h-14 items-start gap-3.5 rounded-card border border-line-strong bg-surface p-card text-sm text-ink sm:p-6"
        >
          <input
            id="agree-terms"
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-6 w-6 shrink-0 rounded-md border-line-strong text-brand focus:ring-brand"
          />
          <span>
            I agree to the whole{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-brand hover:underline">
              Privacy Policy
            </Link>
            , and to any part of the{" "}
            <Link href="/terms" target="_blank" className="font-medium text-brand hover:underline">
              Terms of Service
            </Link>{" "}
            that applies to me. <span className="text-ink-muted">Tick this to add files.</span>
          </span>
        </label>
      )}

      {!online && anyStageable && (
        <p role="status" className="mt-4 rounded-md border border-attention-line bg-attention-bg/70 px-4 py-3 text-sm text-attention">
          You&rsquo;re offline. You can still pick files; submit them once you&rsquo;re back online.
        </p>
      )}

      <ol className="mt-4 space-y-3">
        {items.map((item, index) => {
          const state = states[item.id] ?? { phase: "idle" };
          const stagedFiles = staged[item.id] ?? [];
          // Until the refreshed props land, show what was just submitted.
          const pending = justSubmitted[item.id];
          const optimistic = pending && pending.basedOn === items ? pending : null;
          const status = optimistic ? "uploaded" : item.status;
          const canStage = canSubmitDocument(status);
          const submitting = state.phase === "submitting" || state.phase === "saving";
          const needsAction = status === "requested" || status === "rejected";

          return (
            <li
              key={item.id}
              className={`rounded-card border bg-surface ${
                status === "rejected"
                  ? "border-expired-line"
                  : needsAction
                    ? "border-line-strong"
                    : "border-line"
              }`}
            >
              <div className="flex items-start gap-3 p-4 sm:p-5">
                <span className="mt-0.5 font-mono text-xs text-ink-subtle">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <p className="font-semibold text-ink">{item.documentName}</p>
                    <StatusBadge kind="document" status={status} size="sm" />
                  </div>

                  {item.isReplacement && (
                    <p className="mt-2 text-sm text-ink-muted">
                      Updated copy requested. What you sent before stays valid until
                      this one is approved.
                    </p>
                  )}

                  {status === "rejected" && item.rejectionReason && (
                    <div className="mt-3 rounded-md border border-expired-line bg-expired-bg/60 px-3 py-2.5 text-sm text-expired">
                      <p className="label-caps">Not accepted</p>
                      <p className="mt-1">{item.rejectionReason}</p>
                    </div>
                  )}

                  {optimistic && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {optimistic.fileNames.map((name, i) => (
                        <span
                          key={`${name}-${i}`}
                          className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-md border border-line-strong bg-surface px-3"
                        >
                          <FileText className="h-4 w-4 shrink-0 text-ink-subtle" strokeWidth={2} aria-hidden />
                          <span className="truncate font-mono text-xs text-ink">{name}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {!optimistic && item.files.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {item.files.map((file, i) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => viewFile(file.id)}
                          className="pressable inline-flex min-h-11 max-w-full items-center gap-2 rounded-md border border-line-strong bg-surface px-3 text-left hover:border-field-line hover:bg-surface-muted"
                        >
                          {openingFileId === file.id ? (
                            <Spinner className="h-4 w-4 shrink-0 text-ink-muted" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0 text-ink-subtle" strokeWidth={2} aria-hidden />
                          )}
                          <span className="truncate font-mono text-xs text-ink">
                            {file.fileName ?? (item.files.length > 1 ? `File ${i + 1}` : "View file")}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {canStage && (
                <div className="space-y-2.5 border-t border-line p-4 sm:p-5">
                  {stagedFiles.length > 0 && (
                    <ul className="space-y-1.5">
                      {stagedFiles.map((file, i) => (
                        <li
                          key={`${file.name}-${i}`}
                          className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-line bg-surface-muted pl-3 pr-1 text-sm"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <FileText
                              className="h-4 w-4 shrink-0 text-ink-subtle"
                              strokeWidth={2}
                              aria-hidden
                            />
                            <span className="truncate">{file.name}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => removeStagedFile(item.id, i)}
                            disabled={submitting}
                            aria-label={`Remove ${file.name}`}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-line-strong hover:text-ink disabled:opacity-60"
                          >
                            <X className="h-4 w-4" strokeWidth={2.25} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <FilePicker
                    disabled={submitting || !agreed}
                    prominent={stagedFiles.length === 0 && needsAction}
                    label={
                      item.files.length > 0 || optimistic || stagedFiles.length > 0
                        ? "Add another file"
                        : "Add a file or take a photo"
                    }
                    onPick={(files) => addFiles(item.id, files)}
                  />

                  {stagedFiles.length > 0 && (
                    <Button
                      type="button"
                      size="lg"
                      fullWidth
                      onClick={() => submit(item.id)}
                      disabled={!agreed}
                      pending={submitting}
                    >
                      {!submitting && (
                        <UploadCloud className="h-5 w-5" strokeWidth={2} aria-hidden />
                      )}
                      {state.phase === "submitting"
                        ? `Uploading ${Math.min(state.doneCount + 1, state.total)} of ${state.total}…`
                        : state.phase === "saving"
                          ? "Saving…"
                          : `Submit ${stagedFiles.length === 1 ? "file" : `${stagedFiles.length} files`}`}
                    </Button>
                  )}

                  {state.phase === "error" && (
                    <p role="alert" className="text-sm font-medium text-expired">
                      {state.message}
                    </p>
                  )}
                </div>
              )}

              {!canStage && state.phase === "error" && (
                <p role="alert" className="border-t border-line px-4 py-3 text-sm font-medium text-expired sm:px-5">
                  {state.message}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

function FilePicker({
  label,
  disabled,
  prominent = false,
  onPick,
}: {
  label: string;
  disabled?: boolean;
  /** The first, empty pick: a big full-width target for a thumb. */
  prominent?: boolean;
  onPick: (files: FileList) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className={`pressable flex w-full items-center justify-center gap-2 rounded-md border border-dashed font-semibold disabled:cursor-not-allowed disabled:opacity-55 ${
          prominent
            ? "min-h-20 border-field-line bg-surface-muted/60 text-base text-ink hover:border-brand hover:bg-brand-tint/50 hover:text-brand"
            : "min-h-12 border-line-strong text-sm text-ink-muted hover:border-field-line hover:text-ink"
        }`}
      >
        <Upload className={prominent ? "h-6 w-6" : "h-5 w-5"} strokeWidth={2} aria-hidden />
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={UPLOAD_ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) onPick(files);
          e.target.value = "";
        }}
      />
    </>
  );
}
