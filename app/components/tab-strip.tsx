"use client";

import Link from "next/link";

import { GlideThumb, useGlide } from "./glide";

export interface TabStripItem {
  key: string;
  label: React.ReactNode;
  /** A link tab (route or ?tab=). Omit for a button tab with onSelect. */
  href?: string;
  /** Extra content after the label: a count, a lock. */
  extra?: React.ReactNode;
}

/**
 * The one tab strip: a hairline rule with a 3px brand underline that glides
 * to the selected tab (the same easing as every slider). Link tabs move the
 * underline on click, before the route changes. Scrolls sideways on a narrow
 * phone rather than widening the page.
 */
export function TabStrip({
  items,
  active,
  onSelect,
  ariaLabel,
  className = "",
}: {
  items: TabStripItem[];
  active: string | null;
  /** Button tabs: called with the item's key. */
  onSelect?: (key: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const glide = useGlide(active);
  return (
    <nav
      aria-label={ariaLabel}
      className={`relative -mx-(--page-padding) flex gap-1 overflow-x-auto px-(--page-padding) shadow-[inset_0_-1px_0_var(--color-line)] sm:mx-0 sm:px-0 ${className}`}
    >
      <GlideThumb glide={glide} variant="underline" />
      {items.map((t) => {
        const selected = glide.selected === t.key;
        const cls = `group relative flex h-12 shrink-0 items-center gap-2 whitespace-nowrap px-4 text-sm transition-colors duration-300 ${
          selected ? "font-semibold text-ink" : "font-medium text-ink-muted hover:text-ink"
        }`;
        const inner = (
          <>
            {/* Soft hover wash, inset from the underline. */}
            <span
              aria-hidden
              className="absolute inset-x-1 inset-y-1.5 -z-10 rounded-md bg-surface-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100"
            />
            {t.label}
            {t.extra}
          </>
        );
        return t.href ? (
          <Link
            key={t.key}
            href={t.href}
            ref={glide.ref(t.key)}
            onClick={() => glide.select(t.key)}
            aria-current={t.key === active ? "page" : undefined}
            className={`isolate ${cls}`}
          >
            {inner}
          </Link>
        ) : (
          <button
            key={t.key}
            type="button"
            ref={glide.ref(t.key)}
            onClick={() => {
              glide.select(t.key);
              onSelect?.(t.key);
            }}
            aria-current={t.key === active ? "page" : undefined}
            className={`isolate ${cls}`}
          >
            {inner}
          </button>
        );
      })}
    </nav>
  );
}
