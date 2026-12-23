import { Suspense } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";

import { requireUser, getCompanyContext } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { companyNameFromMetadata } from "@/lib/auth/signup-logic";
import { getEntitlement } from "@/lib/billing/entitlements";
import { Logo } from "@/app/components/logo";
import { SignOutButton } from "./sign-out-button";
import { DashboardShell } from "./dashboard-shell";
import { NotificationsSlot, NotificationsBellFallback } from "./notifications-slot";
import { SoftLock } from "./soft-lock";
import { AccountSetupForm } from "./account-setup-form";
import { SeatPaused } from "./seat-paused";
import { getSeatPause } from "@/lib/team/seat-pause";
import { INVITE_COOKIE } from "@/lib/team/invite-cookie";
import { isInviteToken } from "@/lib/team/tokens";
import { loadInviteByToken } from "@/lib/team/invite-lookup";

/**
 * The actual auth/company/entitlement gate — moved out of layout.tsx and
 * into its own async component specifically so layout.tsx can wrap it in a
 * <Suspense> boundary. Per Next's own docs (file-conventions/loading.md,
 * "Good to know"): a layout that reads uncached/runtime data — this one
 * calls requireUser() and getCompany(), both backed by cookies — blocks
 * navigation entirely and loading.tsx cannot show a fallback for it, because
 * loading.tsx's implicit Suspense boundary wraps page.js and nested
 * layout.js, but never the same-segment layout.js doing the blocking work.
 * That's the actual cause of "sidebar highlights, content doesn't, for
 * seconds" — every dashboard route shares this layout, so every single
 * sidebar click paid for this same unavoidable round trip with zero visual
 * feedback while it ran.
 *
 * This doesn't remove that round trip — it's a real access check (company
 * existence, onboarding completion, entitlement/soft-lock) that has to be
 * re-evaluated on every navigation for correctness: a subscription that
 * lapses mid-session must lock the very next click, not whenever some
 * client-side cache happens to expire. That rules out the tab-switch fix's
 * "fetch once, keep in state" approach here — the fix is purely about
 * making the wait visible, not skipping it.
 */
export async function DashboardGate({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const context = await getCompanyContext();
  const company = context?.company ?? null;

  if (!company) {
    // 0027: a team member over the plan's seat limit resolves to no company.
    // Say so, rather than offering to set up a new company.
    const paused = await getSeatPause();
    if (paused) return <SeatPaused companyName={paused.companyName} seatLimit={paused.seatLimit} />;

    // Phase 5: someone who signed up through a team invite has no company of
    // their own. Send them back to the invite rather than offering to start
    // a new company (which would stop them joining the team).
    const pendingInvite = (await cookies()).get(INVITE_COOKIE)?.value;
    if (isInviteToken(pendingInvite) && (await loadInviteByToken(pendingInvite))?.state === "open") {
      redirect(`/invite/${pendingInvite}`);
    }

    // A login with no company: signup couldn't create the row (email
    // confirmation on, a transient failure, or an older stuck account). The
    // name they typed at signup is in their user metadata — read it here to
    // prefill, via a verified getUser() call. Only paid on this one broken
    // path, never on a normal dashboard render.
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const defaultName = companyNameFromMetadata(data.user?.user_metadata?.company_name);

    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <Logo className="mb-8" />
          <div className="rounded-card border border-line bg-surface p-6 sm:p-8">
          <h1 className="text-2xl">Finish setting up your account</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Your login is ready. Confirm your company name to finish setting up
            and get to your dashboard.
          </p>
          <AccountSetupForm defaultName={defaultName} />
          </div>
          <div className="mt-6">
            <SignOutButton variant="inline" />
          </div>
        </div>
      </main>
    );
  }

  const entitlement = await getEntitlement(company.id);
  const role = context!.role;

  // First-time forced plan-selection gate. Only the owner can choose a plan;
  // anyone else waits on the lock screen until they do.
  if (entitlement.needsOnboarding && role === "owner") redirect("/onboarding");

  // Trial ended without payment / plan lapsed — block the dashboard entirely.
  if (entitlement.softLocked || entitlement.needsOnboarding) {
    return <SoftLock canChoosePlan={role === "owner"} companyName={company.name} />;
  }

  return (
    <DashboardShell
      companyName={company.name}
      userEmail={user.email}
      notificationsSlot={
        <Suspense fallback={<NotificationsBellFallback />}>
          <NotificationsSlot />
        </Suspense>
      }
      trialEndsAt={entitlement.trialEndsAt}
      planName={entitlement.planName}
      role={role}
    >
      {children}
    </DashboardShell>
  );
}
