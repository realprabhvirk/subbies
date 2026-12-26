"use client";

/*
  Glide: the one sliding-selection behaviour used across Subbies (marketing
  nav, sidebar, tab strips, filter bars, switches). A thumb sits under the
  selected item and glides to the next one: its leading edge sets off first and
  the trailing edge catches up, so it stretches on the way and settles.

  Transform only. The thumb takes its final size at once and is scaled back to
  where it was, so nothing is laid out per frame. A new tap mid-glide carries on
  from wherever the thumb is. Reduced motion: it simply appears there.

  Usage:
    const glide = useGlide(activeKey);
    <div className="relative">            // the thumb's offset parent
      <GlideThumb glide={glide} variant="glass" />
      {items.map((i) => (
        <a ref={glide.ref(i.key)} onClick={() => glide.select(i.key)} ... />
      ))}
    </div>

  The container must be the items' offsetParent (position: relative, with no
  positioned wrapper in between). Inside a horizontally scrolling strip, put
  the thumb inside the scrolling element so it scrolls with the items.
*/

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { glideFrames, GLIDE_MS, type Box } from "@/lib/motion/glide-frames";
import { prefersReducedMotion } from "@/lib/motion/reduced";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface GlideRect {
  /** The item this is the box of. */
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Glide {
  /** The key the thumb is on: a pending click wins over `active` until `active` changes. */
  selected: string | null;
  rect: GlideRect | null;
  ref: (key: string) => (el: HTMLElement | null) => void;
  /** Move the thumb straight away (e.g. on a link click, before the route changes). */
  select: (key: string) => void;
}

export function useGlide(active: string | null): Glide {
  const items = useRef<Record<string, HTMLElement | null>>({});
  const [clicked, setClicked] = useState<{ key: string; from: string | null } | null>(null);
  const selected = clicked && clicked.from === active ? clicked.key : active;
  const [rect, setRect] = useState<GlideRect | null>(null);

  const measure = useCallback(() => {
    const el = selected ? items.current[selected] : null;
    setRect(el && selected ? { key: selected, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null);
  }, [selected]);

  useIsoLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const el = selected ? items.current[selected] : null;
    const ro = typeof ResizeObserver !== "undefined" && el?.parentElement ? new ResizeObserver(measure) : null;
    if (ro && el?.parentElement) ro.observe(el.parentElement);
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, selected]);

  const ref = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      items.current[key] = el;
    },
    [],
  );

  const select = useCallback((key: string) => setClicked({ key, from: active }), [active]);

  return { selected, rect, ref, select };
}

const VARIANT = {
  /** Frosted light pill: marketing nav, filter bars, switches. */
  glass: "glass-thumb rounded-full",
  /** Frosted pill on navy: the sidebar. */
  dark: "glass-thumb-dark rounded-md",
  /** A soft brand wash behind a hovered card (plan picker). */
  tint: "-z-10 bg-brand-tint/70",
  /** A 3px brand bar under the selected tab. */
  underline: "rounded-full bg-brand",
} as const;

/** Height of the bar under a selected tab. */
const UNDERLINE = 3;

export function GlideThumb({
  glide,
  variant = "glass",
  className = "",
}: {
  glide: Glide;
  variant?: keyof typeof VARIANT;
  className?: string;
}) {
  const { rect } = glide;
  const key = rect?.key ?? null;
  const x = rect?.x ?? 0;
  const y = rect ? (variant === "underline" ? rect.y + rect.h - UNDERLINE : rect.y) : 0;
  const w = rect?.w ?? 0;
  const h = variant === "underline" ? UNDERLINE : (rect?.h ?? 0);

  const thumb = useRef<HTMLSpanElement>(null);
  /** Where the thumb was last put, and for which item. */
  const last = useRef<{ key: string | null; box: Box } | null>(null);
  const running = useRef<{ animation: Animation; start: Box } | null>(null);

  useIsoLayoutEffect(() => {
    const el = thumb.current;
    if (!el || !w) {
      last.current = null;
      return;
    }
    const to = { x, y, w, h };
    const from = last.current;
    last.current = { key, box: to };
    if (!from || prefersReducedMotion()) return;
    const run = running.current?.animation.playState === "running" ? running.current : null;

    // Same item, new size (a resize, or the label turning bold): just be there,
    // and if still on the way, head for the new box.
    if (from.key === key) {
      if (run) (run.animation.effect as KeyframeEffect).setKeyframes(glideFrames(run.start, to));
      return;
    }

    // Mid-glide, the running animation says where the thumb really is. Its
    // scale is relative to the size it had before this render.
    let start = from.box;
    if (run) {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      start = { x: m.m41, y: m.m42, w: from.box.w * m.a, h: from.box.h * m.d };
      run.animation.cancel();
    }
    running.current = { animation: el.animate(glideFrames(start, to), { duration: GLIDE_MS, easing: "linear" }), start };
  }, [key, x, y, w, h]);

  return (
    <span
      ref={thumb}
      aria-hidden
      className={`glide pointer-events-none absolute left-0 top-0 ${VARIANT[variant]} ${className}`}
      style={{ width: w, height: h, transform: `translate(${x}px, ${y}px)`, opacity: rect ? 1 : 0 }}
    />
  );
}
