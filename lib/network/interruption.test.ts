import test from "node:test";
import assert from "node:assert/strict";

import { actionFailureMessage, classifyActionFailure } from "./action-failure.ts";
import {
  RESUME_REVALIDATE_AFTER_MS,
  hasSupabaseAuthCookie,
  reloginHref,
  shouldRevalidateOnReturn,
} from "./resume-logic.ts";
import { fileFingerprint, isReplayOfRegisteredBatch } from "../uploads/retry-logic.ts";

test("a thrown server action is classified as offline, stale app or network", () => {
  assert.equal(classifyActionFailure(new TypeError("Failed to fetch"), false), "offline");
  assert.equal(classifyActionFailure(new TypeError("Failed to fetch"), true), "network");
  assert.equal(
    classifyActionFailure(new Error('Failed to find Server Action "abc123". This request might be from an older or newer deployment.'), true),
    "stale_app",
  );
  assert.equal(classifyActionFailure(undefined, true), "network");
});

test("every failure message says the work is still there", () => {
  for (const kind of ["offline", "stale_app", "network", "session_expired"] as const) {
    assert.match(actionFailureMessage(kind), /Nothing you entered has been lost/);
  }
  assert.match(actionFailureMessage("stale_app"), /Refresh the page/);
  assert.match(actionFailureMessage("session_expired"), /log in again/);
  assert.match(actionFailureMessage("offline", "Your files are still attached"), /Your files are still attached/);
});

test("short glances away don't revalidate; a real absence does", () => {
  const now = 1_000_000_000;
  assert.equal(shouldRevalidateOnReturn(null, now), false);
  assert.equal(shouldRevalidateOnReturn(now - 30_000, now), false);
  assert.equal(shouldRevalidateOnReturn(now - RESUME_REVALIDATE_AFTER_MS, now), true);
  assert.equal(shouldRevalidateOnReturn(now - 3 * 86400_000, now), true);
});

test("relogin link carries the exact place to come back to", () => {
  const href = reloginHref("/dashboard/settings", "?tab=billing");
  const url = new URL(href, "https://example.test");
  assert.equal(url.pathname, "/login");
  assert.equal(url.searchParams.get("redirectTo"), "/dashboard/settings?tab=billing");
  assert.equal(url.searchParams.get("reason"), "expired");
});

test("Supabase auth cookies are recognised, chunked or not", () => {
  assert.equal(hasSupabaseAuthCookie(["sb-abcd-auth-token"]), true);
  assert.equal(hasSupabaseAuthCookie(["other", "sb-abcd-auth-token.0", "sb-abcd-auth-token.1"]), true);
  assert.equal(hasSupabaseAuthCookie(["sb-abcd-auth-token-code-verifier"]), false);
  assert.equal(hasSupabaseAuthCookie(["theme", "__vercel"]), false);
  assert.equal(hasSupabaseAuthCookie([]), false);
});

test("file fingerprint distinguishes files and is stable", () => {
  const a = { name: "cert.pdf", size: 100, lastModified: 1 };
  assert.equal(fileFingerprint(a), fileFingerprint({ ...a }));
  assert.notEqual(fileFingerprint(a), fileFingerprint({ ...a, size: 101 }));
  assert.notEqual(fileFingerprint(a), fileFingerprint({ ...a, name: "cert2.pdf" }));
});

test("a confirm retry of an already-registered batch is a replay, anything else isn't", () => {
  const doc = "doc-1";
  const rows = [
    { file_path: "c/k/doc-1/a.pdf", contractor_document_id: doc },
    { file_path: "c/k/doc-1/b.pdf", contractor_document_id: doc },
  ];
  assert.equal(isReplayOfRegisteredBatch(["c/k/doc-1/a.pdf", "c/k/doc-1/b.pdf"], rows, doc), true);
  assert.equal(isReplayOfRegisteredBatch(["c/k/doc-1/b.pdf", "c/k/doc-1/a.pdf"], rows, doc), true);
  // Only part of the batch registered: not a replay (a real conflict).
  assert.equal(isReplayOfRegisteredBatch(["c/k/doc-1/a.pdf", "c/k/doc-1/c.pdf"], rows.slice(0, 1), doc), false);
  // Registered on another document: never a replay.
  assert.equal(
    isReplayOfRegisteredBatch(["c/k/doc-1/a.pdf"], [{ file_path: "c/k/doc-1/a.pdf", contractor_document_id: "doc-2" }], doc),
    false,
  );
  assert.equal(isReplayOfRegisteredBatch([], [], doc), false);
  assert.equal(isReplayOfRegisteredBatch(["x", "x"], [{ file_path: "x", contractor_document_id: doc }, { file_path: "x", contractor_document_id: doc }], doc), false);
});
