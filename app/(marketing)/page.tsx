import type { Metadata } from "next";
import Link from "next/link";
import {
  BellRing,
  CalendarClock,
  Check,
  CircleCheck,
  FileDown,
  FolderLock,
  Link2,
  Quote,
  type LucideIcon,
} from "lucide-react";

import { buttonClasses } from "@/app/components/button-styles";
import { ButtonLink } from "@/app/components/button";
import { StatusBadge } from "@/app/components/status-badge";
import { planHighlights } from "@/lib/billing/plan-highlights";
import { PLANS, PLAN_IDS, TRIAL_DAYS } from "@/lib/billing/plans";
import type { RequirementState } from "@/lib/compliance/project";
import contractorScreen from "@/public/marketing/app-contractor.webp";
import dashboardScreen from "@/public/marketing/app-dashboard.webp";
import uploadScreen from "@/public/marketing/app-upload.webp";
import { AustraliaIcon } from "./_components/australia-icon";
import { FAQ } from "./_components/faq";
import { CountUp, InView, PauseOffscreen, Tilt } from "./_components/motion";
import { Phone } from "./_components/phone";
import { CONTAINER, CtaBand, Eyebrow, FaqList, H2, PrimaryLink, SecondaryLink } from "./_components/ui";

const TITLE = "Subbies: contractor compliance for Australian builders";
const DESCRIPTION =
  "Collect insurance, licences and workers comp from your subcontractors, see who's cleared for site, and let Subbies chase the renewals.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  // The share card (title, text, picture) comes from app/layout.tsx and
  // app/opengraph-image.tsx: setting openGraph here would drop the picture.
};

/* The example company in the app screens: 12 contractors, 8 of them cleared.
   Every number on this page comes from that example or from the plans. */
const CLEARED = 8;
const TOTAL = 12;

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: BellRing, title: "Expiry reminders", body: "Contractors hear from us before a document lapses. If they ignore it, you hear from us too." },
  { icon: Link2, title: "Secure upload links", body: "One link per contractor. No account, no app, no password to forget." },
  { icon: FolderLock, title: "Document vault", body: "Every certificate in private storage, with past copies kept as a record." },
  { icon: FileDown, title: "PDF compliance reports", body: "One click for a report you can hand a client or auditor. On Business and Pro." },
];

const STATUS_MIX = [
  { label: "Approved", value: 6, color: "#2e9e4f" },
  { label: "Expiring soon", value: 2, color: "#f2a71b" },
  { label: "Pending", value: 3, color: "#2563eb" },
  { label: "Expired", value: 1, color: "#e5412d" },
];

const BY_PROJECT = [
  { name: "Riverside units", cleared: 3, total: 3 },
  { name: "Warehouse fit-out", cleared: 5, total: 5 },
  { name: "Stafford townhouses", cleared: 4, total: 5 },
  { name: "School hall upgrade", cleared: 2, total: 4 },
];

const REGISTER: { name: string; doc: string; when: string; state: RequirementState }[] = [
  { name: "Redline Concreting", doc: "Public liability", when: "4 days ago", state: "expired" },
  { name: "Northside Electrical", doc: "Public liability", when: "in 6 days", state: "expiring" },
  { name: "Skyline Scaffolding", doc: "Workers comp", when: "in 21 days", state: "expiring" },
  { name: "BJ Plumbing & Gas", doc: "Public liability", when: "sent today", state: "pending_review" },
  { name: "Summit Tiling", doc: "Trade licence", when: "in 12 months", state: "valid" },
];

const UPLOAD_POINTS = [
  "Opens from the email, on any phone",
  "Take a photo of the certificate, or add a PDF",
  "They see what's done and what's still missing",
  "The same link works again at renewal time",
];

const STEPS = [
  { title: "Send one link", body: "Pick the documents you need. Subbies emails the contractor for you." },
  { title: "They upload from site", body: "A photo is fine. You get told when something lands." },
  { title: "Approve and move on", body: "Set the expiry once. Reminders take it from there." },
];

const TRUST: { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; title: string; body: string; note?: boolean }[] = [
  { icon: AustraliaIcon, title: "Built for Australian sites", body: "ABNs, white cards, SWMS and workers comp, not generic paperwork. Prices in Australian dollars." },
  { icon: FolderLock, title: "Stored on Australian servers", body: "Your documents sit in private storage and only open through short-lived links.", note: true },
  { icon: CircleCheck, title: "Leave whenever you like", body: `${TRIAL_DAYS} days free, then month to month. Cancel yourself from billing settings.` },
];

export default function LandingPage() {
  return (
    <div className="overflow-x-clip">
      <Hero />

      {/* Features: phone on a powder panel, words with room to breathe. */}
      <section id="features" className={`${CONTAINER} scroll-mt-20 pb-16 pt-32 sm:pb-24 lg:pb-32 lg:pt-52`}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <InView anim="left">
            <PhonePanel>
              <Phone src={contractorScreen} alt="A contractor's page in Subbies on a phone, with public liability approved and marked as expiring soon." />
            </PhonePanel>
          </InView>
          <div>
            <InView>
              <Eyebrow>Features</Eyebrow>
              <h2 className={`mt-4 max-w-[16ch] ${H2}`}>Know where every subbie stands.</h2>
              <p className="mt-5 max-w-[44ch] text-base text-ink-muted">
                Insurance, licences and workers comp in one place, with a straight answer on who can start Monday.
              </p>
            </InView>
            <InView anim="stagger" className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-2 sm:gap-y-10">
              {FEATURES.map((f) => (
                <div key={f.title} className="flex gap-4 sm:block">
                  <f.icon className="mt-0.5 h-6 w-6 shrink-0 text-spark" strokeWidth={1.75} aria-hidden />
                  <div>
                    <h3 className="text-sm sm:mt-4">{f.title}</h3>
                    <p className="mt-1 text-xs text-ink-muted sm:mt-1.5">{f.body}</p>
                  </div>
                </div>
              ))}
            </InView>
          </div>
        </div>
      </section>

      {/* The office view: two panels that slide in from either side. */}
      <section className="relative isolate py-16 sm:py-24 lg:py-32">
        <div aria-hidden className="wash absolute inset-0 -z-10" />
        <div className={CONTAINER}>
          <InView className="mx-auto max-w-2xl text-center">
            <h2 className={H2}>The whole picture, before anyone rings you.</h2>
            <p className="on-sky mx-auto mt-5 max-w-[46ch] text-base text-ink-muted">
              Who&apos;s cleared, what&apos;s about to lapse and which job it affects.
            </p>
          </InView>
          <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
            <InView anim="left" className="flex">
              <CompliancePanel />
            </InView>
            <InView anim="right" className="flex">
              <RegisterPanel />
            </InView>
          </div>
          <p className="on-sky mt-6 text-center text-xs text-ink-muted">Shown with example data.</p>
        </div>
      </section>

      {/* The contractor's side. */}
      <section className={`${CONTAINER} py-16 sm:py-24 lg:py-32`}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="lg:pl-6">
            <InView>
              <Eyebrow>For your contractors</Eyebrow>
              <h2 className={`mt-4 ${H2}`}>
                They upload from the ute. <span className="sm:block">No account needed.</span>
              </h2>
              <p className="mt-5 max-w-[44ch] text-base text-ink-muted">
                Logins are where onboarding stalls, so there isn&apos;t one. They tap the link, take a photo and get back to work.
              </p>
            </InView>
            <InView anim="stagger" className="mt-9 space-y-4">
              {UPLOAD_POINTS.map((p) => (
                <p key={p} className="flex items-start gap-3 text-sm">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-spark-soft text-[#1d4ed8]">
                    <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden />
                  </span>
                  {p}
                </p>
              ))}
            </InView>
          </div>
          <InView anim="right" className="order-first lg:order-none">
            <PhonePanel>
              <Phone src={uploadScreen} bar="light" alt="The upload page a contractor opens from their email, listing each document with a button to add a file or take a photo." />
            </PhonePanel>
          </InView>
        </div>
      </section>

      {/* Three steps, plain. */}
      <section className={`${CONTAINER} pb-16 sm:pb-24 lg:pb-32`}>
        <InView className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 border-t border-line pt-16">
          <h2 className={`max-w-[18ch] ${H2}`}>From first email to first day on site.</h2>
          <SecondaryLink href="/how-it-works">See how it works</SecondaryLink>
        </InView>
        <InView anim="stagger" className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <div key={s.title} className="flex gap-5 md:block md:pr-6">
              <span aria-hidden className="w-6 shrink-0 text-[2.5rem] font-light leading-none tracking-[-0.04em] text-[#7fb6d6]">{i + 1}</span>
              <div>
                <h3 className="text-lg md:mt-5">{s.title}</h3>
                <p className="mt-1.5 max-w-[34ch] text-sm text-ink-muted">{s.body}</p>
              </div>
            </div>
          ))}
        </InView>
      </section>

      <Pricing />
      <Trust />

      <section id="faq" className={`${CONTAINER} scroll-mt-20 py-16 sm:py-24 lg:py-32`}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
          <InView>
            <Eyebrow>FAQ</Eyebrow>
            <h2 className={`mt-4 max-w-[14ch] ${H2}`}>Questions we get asked.</h2>
          </InView>
          <InView>
            <FaqList items={FAQ} />
          </InView>
        </div>
      </section>

      <InView>
        <CtaBand
          heading="Get your next crew cleared for site."
          sub="Send your first request in a few minutes."
          secondary={{ href: "/pricing", label: "See pricing" }}
          phone={
            <div aria-hidden className="mx-auto -mb-64 mt-4 lg:-mb-72 lg:mt-0">
              <Phone src={dashboardScreen} alt="" />
            </div>
          }
        />
      </InView>
    </div>
  );
}

/** Sky behind the nav, headline left, phone in the middle, the pitch right. */
function Hero() {
  return (
    <section className="relative isolate -mt-16 lg:-mt-[72px]">
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
        <div className="lag sky-hero absolute inset-0 [--lag:70px]" />
      </div>
      <div
        className={`${CONTAINER} grid grid-cols-[minmax(0,1fr)] gap-x-10 pt-28 sm:pt-32 lg:grid-cols-[minmax(0,1fr)_21rem] lg:pt-36 xl:grid-cols-[minmax(0,1.32fr)_19rem_minmax(0,0.88fr)] xl:gap-x-14`}
      >
        <div className="on-sky lg:pt-6 xl:pt-10">
          <h1 className="text-[clamp(2.125rem,10.8vw,2.625rem)] leading-[1.05] sm:text-[3.5rem] xl:text-[clamp(3.25rem,4.25vw,4rem)]">
            <span className="line-up block">Cleared for site,</span>
            <span className="line-up block [--anim-delay:80ms]">without the chase.</span>
          </h1>
          <div className="xl:hidden">
            <Pitch />
          </div>
          <div className="rise mt-9 flex flex-wrap gap-2 [--anim-delay:260ms] sm:gap-3 xl:mt-12">
            <div className="flex items-center gap-2 rounded-2xl border border-white/80 bg-white/80 py-2.5 pl-2.5 pr-3 shadow-sm sm:gap-3 sm:pl-3 sm:pr-5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tile-expiring sm:h-10 sm:w-10 text-attention">
                <CalendarClock className="h-5 w-5" strokeWidth={2} aria-hidden />
              </span>
              <p className="whitespace-nowrap text-2xs leading-tight text-ink-muted sm:text-xs">
                <span className="block text-lg font-semibold text-ink">2</span>
                expiring soon
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-white/80 bg-white/80 py-2.5 pl-2.5 pr-3 shadow-sm sm:gap-3 sm:pl-3 sm:pr-5">
              <span aria-hidden className="flex -space-x-2.5">
                {["BJ", "DE", "LE"].map((n) => (
                  <span key={n} className="grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-spark-soft text-[11px] font-semibold text-ink sm:h-10 sm:w-10 sm:text-2xs">
                    {n}
                  </span>
                ))}
              </span>
              <p className="whitespace-nowrap text-2xs leading-tight text-ink-muted sm:text-xs">
                <span className="block text-lg font-semibold text-ink">3</span>
                new uploads
              </p>
            </div>
          </div>
          <p className="rise mt-4 text-2xs text-ink-muted [--anim-delay:320ms]">Real Subbies screens, shown with example data.</p>
        </div>

        {/* The one focal object. It hangs over the bottom edge of the sky. */}
        <PauseOffscreen className="relative z-10 mx-auto -mb-20 mt-14 w-fit lg:-mb-28 lg:mt-0">
          {/* Slides, never fades: on a phone this is the page's largest element. */}
          <div className="line-up [--anim-delay:120ms] [--up:32px]">
            <Tilt>
              <Phone src={dashboardScreen} priority alt="The Subbies dashboard on a phone: 8 of 12 contractors approved, 3 pending, with expiring and expired documents flagged." />
            </Tilt>
          </div>
          <div aria-hidden className="lag absolute -left-7 top-[56%] [--lag:34px] sm:-left-24">
            <div className="pop-in [--anim-delay:550ms]">
              <div className="idle flex w-56 items-start gap-3 rounded-2xl bg-white p-3.5 shadow-lg">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tile-expiring text-attention">
                  <BellRing className="h-4.5 w-4.5" strokeWidth={2} />
                </span>
                <p className="text-[13px] leading-snug text-ink-muted">
                  <span className="block font-semibold text-ink">Expires in 6 days</span>
                  Northside Electrical, public liability
                </p>
              </div>
            </div>
          </div>
          <div aria-hidden className="lag absolute -right-7 top-[22%] [--lag:52px] sm:-right-20 xl:-right-[4.5rem] xl:top-[10%]">
            <div className="pop-in [--anim-delay:700ms]">
              <div className="idle rounded-2xl bg-white p-4 text-center shadow-lg [--idle-delay:-2s]">
                <Ring value={CLEARED / TOTAL} className="mx-auto h-[4.5rem] w-[4.5rem]">
                  <span className="text-base font-semibold">{Math.round((CLEARED / TOTAL) * 100)}%</span>
                </Ring>
                <p className="mt-2 text-[13px] leading-tight text-ink-muted">
                  <span className="block font-semibold text-ink">
                    {CLEARED} of {TOTAL}
                  </span>
                  approved
                </p>
              </div>
            </div>
          </div>
        </PauseOffscreen>

        <div className="on-sky hidden self-end pb-20 pl-2 xl:block">
          <Pitch />
        </div>
      </div>
    </section>
  );
}

function Pitch() {
  return (
    <>
      <p className="line-up mt-5 max-w-[34ch] text-base text-ink-muted [--anim-delay:160ms]">
        Subbies collects insurance, licences and workers comp from your contractors, then keeps after them when it&apos;s time to renew.
      </p>
      <div className="rise mt-7 flex flex-col items-stretch gap-3 [--anim-delay:220ms] min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center">
        <PrimaryLink href="/signup">Start free for {TRIAL_DAYS} days</PrimaryLink>
        <ButtonLink href="/pricing" variant="ghost" size="lg" className="rounded-full! text-ink!">
          See pricing
        </ButtonLink>
      </div>
    </>
  );
}

function PhonePanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="sky-panel relative flex h-[26rem] justify-center overflow-hidden rounded-[28px] pt-10 sm:h-[36rem] sm:rounded-[32px] sm:pt-16">
      <Tilt>{children}</Tilt>
    </div>
  );
}

/** A single-value ring with a round end. The number inside is the text. */
function Ring({ value, className = "", children }: { value: number; className?: string; children: React.ReactNode }) {
  const c = 2 * Math.PI * 42;
  return (
    <div className={`relative ${className}`}>
      <svg viewBox="0 0 100 100" aria-hidden className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" stroke="#e2e8f0" strokeWidth="9" />
        <circle cx="50" cy="50" r="42" fill="none" stroke="#2e9e4f" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${value * c} ${c}`} />
      </svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </div>
  );
}

function CompliancePanel() {
  return (
    <div className="sky-panel on-sky flex min-w-0 flex-1 flex-col rounded-[28px] p-6 sm:rounded-[32px] sm:p-10">
      <h3 className="text-lg">Compliance at a glance</h3>
      <p className="mt-1.5 max-w-[40ch] text-sm text-ink-muted">Every contractor counted once, by their most urgent status.</p>
      <p className="mt-8 flex items-baseline gap-2.5">
        <span className="text-[3.5rem] font-medium leading-none tracking-[-0.04em]">
          <CountUp to={CLEARED} />
        </span>
        <span className="text-sm text-ink-muted">of {TOTAL} approved</span>
      </p>
      <div aria-hidden className="mt-5 flex h-3 gap-1">
        {STATUS_MIX.map((s, i) => (
          <span key={s.label} className="overflow-hidden rounded-full" style={{ flexGrow: s.value, flexBasis: 0 }}>
            <span className="grow block h-full rounded-full" style={{ background: s.color, ["--i" as string]: i }} />
          </span>
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-2xs">
        {STATUS_MIX.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.value} {s.label.toLowerCase()}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-10">
        <p className="label-caps text-ink-muted">Cleared, by project</p>
        <ul className="mt-4 space-y-4">
          {BY_PROJECT.map((p, i) => (
            <li key={p.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-xs">
              <span className="truncate font-medium">{p.name}</span>
              <span className="tabular-nums text-ink-muted">
                {p.cleared} of {p.total}
              </span>
              <span aria-hidden className="col-span-2 h-2 overflow-hidden rounded-full bg-white/80">
                <span
                  className="grow block h-full rounded-full bg-[#2563eb]"
                  style={{ transform: `translateX(${(p.cleared / p.total) * 100 - 100}%)`, ["--i" as string]: i }}
                />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RegisterPanel() {
  return (
    <div className="sky-panel on-sky flex min-w-0 flex-1 flex-col rounded-[28px] p-6 sm:rounded-[32px] sm:p-10">
      <h3 className="text-lg">Nothing lapses quietly</h3>
      <p className="mt-1.5 max-w-[42ch] text-sm text-ink-muted">Each document has an expiry date, and the urgent ones come to the top.</p>
      <ul className="mt-8 divide-y divide-line rounded-[20px] bg-white px-4 shadow-sm sm:px-6">
        {REGISTER.map((r) => (
          <li key={r.name} className="py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 truncate text-sm font-semibold">{r.name}</p>
              <p className="shrink-0 text-xs tabular-nums">{r.when}</p>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-xs text-ink-muted">{r.doc}</p>
              <StatusBadge kind="requirement" status={r.state} size="sm" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Real plans, real prices (lib/billing/plans.ts). The middle one sits in a navy frame. */
function Pricing() {
  return (
    <section id="pricing" className="relative isolate scroll-mt-20 py-16 sm:py-24 lg:py-32">
      <div aria-hidden className="wash absolute inset-0 -z-10" />
      <div className={CONTAINER}>
        <InView className="mx-auto max-w-2xl text-center">
          <h2 className={H2}>
            One monthly price. <span className="sm:block">No per-contractor fees.</span>
          </h2>
          <p className="on-sky mt-5 text-base text-ink-muted">{TRIAL_DAYS} days free on every plan. Change or cancel any time.</p>
        </InView>
        <InView anim="stagger" className="mx-auto mt-14 grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-6 lg:grid-cols-3">
          {PLAN_IDS.map((id) => {
            const plan = PLANS[id];
            const top = plan.featured;
            const card = (
              <div className={`overflow-hidden bg-white ${top ? "rounded-[22px]" : "rounded-[24px] border border-line"}`}>
                <div className={`px-6 pb-7 sm:px-8 ${top ? "sky-panel on-sky pt-9" : "pt-8"}`}>
                  <h3 className="text-base">{plan.name}</h3>
                  <p className="mt-1.5 min-h-12 text-xs text-ink-muted">{plan.blurb}</p>
                  <p className="mt-6 flex items-baseline gap-1.5">
                    <span className="text-[2.75rem] font-medium leading-none tracking-[-0.04em]">A${plan.amount}</span>
                    <span className="text-xs text-ink-muted">a month</span>
                  </p>
                  <ButtonLink href="/signup" variant={top ? "primary" : "provider"} size="lg" className="mt-7 w-full rounded-full!">
                    Start free trial
                  </ButtonLink>
                </div>
                <div className={`px-6 pb-9 sm:px-8 ${top ? "pt-7" : "pt-1"}`}>
                  <p className="flex items-center gap-3 text-ink-muted">
                    <span className="label-caps">Features</span>
                    <span aria-hidden className="h-px flex-1 bg-line" />
                  </p>
                  <ul className={`mt-5 text-xs ${top ? "space-y-4" : "space-y-3.5"}`}>
                    {planHighlights(id).map((f) => (
                      <li key={f} className="flex items-start gap-3">
                        <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${top ? "bg-ink text-white" : "border border-line-strong text-ink-muted"}`}>
                          <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
            return top ? (
              <div key={id} className="order-first lg:order-none">
                <div className="rounded-[28px] bg-ink p-1.5 shadow-xl transition-transform duration-300 ease-out motion-safe:hover:scale-[1.02]">
                  <p className="py-3 text-center text-xs font-semibold text-white">{plan.tag}</p>
                  {card}
                </div>
              </div>
            ) : (
              <div key={id}>{card}</div>
            );
          })}
        </InView>
        <p className="mt-10 text-center">
          <a href="/pricing" className={buttonClasses("ghost", "lg", "rounded-full! text-ink!")}>
            Compare every feature
          </a>
        </p>
      </div>
    </section>
  );
}

/** No customer quotes exist yet, so none are shown: the founder's own words and three facts. */
function Trust() {
  return (
    <section className={`${CONTAINER} py-16 sm:py-24 lg:py-32`}>
      <InView className="max-w-2xl">
        <Eyebrow>Why Subbies</Eyebrow>
        <h2 className={`mt-4 ${H2}`}>No fuss, no lock-in.</h2>
      </InView>
      <InView anim="stagger" className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,1fr))]">
        <figure className="flex flex-col rounded-[20px] bg-surface-muted p-7 sm:p-8">
          <Quote aria-hidden className="h-16 w-16 fill-[#bfe2f5] text-[#bfe2f5] md:h-20 md:w-20" strokeWidth={1} />
          <blockquote className="mt-6 text-xl font-medium leading-snug tracking-[-0.02em]">
            &ldquo;Built by someone who&apos;s spent real afternoons chasing subcontractors for the same insurance certificate twice.&rdquo;
          </blockquote>
          <figcaption className="mt-auto pt-8 text-xs text-ink-muted">From the founder of Subbies</figcaption>
        </figure>
        {TRUST.map((t) => (
          <div key={t.title} className="flex flex-col overflow-hidden rounded-[20px] bg-surface-muted">
            {/* The picture is the top half of the card, edge to edge. */}
            <div aria-hidden className="sky-panel grid h-48 place-items-center md:h-56">
              {/* The folder is an open line, so filling it would cut across the corner. */}
              <t.icon className={`h-36 w-36 text-spark md:h-40 md:w-40 ${t.icon === FolderLock ? "" : "fill-white/70"}`} strokeWidth={0.7} />
            </div>
            <div className="p-7 sm:p-8">
              <h3 className="text-lg">
                {t.title}
                {t.note && <span aria-hidden>*</span>}
              </h3>
              <p className="mt-2 text-sm text-ink-muted">{t.body}</p>
            </div>
          </div>
        ))}
      </InView>
      <p className="mt-5 text-2xs text-ink-muted">
        * Where your data is held is set out in our{" "}
        <Link href="/privacy#data-location" className="font-medium text-ink underline underline-offset-2 hover:text-spark">
          Privacy Policy
        </Link>
        .
      </p>
    </section>
  );
}
