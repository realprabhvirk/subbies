"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  decodeDraft,
  draftDiffers,
  draftKey,
  draftKeysIn,
  encodeDraft,
  type DraftValues,
} from "@/lib/drafts/draft-logic";

/**
 * Autosaves a form's values to this device and offers them back after the tab
 * is killed, refreshed, swiped back, or left for days. See
 * lib/drafts/draft-logic.ts for what is (and is never) stored.
 *
 * Controlled forms only: pass the live values in, and `onRestore` to put a
 * restored draft back into state. Call `clear()` once the save succeeds.
 */
export function useFormDraft<T extends DraftValues>({
  form,
  scope,
  values,
  initial,
  onRestore,
  enabled = true,
}: {
  /** Which form, e.g. "new-contractor". */
  form: string;
  /** Whose draft (company id). Keeps accounts apart on a shared device. */
  scope?: string | null;
  values: T;
  /** What the form starts from; a draft equal to this is no draft. */
  initial: T;
  onRestore: (values: T) => void;
  enabled?: boolean;
}) {
  const key = draftKey(form, scope);
  const [restored, setRestored] = useState<{ savedAt: number; baseChanged: boolean } | null>(null);
  const loaded = useRef(false);
  const latest = useRef({ values, initial });
  const onRestoreRef = useRef(onRestore);
  // The exact values object that was just saved for real: not re-drafted
  // until the person edits again.
  const clearedValues = useRef<T | null>(null);
  useLayoutEffect(() => {
    latest.current = { values, initial };
    onRestoreRef.current = onRestore;
  });

  const dirty = draftDiffers(values, initial);

  // Restore once, after hydration (storage doesn't exist on the server).
  useEffect(() => {
    if (!enabled || loaded.current) return;
    loaded.current = true;
    try {
      const raw = window.localStorage.getItem(key);
      const draft = decodeDraft(raw, Date.now());
      if (!draft) {
        if (raw) window.localStorage.removeItem(key);
        return;
      }
      const start = latest.current.initial;
      const merged = { ...start, ...draft.values } as T;
      if (!draftDiffers(merged, start)) {
        window.localStorage.removeItem(key);
        return;
      }
      onRestoreRef.current(merged);
      setRestored({
        savedAt: draft.savedAt,
        baseChanged: Boolean(draft.base && draftDiffers(draft.base, start)),
      });
    } catch {
      /* storage blocked (private mode, quota): drafts are a nicety */
    }
  }, [enabled, key]);

  const write = useCallback(() => {
    if (!enabled || !loaded.current) return;
    const { values: v, initial: i } = latest.current;
    if (clearedValues.current !== null && v === clearedValues.current) return;
    try {
      if (draftDiffers(v, i)) window.localStorage.setItem(key, encodeDraft(v, Date.now(), i));
      else window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }, [enabled, key]);

  // Debounced save while typing.
  useEffect(() => {
    if (!enabled || !loaded.current) return;
    const t = window.setTimeout(write, 400);
    return () => window.clearTimeout(t);
  }, [values, enabled, write]);

  // Flush right away when the tab is hidden or unloaded: that is exactly when
  // a phone kills it.
  useEffect(() => {
    if (!enabled) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") write();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", write);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", write);
    };
  }, [enabled, write]);

  const clear = useCallback(() => {
    // Stop a pending debounce or a tab-hide flush writing it straight back.
    clearedValues.current = latest.current.values as T;
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    setRestored(null);
  }, [key]);

  const discard = useCallback(() => {
    const start = latest.current.initial;
    clear();
    onRestoreRef.current(start);
  }, [clear]);

  const dismiss = useCallback(() => setRestored(null), []);

  /** After a save that turned out to fail: keep drafting, and write it back now. */
  const resume = useCallback(() => {
    clearedValues.current = null;
    write();
  }, [write]);

  return { restored, dirty, clear, discard, dismiss, resume };
}

/** Removes every form draft on this device (used on sign-out). */
export function clearAllDrafts() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) keys.push(k);
    }
    for (const k of draftKeysIn(keys)) window.localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

/**
 * Asks the browser to confirm before the tab is closed, reloaded or navigated
 * away while `active` (a dirty form, an upload in flight, a checkout being
 * started). Browsers show their own wording; the text can't be customised.
 */
export function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Older Chrome/Edge need returnValue set.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);
}

/** Tracks navigator.onLine, for honest "you're offline" messages. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
