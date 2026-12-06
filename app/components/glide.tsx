"use client";

/*
  Glide: the one sliding-selection behaviour used across Subbies (marketing
  nav, sidebar, tab strips, filter bars, switches). A thumb sits under the
  selected item and glides to the next one with the same easing everywhere
  (--ease-glide / --duration-glide in globals.css).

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

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface GlideRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Glide {
  /** The key the thumb is on: a pending click wins over `active` until `active` changes. */
  selected: string | null;
  rect: GlideRect | null;
  /** False until the first placement, so the thumb doesn't slide in from the corner. */
  ready: boolean;
  ref: (key: string) => (el: HTMLElement | null) => void;
  /** Move the thumb straight away (e.g. on a link click, before the route changes). */
  select: (key: string) => void;
}

export function useGlide(active: string | null): Glide {
  const items = useRef<Record<string, HTMLElement | null>>({});
  const [clicked, setClicked] = useState<{ key: string; from: string | null } | null>(null);
  const selected = clicked && clicked.from === active ? clicked.key : active;
  const [rect, setRect] = useState<GlideRect | null>(null);
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const el = selected ? items.current[selected] : null;
    setRect(el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null);
  }, [selected]);

  useIsoLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    const el = selected ? items.current[selected] : null;
    const ro = typeof ResizeObserver !== "undefined" && el?.parentElement ? new ResizeObserver(measure) : null;
    if (ro && el?.parentElement) ro.observe(el.parentElement);
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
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

  return { selected, rect, ready, ref, select };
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

export function GlideThumb({
  glide,
  variant = "glass",
  className = "",
}: {
  glide: Glide;
  variant?: keyof typeof VARIANT;
  className?: string;
}) {
  const r = glide.rect;
  const underline = variant === "underline";
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute left-0 top-0 ${VARIANT[variant]} ${glide.ready ? "glide" : ""} ${className}`}
      style={{
        width: r?.w ?? 0,
        height: underline ? 3 : (r?.h ?? 0),
        transform: `translate(${r?.x ?? 0}px, ${underline ? (r ? r.y + r.h - 3 : 0) : (r?.y ?? 0)}px)`,
        opacity: r ? 1 : 0,
      }}
    />
  );
}
