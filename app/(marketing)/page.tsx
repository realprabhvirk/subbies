import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Check,
  CircleCheck,
  FileCheck,
  FileDown,
  Link2,
  MapPin,
  Quote,
  ShieldCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

import { AnnouncePill, Band, Glow, Section, SectionHead, H2, PrimaryLink, SecondaryLink, CtaBand } from "./_components/ui";
import { InView, StoryScroller } from "./_components/motion";
import { TRIAL_DAYS, PLANS } from "@/lib/billing/plans";
import { ProductPreview } from "./_components/product-preview";
import { UploadPreview } from "./_components/upload-preview";
import { ReminderPreview } from "./_components/reminder-preview";
import { RequestPreview, ReviewPreview } from "./_components/step-previews";

export const metadata: Metadata = {
  title: {
    absolute: "Subbies: contractor onboarding & compliance tracking",
  },
  description:
    "Stop chasing contractors for paperwork and know whether they're approved to work. Collect, review, and track compliance documents in one place.",
};

const STEPS = [
  { title: "Send one link", body: "Pick the documents you need. Subbies emails the contractor a secure link.", visual: <RequestPreview /> },
  { title: "They upload from their phone", body: "No account, no app. A photo of the certificate is fine.", visual: <UploadPreview /> },
  { title: "Approve or send it back", body: "Set the expiry and approve, or reject with a reason.", visual: <ReviewPreview /> },
  { title: "Stay ahead of expiry", body: "Reminders go out before anything lapses.", visual: <ReminderPreview /> },
];

/** What you get, in six cards. Every item is live today (see SHIPPED_FEATURES). */
const FEATURES: { icon: LucideIcon; title: string; body: string; plan?: string }[] = [
  { icon: Link2, title: "Secure upload links", body: "Contractors upload from any phone. No account, no app, no password." },
  { icon: ShieldCheck, title: "Approve with confidence", body: "Set expiry dates, then approve, or reject with a reason the contractor sees." },
  { icon: BellRing, title: "Reminders that chase for you", body: "Contractors are nudged before anything lapses, so you're not the one ringing." },
  { icon: MapPin, title: "Organised by job", body: "Assign contractors to projects and see who's cleared for each site." },
  { icon: FileDown, title: "PDF compliance reports", body: "One click for a clean report you can hand to a client or auditor.", plan: "Business and Pro" },
  { icon: UsersRound, title: "Bring your team", body: "Invite your office manager and supervisors, each with their own login and role.", plan: "Business and Pro" },
];

const TRUST = ["No contractor sign-up", "Works on any phone", "Cancel any time"];

export default function LandingPage() {
  return (
    <>
      {/* Hero. Text rises in on load; the product composite eases back as
          the page scrolls. The ruled background is the one texture. */}
      <section className="relative isolate overflow-hidden border-b border-line lg:flex lg:min-h-[calc(100svh-4.5rem)] lg:items-center">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom, transparent 0, transparent 39px, var(--color-line) 39px, var(--color-line) 40px)",
          }}
        />
        <Section className="grid grid-cols-[minmax(0,1fr)] items-center gap-14 py-14 sm:py-20 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-16">
          <div>
            <AnnouncePill href="/pricing" tag="New" className="rise mb-7">
              Invite your team on Business and Pro
            </AnnouncePill>
            <h1 className="rise max-w-[15ch] text-[2.375rem] leading-[1.02] tracking-display sm:text-5xl lg:text-[3.5rem] xl:text-[4rem]">
              Stop chasing paperwork.{" "}
              <span className="box-decoration-clone bg-[linear-gradient(transparent_64%,var(--color-spark-soft)_64%,var(--color-spark-soft)_92%,transparent_92%)] text-brand">
                Know who&apos;s cleared for site.
              </span>
            </h1>
            <p className="rise mt-6 max-w-[30rem] text-lg text-ink-muted [--anim-delay:120ms]">
              Collect insurance, licences and workers comp from your
              subcontractors. See who&apos;s approved to work.
            </p>
            <div className="rise mt-9 flex flex-col gap-3 [--anim-delay:220ms] sm:flex-row sm:flex-wrap sm:items-center">
              <PrimaryLink href="/signup">Start {TRIAL_DAYS}-day free trial</PrimaryLink>
              <SecondaryLink href="/how-it-works">See how it works</SecondaryLink>
            </div>
            <ul className="rise mt-7 flex flex-wrap gap-x-6 gap-y-2.5 text-xs font-medium text-ink-muted [--anim-delay:300ms]">
              {TRUST.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-tint">
                    <Check className="h-3 w-3 text-brand" strokeWidth={3} aria-hidden />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div aria-hidden className="relative isolate mx-auto w-full max-w-xl pt-16 [perspective:1600px] lg:max-w-[40rem]">
            <Glow className="-right-10 top-4 h-80 w-80" />
            <Glow tone="soft" className="-left-10 bottom-0 h-72 w-72" />
            <div className="hero-drift">
              <div className="rise [--anim-delay:180ms]">
                <ProductPreview />
              </div>
            </div>
            <div className="pop-in absolute left-0 top-0 hidden w-80 items-start gap-3 rounded-card border border-line bg-surface p-3.5 shadow-lg [--anim-delay:900ms] sm:flex lg:-left-8">
              <span className="ping mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-review-line bg-review-bg text-review">
                <FileCheck className="h-4 w-4" strokeWidth={2.25} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">
                  BJ Plumbing &amp; Gas uploaded Public liability insurance
                </p>
                <p className="mt-1 flex justify-between font-mono text-2xs text-ink-subtle">
                  <span>just now</span>
                  <span>Example</span>
                </p>
              </div>
            </div>
            <div className="pop-in absolute -bottom-6 right-2 hidden items-center gap-3 rounded-full border border-line bg-surface py-2 pl-2 pr-5 shadow-lg [--anim-delay:1300ms] sm:flex lg:-right-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-approved text-white">
                <CircleCheck className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <span className="text-sm font-semibold">Harbour Concreting cleared for site</span>
            </div>
          </div>
        </Section>
      </section>

      {/* The whole flow as one pinned scroll story. */}
      <Band tone="surface" className="border-b border-line" innerClassName="py-section">
        <InView>
          <p className="label-caps eyebrow-dot mb-4 text-brand">How it works</p>
          <h2 className={`max-w-[20ch] ${H2}`}>
            From &ldquo;we need someone Monday&rdquo; to <span className="text-brand">approved.</span>
          </h2>
        </InView>
        <div className="mt-6 lg:mt-0">
          <StoryScroller steps={STEPS} />
        </div>
      </Band>

      {/* What you get. */}
      <Band tone="canvas" className="relative isolate overflow-hidden" innerClassName="py-section">
        <Glow tone="soft" className="-left-40 top-20 h-[28rem] w-[28rem]" />
        <InView>
          <SectionHead label="What you get" title="Everything you need to clear a crew for site." />
        </InView>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <InView key={f.title} delay={(i % 3) * 100} className="flex">
              <article className="surface-raised group flex flex-1 flex-col rounded-card border border-line bg-surface p-6 transition-[transform,box-shadow] duration-[var(--duration-base)] hover:-translate-y-1 hover:shadow-md motion-reduce:hover:translate-y-0 sm:p-7">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-white shadow-md transition-transform duration-[var(--duration-base)] group-hover:-rotate-6 motion-reduce:group-hover:rotate-0">
                  <f.icon className="h-6 w-6" strokeWidth={2} aria-hidden />
                </span>
                <h3 className="mt-5 text-xl sm:text-[1.375rem]">{f.title}</h3>
                <p className="mt-2 text-base text-ink-muted">{f.body}</p>
                {f.plan && (
                  <span className="mt-4 inline-flex w-fit rounded-full bg-brand-tint px-2.5 py-0.5 text-2xs font-semibold text-brand">
                    {f.plan}
                  </span>
                )}
              </article>
            </InView>
          ))}
        </div>
      </Band>

      {/* Why Subbies exists: an honest founder note, not a testimonial. */}
      <Band tone="deep" className="relative isolate overflow-hidden" innerClassName="py-section">
        <Glow tone="soft" className="-right-40 top-10 h-[30rem] w-[30rem]" />
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
          <InView anim="scale" className="relative">
            <div aria-hidden className="absolute inset-0 -z-10 translate-x-3 translate-y-3 rotate-2 rounded-card bg-brand" />
            <Image
              src="/marketing/trust-crew.webp"
              alt="Two site supervisors reviewing rebar layout on a job site"
              width={900}
              height={675}
              sizes="(min-width: 1024px) 40vw, 90vw"
              className="aspect-[4/3] w-full -rotate-1 rounded-card border-4 border-surface object-cover shadow-xl"
            />
          </InView>
          <InView delay={120}>
            <Quote aria-hidden className="mb-4 h-12 w-12 fill-spark text-spark" strokeWidth={1} />
            <blockquote className="font-display text-2xl font-semibold leading-snug tracking-[-0.02em] sm:text-[2rem] sm:leading-[1.25]">
              &ldquo;Built by someone who&apos;s spent real afternoons chasing
              subcontractors for the same insurance certificate twice.&rdquo;
            </blockquote>
            <p className="mt-5 text-sm text-ink-muted">
              Screens on this page are the real product, shown with example data.
            </p>
          </InView>
        </div>
      </Band>

      {/* Pricing in one line. */}
      <Band tone="surface" className="border-t border-line" innerClassName="py-section">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <InView>
            <p className="label-caps eyebrow-dot mb-4 text-brand">Pricing</p>
            <h2 className={H2}>One monthly price. No per-contractor fees.</h2>
            <p className="mt-4 text-lg text-ink-muted">
              {TRIAL_DAYS} days free on every plan. Team plans from A${PLANS.business.amount}.
            </p>
            <div className="mt-7">
              <SecondaryLink href="/pricing">Compare plans</SecondaryLink>
            </div>
          </InView>
          <div className="grid gap-4 sm:grid-cols-3">
            {(["starter", "business", "pro"] as const).map((id, i) => {
              const plan = PLANS[id];
              const dark = plan.featured;
              return (
                <InView key={id} delay={i * 100} className="flex">
                  <Link
                    href="/pricing"
                    data-surface={dark ? "sidebar" : undefined}
                    className={`group relative isolate flex flex-1 flex-col overflow-hidden rounded-card border p-6 transition-transform duration-[var(--duration-base)] hover:-translate-y-1 motion-reduce:hover:translate-y-0 ${
                      dark ? "border-sidebar-bg bg-sidebar-bg text-sidebar-ink shadow-xl" : "surface-raised border-line bg-surface"
                    }`}
                  >
                    {dark && <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 -z-10 h-48 w-48 rounded-full bg-spark opacity-40 blur-3xl" />}
                    <span className={`font-display text-xl font-bold ${dark ? "text-sidebar-ink" : ""}`}>{plan.name}</span>
                    <span className="mt-4 flex items-baseline gap-1.5">
                      <span className="figure text-5xl">A${plan.amount}</span>
                      <span className={`text-xs ${dark ? "text-sidebar-ink-muted" : "text-ink-muted"}`}>/mo</span>
                    </span>
                    <span className={`mt-4 text-xs ${dark ? "text-sidebar-ink-muted" : "text-ink-muted"}`}>
                      {plan.seats <= 1 ? "Just you" : `Up to ${plan.seats} team members`}
                    </span>
                    <ArrowRight
                      aria-hidden
                      className={`mt-6 h-5 w-5 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-1 ${dark ? "text-sidebar-ink" : "text-brand"}`}
                      strokeWidth={2.25}
                    />
                  </Link>
                </InView>
              );
            })}
          </div>
        </div>
      </Band>

      <CtaBand />
    </>
  );
}
