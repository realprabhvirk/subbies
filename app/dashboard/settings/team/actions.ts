"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/billing/require-active";
import { getAppUrl } from "@/lib/app-url";
import { checkRateLimit, RATE_LIMITS, TOO_MANY_REQUESTS_MESSAGE } from "@/lib/rate-limit";
import { claimCompanyEmailSend, DAILY_LIMIT_MESSAGE } from "@/lib/email/send-cap";
import { sendTeamInviteEmail } from "@/lib/email/team";
import { newInviteToken } from "@/lib/team/tokens";
import { teamErrorMessage } from "@/lib/team/errors";
import { isAssignableRole } from "@/lib/team/roles";
import { isEmailShaped } from "@/lib/security/email-shape";
import { cleanEmailInput } from "@/lib/input/email";

/*
 * Team management (Phase 5). Every action is owner-or-manager on the server
 * (requireManager) and again in SQL: the RPCs in 0024 check the caller's role,
 * the seat limit (under the per-company lock) and that the target belongs to
 * the caller's company.
 */

export type TeamResult = { ok: true; notice?: string } | { ok: false; error: string };

const TEAM_PATH = "/dashboard/settings/team";
const EMAIL_FAILED =
  "The invite was saved but the email didn't send. Use Resend to try again.";

async function emailInvite(
  companyName: string,
  inviterEmail: string | null,
  to: string,
  role: "manager" | "member",
  token: string,
  companyId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const slot = await claimCompanyEmailSend(companyId, "team_invite");
  if (!slot.ok) return { ok: false, error: DAILY_LIMIT_MESSAGE };
  const inviteUrl = `${await getAppUrl()}/invite/${token}`;
  const sent = await sendTeamInviteEmail({ to, companyName, inviterEmail, role, inviteUrl, replyTo: inviterEmail });
  if (!sent.ok) {
    await slot.release();
    return { ok: false, error: EMAIL_FAILED };
  }
  return { ok: true };
}

export async function inviteTeamMember(email: string, role: string): Promise<TeamResult> {
  const access = await requireManager();
  if (!access.ok) return { ok: false, error: access.error };
  if (!isAssignableRole(role)) return { ok: false, error: "Choose Manager or Member." };
  // Pasted forms ("Jo <jo@x.com>", "mailto:…") unwrapped first; the +tag and
  // everything else kept exactly, so the invite goes where it was asked to.
  const address = typeof email === "string" ? cleanEmailInput(email).slice(0, 320) : "";
  if (!isEmailShaped(address)) return { ok: false, error: "Enter a valid email address." };
  if (!(await checkRateLimit(RATE_LIMITS.teamInvite, access.company.id))) return { ok: false, error: TOO_MANY_REQUESTS_MESSAGE };

  const { token, hash } = newInviteToken();
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_company_invite", { p_email: address, p_role: role, p_token_hash: hash });
  if (error) return { ok: false, error: teamErrorMessage(error) };

  revalidatePath(TEAM_PATH);
  const mailed = await emailInvite(access.company.name, access.user?.email ?? null, address, role, token, access.company.id);
  if (!mailed.ok) return { ok: true, notice: mailed.error };
  return { ok: true, notice: `Invite sent to ${address}.` };
}

export async function resendTeamInvite(inviteId: string): Promise<TeamResult> {
  const access = await requireManager();
  if (!access.ok) return { ok: false, error: access.error };
  if (!(await checkRateLimit(RATE_LIMITS.teamInvite, access.company.id))) return { ok: false, error: TOO_MANY_REQUESTS_MESSAGE };

  const { token, hash } = newInviteToken();
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("resend_company_invite", { p_invite_id: inviteId, p_token_hash: hash })
    .maybeSingle<{ email: string; role: string }>();
  if (error || !data) return { ok: false, error: teamErrorMessage(error) };

  revalidatePath(TEAM_PATH);
  const role = data.role === "manager" ? "manager" : "member";
  const mailed = await emailInvite(access.company.name, access.user?.email ?? null, data.email, role, token, access.company.id);
  if (!mailed.ok) return { ok: false, error: mailed.error };
  return { ok: true, notice: `Invite resent to ${data.email}.` };
}

export async function revokeTeamInvite(inviteId: string): Promise<TeamResult> {
  const access = await requireManager();
  if (!access.ok) return { ok: false, error: access.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_company_invite", { p_invite_id: inviteId });
  if (error) return { ok: false, error: teamErrorMessage(error) };
  revalidatePath(TEAM_PATH);
  return { ok: true };
}

export async function removeTeamMember(memberId: string): Promise<TeamResult> {
  const access = await requireManager();
  if (!access.ok) return { ok: false, error: access.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_company_member", { p_member_id: memberId });
  if (error) return { ok: false, error: teamErrorMessage(error) };
  revalidatePath(TEAM_PATH);
  return { ok: true };
}

export async function changeTeamMemberRole(memberId: string, role: string): Promise<TeamResult> {
  const access = await requireManager();
  if (!access.ok) return { ok: false, error: access.error };
  if (!isAssignableRole(role)) return { ok: false, error: "Choose Manager or Member." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_member_role", { p_member_id: memberId, p_role: role });
  if (error) return { ok: false, error: teamErrorMessage(error) };
  revalidatePath(TEAM_PATH);
  return { ok: true };
}
