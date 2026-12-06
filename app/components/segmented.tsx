"use client";

import Link from "next/link";

import { GlideThumb, useGlide } from "./glide";

export interface SegmentedItem {
  key: string;
  label: React.ReactNode;
  /** Link segment (filters in the URL). Omit for a button with onSelect. */
  href?: string;
  /** A count shown in a small pill after the label. */
  count?: number;
}

/**
 * Glass segmented control: a frosted bar with a glass thumb that glides to
 * the selected segment. Used for filters (links) and small toggles
 * (buttons). Scrolls sideways on a narrow phone instead of wrapping, so the
 * thumb always slides along one line.
 */
export function Segmented({
  items,
  active,
  onSelect,
  ariaLabel,
  size = "md",
  disabled = false,
  className = "",
}: {
  items: SegmentedItem[];
  active: string | null;
  onSelect?: (key: string) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
}) {
  const glide = useGlide(active);
  const h = size === "sm" ? "min-h-9 px-3 text-xs" : "min-h-10 px-4 text-sm";
  const Wrapper = items.some((i) => i.href) ? "nav" : "div";
  return (
    <div className={`min-w-0 max-w-full ${className}`}>
      <Wrapper
        aria-label={ariaLabel}
        role={Wrapper === "div" ? "group" : undefined}
        // The pill itself scrolls on a narrow screen, so its glass edge and
        // shadow are never clipped; the thumb scrolls along with the items.
        className="glass-bar relative inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <GlideThumb glide={glide} variant="glass" />
        {items.map((i) => {
          const selected = glide.selected === i.key;
          const cls = `relative z-10 inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full font-semibold transition-colors duration-300 ${h} ${
            selected ? "text-brand" : "text-ink-muted hover:text-ink"
          }`;
          const inner = (
            <>
              {i.label}
              {i.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-2xs transition-colors duration-300 ${
                    selected ? "bg-brand-tint text-brand" : "bg-surface-muted/80 text-ink-muted"
                  }`}
                >
                  {i.count}
                </span>
              )}
            </>
          );
          return i.href ? (
            <Link
              key={i.key}
              href={i.href}
              ref={glide.ref(i.key)}
              onClick={() => glide.select(i.key)}
              aria-current={i.key === active ? "page" : undefined}
              className={cls}
            >
              {inner}
            </Link>
          ) : (
            <button
              key={i.key}
              type="button"
              ref={glide.ref(i.key)}
              onClick={() => {
                glide.select(i.key);
                onSelect?.(i.key);
              }}
              aria-pressed={i.key === active}
              disabled={disabled}
              className={`${cls} disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {inner}
            </button>
          );
        })}
      </Wrapper>
    </div>
  );
}
