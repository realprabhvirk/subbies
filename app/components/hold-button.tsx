"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { prefersReducedMotion } from "@/lib/motion/reduced";
import { buttonClasses } from "./button-styles";
import { Spinner } from "./spinner";

/** Long enough that a glove brushing the screen can't delete anything. */
export const HOLD_MS = 900;
/** Letting go drains the fill faster than it filled: 300ms from full. */
const DRAIN_RATE = -HOLD_MS / 300;
/** How far off the button a finger may drift before it counts as letting go. */
const SLOP = 24;

/**
 * The last step of deleting something for good: press and hold. The button
 * fills over 900ms and acts when it is full. Letting go early cancels, the fill
 * drains, and pressing again mid-drain carries on from there.
 *
 * Works the same with Space or Enter held down. A plain tap (or a screen
 * reader's activate, which can't hold) deletes nothing: it explains the hold
 * and offers a second button that needs no holding, so nobody is locked out.
 *
 * Reduced motion: the fill fades in over the same 900ms instead of sweeping.
 */
export function HoldButton({
  label,
  pendingLabel,
  pending,
  disabled = false,
  onConfirm,
  className = "",
}: {
  /** What it does, e.g. "delete contractor": used as "Hold to delete contractor". */
  label: string;
  pendingLabel: string;
  pending: boolean;
  disabled?: boolean;
  onConfirm: () => void;
  className?: string;
}) {
  const fill = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);
  const holding = useRef(false);
  /** A held press ends in a click too; only a press that didn't count shows the hint. */
  const completed = useRef(false);
  const confirm = useRef(onConfirm);
  const [hint, setHint] = useState(false);
  const [status, setStatus] = useState("");
  const hintId = useId();

  useEffect(() => {
    confirm.current = onConfirm;
  }, [onConfirm]);
  useEffect(() => () => anim.current?.cancel(), []);

  // The action failed (or never started): empty the bar so it can be tried again.
  const wasPending = useRef(pending);
  useEffect(() => {
    if (wasPending.current && !pending) anim.current?.cancel();
    wasPending.current = pending;
  }, [pending]);

  const press = useCallback(() => {
    const el = fill.current;
    if (!el || holding.current || pending || disabled) return;
    holding.current = true;
    completed.current = false;
    setStatus("Keep holding");
    let a = anim.current;
    if (!a || a.playState !== "running") {
      a?.cancel();
      a = el.animate(
        prefersReducedMotion()
          ? [{ opacity: 0, transform: "none" }, { opacity: 1, transform: "none" }]
          : [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
        { duration: HOLD_MS, fill: "both", easing: "linear" },
      );
      a.onfinish = () => {
        if (!holding.current) return;
        holding.current = false;
        completed.current = true;
        setStatus("");
        confirm.current();
      };
      anim.current = a;
    }
    a.updatePlaybackRate(1);
  }, [pending, disabled]);

  const release = useCallback(() => {
    if (!holding.current) return;
    holding.current = false;
    setStatus("Let go early. Nothing was deleted.");
    anim.current?.updatePlaybackRate(DRAIN_RATE);
  }, []);

  return (
    <span className="contents">
      <span className="relative inline-flex">
        <button
          type="button"
          disabled={disabled || pending}
          aria-describedby={hintId}
          className={buttonClasses("danger", "md", `hold-target relative w-full overflow-hidden ${className}`)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            press();
          }}
          onPointerMove={(e) => {
            if (!holding.current) return;
            const r = e.currentTarget.getBoundingClientRect();
            if (
              e.clientX < r.left - SLOP ||
              e.clientX > r.right + SLOP ||
              e.clientY < r.top - SLOP ||
              e.clientY > r.bottom + SLOP
            )
              release();
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onKeyDown={(e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            if (!e.repeat) press();
          }}
          onKeyUp={(e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            if (holding.current) setHint(true);
            release();
          }}
          onBlur={release}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            if (!completed.current) setHint(true);
          }}
        >
          <span
            ref={fill}
            aria-hidden
            className="absolute inset-0 origin-left bg-warm-900/55"
            style={{ transform: "scaleX(0)" }}
          />
          <span className="relative inline-flex items-center gap-2">
            {pending && <Spinner className="h-4 w-4" />}
            {pending ? pendingLabel : `Hold to ${label}`}
          </span>
        </button>
      </span>
      <span id={hintId} className="sr-only">
        Press and hold for one second.
      </span>
      <span className="sr-only" role="status">
        {status}
      </span>
      {hint && !pending && !disabled && (
        <span className="order-last flex w-full basis-full flex-wrap items-center justify-center gap-x-2 text-sm text-ink-muted sm:justify-end">
          Hold until the button fills.
          <button
            type="button"
            className="min-h-11 px-1 font-semibold text-expired underline underline-offset-2"
            onClick={() => confirm.current()}
          >
            Can&apos;t hold? Tap to {label}
          </button>
        </span>
      )}
    </span>
  );
}
