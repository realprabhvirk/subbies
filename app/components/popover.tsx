"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Matches the closing transition of .pop-panel in app-motion.css. */
const CLOSE_MS = 120;
/** Least space kept between the panel and the left edge of the screen. */
const EDGE = 12;

/**
 * The one dropdown panel: opens from the button beside it, right edges lined
 * up, moved across just enough to stay on a narrow phone. It grows from the centre of that button and closes a little faster than
 * it opened. While it closes it can't be tapped, so it never eats the next tap.
 *
 * Render it next to the trigger inside a `relative` wrapper. Closes on a press
 * outside the wrapper and on Escape, which puts focus back on the trigger.
 */
export function Popover({
  open,
  onClose,
  triggerSize,
  gap,
  className = "",
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Width and height of the (square) trigger, and the space below it, in px. */
  triggerSize: number;
  gap: number;
  className?: string;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(open);
  const [shift, setShift] = useState(0);
  if (open && !mounted) setMounted(true);

  // Before the first paint, so it never opens on one side and jumps.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el?.parentElement) return;
    setShift(Math.max(0, EDGE - (el.parentElement.getBoundingClientRect().right - el.offsetWidth)));
  }, [open, mounted]);

  useEffect(() => {
    if (open || !mounted) return;
    const t = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const wrapper = panel.current?.parentElement;
    const onDown = (e: MouseEvent) => {
      if (!wrapper?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onClose();
      wrapper?.querySelector("button")?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;
  const half = triggerSize / 2;
  return (
    <div
      ref={panel}
      data-closing={open ? undefined : ""}
      inert={!open}
      className={`glass-pop pop-panel absolute overflow-hidden rounded-card ${open ? "" : "pointer-events-none"} ${className}`}
      style={{
        top: `calc(100% + ${gap}px)`,
        right: -shift,
        ["--pop-origin" as string]: `calc(100% - ${half + shift}px) ${-(gap + half)}px`,
      }}
    >
      {children}
    </div>
  );
}
