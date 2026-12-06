import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";

import { ButtonLink } from "@/app/components/button";
import { TRIAL_DAYS } from "@/lib/billing/plans";

/** 12px caps label above a section heading. */
export function Eyebrow({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <p className={`label-caps eyebrow-dot text-brand ${className}`}>{children}</p>;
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
        tone === "spark" ? "bg-spark opacity-30" : "bg-spark-soft opacity-80"
      } ${className}`}
    />
  );
}

/** A small rounded announcement link: "New · Invite your team →". */
export function AnnouncePill({ href, tag, children, className = "" }: { href: string; tag: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={`group inline-flex max-w-full items-center gap-2.5 rounded-full border border-brand-tint-line bg-surface/80 py-1 pl-1 pr-3.5 text-xs font-medium text-ink shadow-sm backdrop-blur transition-colors hover:border-brand ${className}`}
    >
      <span className="rounded-full bg-brand px-2.5 py-0.5 text-2xs font-semibold text-white">{tag}</span>
      <span className="truncate">{children}</span>
      <ArrowRight className="h-4 w-4 shrink-0 text-brand transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5" strokeWidth={2.25} aria-hidden />
    </Link>
  );
}

/** Eases its children in as they scroll into view (progressive, never hides). */
export function Reveal({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`reveal ${className}`}>{children}</div>;
}

/**
 * The one marketing content width: 1440px max, fluid side padding. Nav,
 * every section and the footer use it, so edges line up on every screen.
 */
export const CONTAINER = "mx-auto w-full min-w-0 max-w-[90rem] px-5 sm:px-8 lg:px-14";

/** Page title size, shared so every public page reads at the same scale. */
export const H1 = "text-[2.375rem] leading-[1.04] tracking-display sm:text-5xl lg:text-[3.5rem]";

/** Section heading size. */
export const H2 = "text-[1.875rem] leading-[1.1] tracking-display sm:text-[2.5rem]";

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
        <span className={`label-caps text-brand ${index ? "" : "eyebrow-dot"}`}>{label}</span>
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
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <ButtonLink href={href} size="lg" className="group">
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
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <ButtonLink href={href} variant="outline" size="lg" className="group">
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
 * Closing call to action: a full-width navy band (the product's own rail
 * colour), heading and one line left, the large inverse buttons right.
 */
export function CtaBand({
  heading = "Stop chasing paperwork",
  sub = "Send your first onboarding request in a few minutes.",
  secondary = { href: "/how-it-works", label: "See how it works" },
}: {
  heading?: string;
  sub?: string;
  secondary?: { href: string; label: string } | null;
}) {
  return (
    <Band tone="navy" className="relative isolate overflow-hidden" innerClassName="py-section">
      <Glow className="-left-32 -top-40 h-96 w-96" />
      <Glow className="-bottom-48 right-0 h-[28rem] w-[28rem] opacity-25" />
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="mb-5 inline-flex items-center rounded-full bg-white/10 px-3 py-1 text-2xs font-semibold text-sidebar-ink">
            {TRIAL_DAYS} days free · cancel any time
          </p>
          <h2 className="text-[2.25rem] leading-[1.05] tracking-display text-sidebar-ink sm:text-5xl lg:text-[3.5rem]">{heading}</h2>
          <p className="mt-3 max-w-[52ch] text-lg text-sidebar-ink-muted">{sub}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <ButtonLink href="/signup" variant="inverse" size="lg" className="group w-full sm:w-auto">
            Create your account
            <ArrowRight
              className="h-4 w-4 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5"
              strokeWidth={2.25}
              aria-hidden
            />
          </ButtonLink>
          {secondary && (
            <ButtonLink href={secondary.href} variant="inverse-outline" size="lg" className="w-full sm:w-auto">
              {secondary.label}
            </ButtonLink>
          )}
        </div>
      </div>
    </Band>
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
          className="group rounded-lg border border-line bg-surface px-5 transition-[border-color,box-shadow] duration-[var(--duration-base)] open:border-brand-tint-line open:shadow-md sm:px-6"
        >
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 rounded-md py-4 text-base font-semibold sm:text-lg [&::-webkit-details-marker]:hidden">
            {item.q}
            <span
              aria-hidden
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand transition-[transform,background-color,color] duration-[var(--duration-fast)] group-open:rotate-45 group-open:bg-brand group-open:text-white motion-reduce:transition-none"
            >
              <Plus className="h-5 w-5" strokeWidth={2.25} />
            </span>
          </summary>
          <p className="max-w-[60ch] pb-5 pr-12 text-base text-ink-muted sm:text-[17px]">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
