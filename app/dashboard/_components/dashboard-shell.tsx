"use client";

import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

import { SessionResume } from "./session-resume";
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  FileText,
  Settings,
  Menu,
  X,
  ArrowRight,
  Building2,
  type LucideIcon,
} from "lucide-react";

import { Logo } from "@/app/components/logo";
import { GlideThumb, useGlide, type Glide } from "@/app/components/glide";
import { Spinner } from "@/app/components/spinner";
import { Avatar, initialsOf } from "@/app/components/avatar";
import { SignOutButton } from "./sign-out-button";
import type { TeamRole } from "@/lib/team/roles";
import { RoleProvider } from "./role-context";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

/**
 * Only routes that actually exist. The dashboard mockup showed extra rails
 * (Documents, Reminders, Reports) that have no pages behind them — shipping
 * those as nav items would just be five links to a 404.
 */
const MAIN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/contractors", label: "Contractors", icon: Users },
  { href: "/dashboard/projects", label: "Projects", icon: FolderKanban },
  { href: "/dashboard/document-types", label: "Document types", icon: FileText },
];

const ACCOUNT_NAV: NavItem[] = [
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname.startsWith(item.href);
}

function NavIcon({ Icon }: { Icon: LucideIcon }) {
  const { pending } = useLinkStatus();
  return pending ? (
    <Spinner className="h-6 w-6" />
  ) : (
    <Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden />
  );
}

function NavLink({
  item,
  active,
  current,
  glide,
  onNavigate,
}: {
  item: NavItem;
  /** The glass thumb is on this item (a click moves it before the route changes). */
  active: boolean;
  /** This is the page you're on. */
  current: boolean;
  glide: Glide;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={item.href}
      ref={glide.ref(item.href)}
      onClick={() => {
        glide.select(item.href);
        onNavigate?.();
      }}
      aria-current={current ? "page" : undefined}
      // A frosted glass thumb glides under the selected item (GlideThumb in
      // the nav). 56px tall so it is an easy target at arm's length.
      className={`relative z-10 flex h-14 items-center gap-3.5 rounded-md px-4 text-nav font-semibold transition-colors duration-300 ${
        active ? "text-white" : "text-sidebar-ink-muted hover:text-sidebar-ink"
      }`}
    >
      <NavIcon Icon={item.icon} />
      {item.label}
    </Link>
  );
}

function trialDaysLeft(iso: string): number {
  return Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000),
  );
}

export function DashboardShell({
  companyName,
  userEmail,
  notificationsSlot,
  trialEndsAt,
  planName,
  role = "owner",
  children,
}: {
  companyName: string;
  userEmail: string | null;
  /** Server-rendered bell, streamed in its own Suspense boundary. */
  notificationsSlot: React.ReactNode;
  /** Set only while the company is inside its plan's free trial. */
  trialEndsAt: string | null;
  planName: string | null;
  /** Hides what the role can't use; the server enforces it regardless. */
  role?: TeamRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const daysLeft = trialEndsAt ? trialDaysLeft(trialEndsAt) : null;
  // Members can't change document types, so the page isn't in their nav.
  const mainNav = role === "member" ? MAIN_NAV.filter((i) => i.href !== "/dashboard/document-types") : MAIN_NAV;
  const section = [...mainNav, ...ACCOUNT_NAV].find((item) =>
    isActive(pathname, item),
  );
  // Two glides: the rail and the mobile drawer are separate DOM trees.
  const railGlide = useGlide(section?.href ?? null);
  const drawerGlide = useGlide(mobileOpen ? (section?.href ?? null) : null);

  /**
   * One sidebar body, rendered twice — fixed rail on desktop, drawer on
   * mobile. Same markup and same tokens both times, so the rail can't drift
   * from the drawer as either one gets edited.
   */
  const sidebarBody = (glide: Glide, onNavigate?: () => void) => (
    <>
      <nav aria-label="Main" className="relative flex-1 overflow-y-auto px-4 py-5">
        <GlideThumb glide={glide} variant="dark" />
        <div className="flex flex-col gap-1.5">
          {mainNav.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={glide.selected === item.href}
              current={isActive(pathname, item)}
              glide={glide}
              onNavigate={onNavigate}
            />
          ))}
        </div>

        <div className="my-5 border-t border-sidebar-border" />

        <div className="flex flex-col gap-1.5">
          {ACCOUNT_NAV.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={glide.selected === item.href}
              current={isActive(pathname, item)}
              glide={glide}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </nav>

      <div className="shrink-0 border-t border-sidebar-border p-4">
        <div className="flex items-center gap-3 px-1 pb-3 pt-1">
          <Avatar name={companyName} tone="navy" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-sidebar-ink">
              {companyName}
            </p>
            {userEmail && (
              <p className="truncate text-xs text-sidebar-ink-muted">
                {userEmail}
              </p>
            )}
          </div>
        </div>
        <SignOutButton variant="sidebar" />
      </div>
    </>
  );

  /**
   * The trial strip. A trial is not a problem, so it sits calm and neutral —
   * plan, countdown, link — and only takes the attention colour on the last
   * day, when the card is about to be charged.
   */
  // The trial strip links to billing, which is the owner's alone.
  const trialStrip =
    role === "owner" && trialEndsAt && daysLeft !== null ? (
      <Link
        href="/dashboard/settings?tab=billing"
        className={`group flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 border-b px-4 py-2 text-xs transition-colors sm:text-sm lg:justify-start lg:px-8 ${
          daysLeft === 0
            ? "border-attention-line bg-attention-bg text-attention"
            : "border-line bg-surface-muted text-ink-muted hover:text-ink"
        }`}
      >
        <span>
          <span className="font-semibold">
            {planName ? `${planName} trial` : "Free trial"}
          </span>
          <span aria-hidden className="mx-2 opacity-50">
            /
          </span>
          {daysLeft === 0
            ? "Ends today: your card is charged next"
            : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-brand group-hover:underline">
          Manage billing
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
        </span>
      </Link>
    ) : null;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[var(--sidebar-width)_1fr]">
      {/* Desktop rail */}
      <aside
        data-surface="sidebar"
        className="hidden bg-sidebar-bg lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col"
      >
        <div className="flex h-(--header-height) shrink-0 items-center border-b border-sidebar-border px-6">
          <Link href="/dashboard" aria-label="Subbies home" className="rounded-md">
            <Logo tone="inverse" height={36} priority />
          </Link>
        </div>
        {sidebarBody(railGlide)}
      </aside>

      {/* Mobile header */}
      <header
        data-surface="sidebar"
        className="sticky top-0 z-30 flex h-16 items-center justify-between bg-sidebar-bg pl-5 pr-2 lg:hidden"
      >
        <Link href="/dashboard" aria-label="Subbies home" className="rounded-md">
          <Logo tone="inverse" height={30} priority />
        </Link>
        <div className="flex items-center text-sidebar-ink-muted">
          {notificationsSlot}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex h-12 w-12 items-center justify-center rounded-md text-sidebar-ink-muted transition-colors hover:bg-sidebar-bg-elevated hover:text-sidebar-ink"
            aria-label="Open menu"
          >
            <Menu className="h-6 w-6" strokeWidth={2} />
          </button>
        </div>
      </header>

      {/* Mobile drawer — the same rail, same tokens */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="dialog-backdrop absolute inset-0 bg-warm-900/40 backdrop-blur-[6px]"
            onClick={() => setMobileOpen(false)}
          />
          <div
            data-surface="sidebar"
            className="drawer-panel absolute inset-y-0 left-0 flex w-(--sidebar-width) max-w-[88%] flex-col bg-sidebar-bg shadow-xl"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border pl-6 pr-2">
              <Logo tone="inverse" height={32} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="flex h-12 w-12 items-center justify-center rounded-md text-sidebar-ink-muted transition-colors hover:bg-sidebar-bg-elevated hover:text-sidebar-ink"
                aria-label="Close menu"
              >
                <X className="h-6 w-6" strokeWidth={2} />
              </button>
            </div>
            {sidebarBody(drawerGlide, () => window.setTimeout(() => setMobileOpen(false), 280))}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        {/* Desktop top bar: where you are (company / section), then the
            bell, the company chip (a link to Settings, no dropdown) and the
            avatar. No search field and no company switcher: the app has
            neither feature, and a control that does nothing is worse than
            no control. */}
        <header className="glass-header sticky top-0 z-20 hidden h-(--header-height) items-center justify-between gap-4 border-b border-line/70 px-8 text-ink-muted lg:flex">
          <p className="flex min-w-0 items-center gap-2.5 text-sm">
            <span className="truncate font-medium text-ink-muted">{companyName}</span>
            {section && (
              <>
                <span aria-hidden className="text-line-strong">
                  /
                </span>
                <span className="font-semibold text-ink">{section.label}</span>
              </>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-3 text-ink-muted">
            {notificationsSlot}
            <Link
              href="/dashboard/settings"
              className="glass-bar flex h-12 max-w-72 items-center gap-2.5 rounded-full px-5 text-sm font-semibold text-ink transition-transform duration-[var(--duration-base)] hover:-translate-y-px"
            >
              <Building2 className="h-5 w-5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden />
              <span className="truncate">{companyName}</span>
            </Link>
            <span
              role="img"
              aria-label={`Signed in as ${companyName}`}
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand font-display text-xs font-semibold text-white"
            >
              {initialsOf(companyName)}
            </span>
          </div>
        </header>

        {trialStrip}

        <main className="mx-auto w-full max-w-(--content-max-width) flex-1 overflow-x-clip px-(--page-padding) pb-16 pt-8 lg:pt-10">
          <SessionResume />
          <RoleProvider role={role}>{children}</RoleProvider>
        </main>
      </div>
    </div>
  );
}
