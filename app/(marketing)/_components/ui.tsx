import { ArrowRight, Plus } from "lucide-react";

import { ButtonLink } from "@/app/components/button";
import { TRIAL_DAYS } from "@/lib/billing/plans";

/** Small caps label above a section heading. */
export function Eyebrow({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <p className={`label-caps text-spark ${className}`}>{children}</p>;
}

/**
 * Decorative blurred glow. Purely visual (aria-hidden), positioned by the
 * caller with className (e.g. "-right-24 -top-24"). The parent needs
 * `relative isolate overflow-hidden`.
 */
export function Glow({ className = "", tone = "spark" }: { className?: string; tone?: "spark" | "soft" }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute -z-10 rounded-full blur-3xl ${
        tone === "spark" ? "bg-[#cde9f7] opacity-70" : "bg-spark-soft opacity-80"
      } ${className}`}
    />
  );
}

/**
 * The one marketing content width: 1440px max, fluid side padding. Nav,
 * every section and the footer use it, so edges line up on every screen.
 */
export const CONTAINER = "mx-auto w-full min-w-0 max-w-[90rem] px-5 sm:px-8 lg:px-14";

/** Page title size, shared so every public page reads at the same scale. */
export const H1 = "text-[2.375rem] leading-[1.06] sm:text-[3.25rem] lg:text-[3.75rem]";

/** Section heading size. */
export const H2 = "text-[1.875rem] leading-[1.12] sm:text-[2.5rem]";

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`${CONTAINER} ${className}`}>{children}</div>;
}

/** The marketing content column, as a <section>. */
export function Section({
  children,
  className = "",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`${CONTAINER} ${className}`}>
      {children}
    </section>
  );
}

const BAND_TONE = {
  canvas: "bg-canvas",
  surface: "bg-surface",
  /** A slightly deeper warm tone, for alternation. */
  deep: "bg-surface-muted",
  /** The sidebar navy, for one key moment per page. */
  navy: "bg-sidebar-bg text-sidebar-ink",
} as const;

/**
 * A full-bleed section band: the background runs edge to edge on wide
 * screens while the content stays in the container. Alternating bands are
 * what stop a wide page reading as one flat, empty sheet.
 */
export function Band({
  tone = "canvas",
  children,
  className = "",
  innerClassName = "",
  id,
  bordered = false,
}: {
  tone?: keyof typeof BAND_TONE;
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  id?: string;
  bordered?: boolean;
}) {
  return (
    <section
      id={id}
      data-surface={tone === "navy" ? "sidebar" : undefined}
      className={`${BAND_TONE[tone]} ${bordered ? "border-y border-line" : ""} ${className}`}
    >
      <div className={`${CONTAINER} ${innerClassName}`}>{children}</div>
    </section>
  );
}

/**
 * A numbered section head: mono index, caps label, a big semi-expanded
 * heading. Left-set — the marketing site reads like a document, not a
 * centred landing-page template.
 */
export function SectionHead({
  index,
  label,
  title,
  intro,
  className = "",
}: {
  index?: string;
  label: string;
  title: React.ReactNode;
  intro?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`max-w-3xl ${className}`}>
      <p className="flex items-center gap-3 text-ink-muted">
        {index && <span className="font-mono text-xs">{index}</span>}
        {index && <span aria-hidden className="h-px w-8 bg-line-strong" />}
        <span className="label-caps text-spark">{label}</span>
      </p>
      <h2 className={`mt-4 ${H2}`}>{title}</h2>
      {intro && <p className="mt-4 max-w-[56ch] text-lg text-ink-muted">{intro}</p>}
    </div>
  );
}

// Both link helpers are thin wrappers around the shared Button primitives
// (app/components/button.tsx) rather than a marketing-only button style.

export function PrimaryLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <ButtonLink href={href} size="lg" className={`group rounded-full! ${className}`}>
      {children}
      <ArrowRight
        className="h-4 w-4 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5"
        strokeWidth={2.25}
        aria-hidden
      />
    </ButtonLink>
  );
}

export function SecondaryLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <ButtonLink href={href} variant="provider" size="lg" className={`group rounded-full! ${className}`}>
      {children}
      <ArrowRight
        className="h-4 w-4 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5"
        strokeWidth={2.25}
        aria-hidden
      />
    </ButtonLink>
  );
}

/**
 * Closing call to action: a sky panel that echoes the landing hero, one
 * heading, one line, two pills. `phone` is an optional picture on the right.
 */
export function CtaBand({
  heading = "Stop chasing paperwork.",
  sub = "Send your first request in a few minutes.",
  secondary = { href: "/how-it-works", label: "See how it works" },
  phone,
}: {
  heading?: React.ReactNode;
  sub?: string;
  secondary?: { href: string; label: string } | null;
  phone?: React.ReactNode;
}) {
  return (
    <section className={`${CONTAINER} pb-20 pt-8 sm:pb-28`}>
      <div className="sky-panel on-sky relative isolate overflow-hidden rounded-[28px] sm:rounded-[32px]">
        <div className={`grid grid-cols-[minmax(0,1fr)] items-center gap-10 px-6 pt-14 sm:px-12 sm:pt-20 lg:px-20 ${phone ? "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:pt-16" : "pb-14 sm:pb-20"}`}>
          <div className={phone ? "lg:pb-20" : "mx-auto max-w-2xl text-center"}>
            <h2 className="text-[2.125rem] leading-[1.08] sm:text-[3rem]">{heading}</h2>
            <p className="mt-4 text-base text-ink-muted">{sub}</p>
            <div className={`mt-8 flex flex-col gap-3 sm:flex-row ${phone ? "" : "sm:justify-center"}`}>
              <PrimaryLink href="/signup">Start {TRIAL_DAYS}-day free trial</PrimaryLink>
              {secondary && <SecondaryLink href={secondary.href}>{secondary.label}</SecondaryLink>}
            </div>
            <p className="mt-5 text-xs text-ink-muted">Card needed to start. Nothing charged until day {TRIAL_DAYS}. Cancel any time.</p>
          </div>
          {phone}
        </div>
      </div>
    </section>
  );
}

/**
 * Question-and-answer accordion. Native <details>, so it works without
 * JavaScript, opens with Enter or Space, and find-in-page reaches answers.
 */
export function FaqList({ items, className = "" }: { items: { q: string; a: string }[]; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`}>
      {items.map((item) => (
        <details
          key={item.q}
          className="group rounded-[18px] border border-line bg-surface px-5 transition-[border-color,box-shadow] duration-[var(--duration-base)] open:border-brand-tint-line open:shadow-md sm:px-6"
        >
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 rounded-md py-4 text-sm font-semibold sm:text-base [&::-webkit-details-marker]:hidden">
            {item.q}
            <span
              aria-hidden
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand transition-[transform,background-color,color] duration-[var(--duration-fast)] group-open:rotate-45 group-open:bg-brand group-open:text-white motion-reduce:transition-none"
            >
              <Plus className="h-5 w-5" strokeWidth={2.25} />
            </span>
          </summary>
          <p className="max-w-[60ch] pb-5 pr-12 text-sm text-ink-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
