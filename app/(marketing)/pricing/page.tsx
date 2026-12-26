import type { Metadata } from "next";
import { Check, X } from "lucide-react";

import { Band, Section, CtaBand, FaqList, SectionHead, H1 } from "../_components/ui";
import { InView } from "../_components/motion";
import { ButtonLink } from "@/app/components/button";
import {
  FEATURE_LABEL,
  FEATURE_MIN_PLAN,
  PLANS,
  PLAN_IDS,
  TRIAL_DAYS,
  can,
  isShipped,
  type PlanFeature,
} from "@/lib/billing/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    `Simple monthly pricing for contractor compliance tracking. Every plan starts with a ${TRIAL_DAYS}-day free trial.`,
};

const TIERS = PLAN_IDS.map((id) => PLANS[id]);

/** A limit of 0 means the plan doesn't include the feature at all. */
function isNotIncluded(v: number | null): boolean {
  return v === 0;
}

function limitText(v: number | null): string {
  return v === null ? "Unlimited" : String(v);
}

type Tier = (typeof TIERS)[number];

/** Rows that actually differ between plans. Anything every plan gets goes in EVERY_PLAN. */
const LIMIT_ROWS: { label: string; value: (p: Tier) => string; notIncluded?: (p: Tier) => boolean }[] = [
  { label: "Contractors", value: (p) => limitText(p.limits.contractors) },
  { label: "Document types", value: (p) => limitText(p.limits.documentTypes) },
  { label: "Projects", value: (p) => limitText(p.limits.projects), notIncluded: (p) => isNotIncluded(p.limits.projects) },
  // Seats count the owner (Phase 5). Starter is the owner alone.
  { label: "Team members", value: (p) => (p.seats <= 1 ? "Just you" : `Up to ${p.seats}`) },
];

/**
 * Feature rows: only what a cheaper plan misses out on. Related features share
 * a row so the table stays short. A row shows only once all its features ship.
 */
const FEATURE_ROW_GROUPS: { label: string; features: PlanFeature[] }[] = [
  { label: "Invite your team, with roles", features: ["team"] },
  { label: "PDF compliance reports", features: ["pdfExport"] },
  { label: "Requirements, register and activity", features: ["requirements", "documentRegister", "activityView"] },
];
const FEATURE_ROWS = FEATURE_ROW_GROUPS.filter((row) => row.features.every(isShipped));

/** Announced Pro features, listed under the table instead of as rows. */
const COMING_SOON = (Object.keys(FEATURE_MIN_PLAN) as PlanFeature[]).filter(
  (f) => !isShipped(f) && FEATURE_MIN_PLAN[f] === "pro",
);

const EVERY_PLAN =
  "Upload links, document review, expiry reminders, compliance tracking, project map and 3 photos per project.";

// Answers restate what the site already commits to elsewhere (trial terms,
// plan changes, cancellation, AUD pricing, contractor access). No new claims.
const FAQ = [
  {
    q: "How does the free trial work?",
    a: `Every plan starts with ${TRIAL_DAYS} days free. You enter a card at signup but nothing is charged until day ${TRIAL_DAYS}. Cancel before then and you pay nothing.`,
  },
  {
    q: "Do you charge per contractor?",
    a: "No. Each plan is one monthly price. The table above shows how many contractors, document types and projects each plan includes.",
  },
  {
    q: "Can my team use Subbies?",
    a: "Yes, on Business (up to 5 people) and Pro (up to 20), counting the owner. Invite people by email and they sign in with their own account. Owners handle billing. Managers can run the setup and the team. Members review documents, add contractors and send requests. Starter is for one person.",
  },
  {
    q: "Can I change plan later?",
    a: "Yes. You can change plan any time, and everything you set up carries over.",
  },
  {
    q: "What happens if I cancel?",
    a: "You can cancel any time from your billing settings. Nothing is ever deleted.",
  },
  {
    q: "Do my contractors need to pay or sign up?",
    a: "No. Contractors upload through a secure emailed link. There's nothing for them to sign up for, download or pay.",
  },
  {
    q: "What currency are prices in?",
    a: "All prices are in Australian dollars, per month.",
  },
];

const HEAD =
  "border-b border-line-strong bg-surface-muted py-3 lg:sticky lg:top-[72px] lg:z-10 lg:py-4";

function Yes() {
  return (
    <>
      <Check className="h-5 w-5 text-brand" strokeWidth={2.5} aria-hidden />
      <span className="sr-only">Included</span>
    </>
  );
}

/** The one thing the table is for: what a cheaper plan doesn't get. */
function No() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface-muted px-2.5 py-0.5 text-sm font-semibold text-ink">
      <X className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden />
      No
      <span className="sr-only">, not included</span>
    </span>
  );
}

export default function PricingPage() {
  return (
    <>
      <Section className="py-14 sm:py-20">
        <h1 className={`rise max-w-[24ch] text-balance ${H1}`}>
          One monthly price. <span className="sm:block">No per-contractor fees.</span>
        </h1>
        <p className="rise mt-5 text-lg text-ink-muted [--anim-delay:120ms]">
          {TRIAL_DAYS} days free on every plan.
        </p>
      </Section>

      <Section className="pb-16 lg:pb-20">
        {/* Three equal-height cards; the button sits on each card's floor so
            all three line up whatever the feature count. */}
        <div className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-6 lg:grid-cols-3 lg:gap-8 lg:py-4">
          {TIERS.map((tier, i) => {
            // The featured plan is the one dark card: the page's single loud moment.
            const dark = tier.featured;
            return (
            <InView key={tier.id} delay={i * 100} className="flex">
            <div
              data-surface={dark ? "sidebar" : undefined}
              className={`relative isolate flex flex-1 flex-col overflow-hidden rounded-card border p-6 sm:p-8 ${
                dark
                  ? "border-sidebar-bg bg-sidebar-bg text-sidebar-ink shadow-xl lg:-my-4 lg:py-12"
                  : "surface-raised border-line bg-surface"
              }`}
            >
              {dark && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-24 -top-24 -z-10 h-72 w-72 rounded-full bg-spark opacity-35 blur-3xl"
                />
              )}
              {tier.tag ? (
                <p className={`mb-4 inline-flex w-fit items-center rounded-full px-3 py-1 text-2xs font-semibold ${dark ? "bg-white/12 text-sidebar-ink" : "bg-brand-tint text-brand"}`}>
                  {tier.tag}
                </p>
              ) : (
                <p aria-hidden className="invisible mb-4 hidden py-1 text-2xs lg:block">&nbsp;</p>
              )}
              <h2 className={`text-2xl sm:text-[2rem] ${dark ? "text-sidebar-ink" : ""}`}>{tier.name}</h2>
              <p className={`mt-2 min-h-12 text-base ${dark ? "text-sidebar-ink-muted" : "text-ink-muted"}`}>{tier.blurb}</p>
              <p className="mt-7 flex items-baseline gap-2">
                <span className="figure text-6xl leading-none">A${tier.amount}</span>
                <span className={`text-base ${dark ? "text-sidebar-ink-muted" : "text-ink-muted"}`}>/ month</span>
              </p>
              <ul className={`mt-8 space-y-3.5 text-sm ${dark ? "text-sidebar-ink" : ""}`}>
                {tier.features.map((f) => (
                  <li key={f} className="flex items-start gap-3">
                    <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${dark ? "bg-white/12" : "bg-brand-tint"}`}>
                      <Check className={`h-3.5 w-3.5 ${dark ? "text-sidebar-ink" : "text-brand"}`} strokeWidth={3} aria-hidden />
                    </span>
                    <span>{f}</span>
                  </li>
                ))}
                {tier.comingSoon.map((f) => (
                  <li key={f} className={`flex items-start justify-between gap-3 ${dark ? "text-sidebar-ink-muted" : "text-ink-muted"}`}>
                    <span>{f}</span>
                    <ComingSoon />
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-10">
                <ButtonLink
                  href="/signup"
                  variant={dark ? "inverse" : "provider"}
                  size="lg"
                  className="w-full rounded-full!"
                >
                  Start your {TRIAL_DAYS}-day free trial
                </ButtonLink>
              </div>
            </div>
            </InView>
            );
          })}
        </div>
      </Section>

      {/* Comparison. On a phone the table scrolls sideways inside its own
          box; from lg the box stops clipping so the header can stick under
          the nav while the rows scroll past. */}
      <Band tone="surface" bordered innerClassName="py-section">
        <SectionHead label="Compare plans" title="Side by side." />
        {/* Never scrolls sideways. Below lg each row becomes its label with the
            three plans side by side under it, and the plan names stay pinned
            under the nav. Changing display drops a table's built-in roles in
            some browsers, so they are spelled out. */}
        <table
          role="table"
          className="surface-raised mt-10 w-full border-separate border-spacing-0 rounded-card border border-line bg-surface text-sm max-lg:block"
        >
          <thead role="rowgroup" className="max-lg:sticky max-lg:top-16 max-lg:z-10 max-lg:block max-lg:bg-surface">
            <tr role="row" className="max-lg:grid max-lg:grid-cols-3">
              <th
                scope="col"
                role="columnheader"
                className={`${HEAD} label-caps text-left text-ink-muted max-lg:sr-only lg:px-5 lg:rounded-tl-card`}
              >
                Plan
              </th>
              {TIERS.map((t, i) => (
                <th
                  key={t.id}
                  scope="col"
                  role="columnheader"
                  className={`${HEAD} text-base font-semibold max-lg:px-1 max-lg:text-center lg:px-5 lg:text-left lg:text-xl ${i === 0 ? "max-lg:rounded-tl-card" : ""} ${
                    i === TIERS.length - 1 ? "rounded-tr-card" : ""
                  }`}
                >
                  {t.name}
                  <span className="block text-2xs font-medium text-ink-muted lg:ml-2 lg:inline lg:text-xs">A${t.amount}/mo</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-lg:block">
            {LIMIT_ROWS.map((row) => (
              <CompareRow key={row.label} label={row.label}>
                {(t) => (row.notIncluded?.(t) ? <No /> : <span className="font-semibold">{row.value(t)}</span>)}
              </CompareRow>
            ))}
            {FEATURE_ROWS.map((row) => (
              <CompareRow key={row.label} label={row.label}>
                {(t) => (row.features.every((f) => can(t.id, f)) ? <Yes /> : <No />)}
              </CompareRow>
            ))}
          </tbody>
        </table>
        <div className="mt-8 grid gap-4 text-sm text-ink-muted sm:grid-cols-2">
          <p className="rounded-lg border border-line bg-canvas p-5">
            <span className="mb-1 block font-display text-lg font-bold text-ink">Every plan</span> {EVERY_PLAN}
          </p>
          {COMING_SOON.length > 0 && (
            <p className="rounded-lg border border-line bg-canvas p-5">
              <span className="mb-1 block font-display text-lg font-bold text-ink">Coming to Pro</span>
              {COMING_SOON.map((f) => FEATURE_LABEL[f].toLowerCase()).join(", ").replace(/^./, (c) => c.toUpperCase())}.
            </p>
          )}
        </div>
      </Band>

      <Band tone="canvas" innerClassName="grid gap-10 py-section lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
        <SectionHead label="Questions" title="Pricing questions." />
        <FaqList items={FAQ} />
      </Band>

      <CtaBand
        heading="Not sure which plan fits?"
        sub="Change plan any time. Everything you set up carries over."
      />
    </>
  );
}

/** One feature: its name, then what each plan gives you. */
function CompareRow({ label, children }: { label: string; children: (tier: Tier) => React.ReactNode }) {
  return (
    <tr role="row" className="group max-lg:grid max-lg:grid-cols-3">
      <th
        scope="row"
        role="rowheader"
        className="text-left font-medium text-ink-muted max-lg:col-span-3 max-lg:px-4 max-lg:pb-1 max-lg:pt-4 max-lg:text-center max-lg:text-xs lg:border-b lg:border-line lg:px-5 lg:py-4 lg:group-last:border-b-0"
      >
        {label}
      </th>
      {TIERS.map((t) => (
        <td
          key={t.id}
          role="cell"
          className={`border-b border-line group-last:border-b-0 max-lg:flex max-lg:items-center max-lg:justify-center max-lg:px-1 max-lg:pb-4 max-lg:pt-1.5 max-lg:text-center lg:px-5 lg:py-4 lg:text-base ${
            t.featured ? "lg:bg-brand-tint/40" : ""
          }`}
        >
          {children(t)}
        </td>
      ))}
    </tr>
  );
}

function ComingSoon() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-current/25 px-2.5 py-0.5 text-2xs font-semibold">
      Coming soon
    </span>
  );
}
