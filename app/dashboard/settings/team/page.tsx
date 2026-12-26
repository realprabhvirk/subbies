import type { Metadata } from "next";

import { PageHeader } from "@/app/components/page-header";
import { Card } from "@/app/components/card";
import { UpgradePrompt } from "@/app/components/upgrade-prompt";
import { createClient } from "@/lib/supabase/server";
import { getCompanyContext, getUser } from "@/lib/supabase/dal";
import { getEntitlement } from "@/lib/billing/entitlements";
import { can, featureError, limitFor } from "@/lib/billing/plans";
import { canManage, isTeamRole, type TeamRole } from "@/lib/team/roles";
import { seatUsage } from "@/lib/team/seats";
import { TeamManager, type TeamInviteView, type TeamMemberView } from "./_components/team-manager";

export const metadata: Metadata = { title: "Team" };

const BACK = { href: "/dashboard/settings", label: "Settings" };

/**
 * /dashboard/settings/team (Phase 5): members, pending invites and seats.
 * Owners and managers only; the RPCs it calls check that again in SQL.
 */
export default async function TeamPage() {
  const [context, user] = await Promise.all([getCompanyContext(), getUser()]);
  if (!context) return null;
  const { company, role } = context;

  if (!canManage(role)) {
    return (
      <div className="space-y-6">
        <PageHeader title="Team" back={BACK} />
        <Card className="max-w-2xl">
          <p className="text-sm text-ink-muted">
            Only the owner or a manager can manage the team. Ask them if you need someone added or removed.
          </p>
        </Card>
      </div>
    );
  }

  const entitlement = await getEntitlement(company.id);
  // The lock screen covers this page, but doesn't stop it being sent (see page-access.ts).
  if (!entitlement.hasAccess || entitlement.needsOnboarding) return null;
  const plan = entitlement.plan;
  const included = can(plan, "team");
  const limit = limitFor(plan, "seats") ?? 1;

  const supabase = await createClient();
  const [membersResult, invitesResult] = await Promise.all([
    supabase.rpc("list_company_members"),
    supabase
      .from("company_invites")
      .select("id, email, role, expires_at, accepted_at, revoked_at, created_at")
      .is("accepted_at", null)
      .is("revoked_at", null)
      .order("created_at", { ascending: true }),
  ]);
  if (membersResult.error) console.error("team page: list_company_members failed", { code: membersResult.error.code });
  if (invitesResult.error) console.error("team page: invites failed", { code: invitesResult.error.code });

  type MemberRow = { member_id: string; user_id: string; email: string | null; role: string; created_at: string; has_seat?: boolean };
  type InviteRow = { id: string; email: string; role: string; expires_at: string; accepted_at: null; revoked_at: null; created_at: string };
  const memberRows = (membersResult.data ?? []) as MemberRow[];
  const inviteRows = (invitesResult.data ?? []) as InviteRow[];

  const members: TeamMemberView[] = memberRows.map((m) => ({
    id: m.member_id,
    email: m.email ?? "Unknown",
    role: (isTeamRole(m.role) ? m.role : "member") as TeamRole,
    isYou: m.user_id === user?.id,
    // Before 0027 the column doesn't exist: nobody reads as paused.
    paused: m.has_seat === false,
  }));
  const now = new Date();
  const invites: TeamInviteView[] = inviteRows.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role === "manager" ? "manager" : "member",
    expiresAt: i.expires_at,
    expired: new Date(i.expires_at) <= now,
  }));
  const seats = seatUsage(members.length, inviteRows, limit, now);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        back={BACK}
        description="Invite the people who work with you. Everyone signs in with their own account."
      />
      {!included && <UpgradePrompt error={featureError(plan, "team")!} />}
      <TeamManager
        members={members}
        invites={invites}
        seats={seats}
        included={included}
        viewerRole={role}
      />
    </div>
  );
}
