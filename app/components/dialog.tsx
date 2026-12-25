"use client";

import { createPortal } from "react-dom";
import { X } from "lucide-react";

import { IconButton } from "@/app/components/icon-button";
import { useKeyboardInset } from "@/app/components/use-keyboard-inset";

/**
 * The one dialog frame: scrim, panel, title row with a close button. A
 * bottom sheet on a phone (thumb-reachable, full width), a centred panel from
 * the sm breakpoint up.
 *
 * Purely the visual shell. Each dialog keeps its own behaviour — Escape
 * handling, what closing is allowed to do mid-save, focus — because those
 * genuinely differ between a form and a destructive confirmation.
 */
export function DialogFrame({
  titleId,
  title,
  description,
  describedById,
  role = "dialog",
  onClose,
  closeDisabled = false,
  size = "md",
  children,
}: {
  titleId: string;
  title: React.ReactNode;
  /** Optional one-line sub under the title. */
  description?: React.ReactNode;
  /** id of the element describing the dialog (for aria-describedby). */
  describedById?: string;
  role?: "dialog" | "alertdialog";
  /** Backdrop click and the close button. */
  onClose: () => void;
  /** Locks the backdrop and close button (e.g. while an action runs). */
  closeDisabled?: boolean;
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
}) {
  // A phone keyboard opening under a bottom sheet would hide its buttons;
  // lift the sheet by however much the keyboard covers.
  const keyboard = useKeyboardInset();

  // Rendered into <body>, so no ancestor's transform, filter or stacking
  // context can trap it in part of the page: the scrim always covers the
  // whole screen and the panel always sits above the top bar. Dialogs only
  // ever open after a click, so there's nothing to render on the server.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
      style={keyboard > 0 ? { paddingBottom: keyboard } : undefined}
    >
      <div
        className="dialog-backdrop absolute inset-0 bg-warm-900/35 backdrop-blur-[6px]"
        onClick={closeDisabled ? undefined : onClose}
      />
      <div
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedById}
        className={`dialog-panel relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-xl border border-white/80 bg-surface shadow-[inset_0_1px_0_white,0_30px_80px_-20px_rgb(22_40_63/0.45),0_8px_24px_-8px_rgb(22_40_63/0.2)] sm:rounded-xl ${
          size === "xl" ? "sm:max-w-3xl" : size === "lg" ? "sm:max-w-xl" : "sm:max-w-md"
        }`}
      >
        {/* Grab handle: a visual cue that this is a sheet on a phone. */}
        <span
          aria-hidden
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden"
        />
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-1 pt-4 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-semibold">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-sm text-ink-muted">{description}</p>
            )}
          </div>
          <IconButton
            onClick={onClose}
            disabled={closeDisabled}
            aria-label="Close"
            className="-mr-2 -mt-1.5"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </IconButton>
        </div>
        {/* The home indicator on notched phones never sits over the last button. */}
        <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-6">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
