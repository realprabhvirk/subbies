"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { isInviteToken } from "@/lib/team/tokens";
import { cleanPastedToken } from "@/lib/input/token";
import { teamErrorMessage } from "@/lib/team/errors";
import { INVITE_COOKIE } from "@/lib/team/invite-cookie";

/**
 * Remembers an invite while someone signs up. If email confirmation sends
 * them back somewhere other than the invite (a confirmation link that lands
 * on the dashboard, say), the dashboard gate reads this and returns them to
 * /invite/[token] instead of offering to create a new company. HttpOnly,
 * one day, and the token is useless without the matching confirmed account.
 */
export async function rememberInvite(raw: string): Promise<void> {
  const token = cleanPastedToken(raw);
  if (!isInviteToken(token)) return;
  (await cookies()).set(INVITE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

/** Joins the company. The RPC checks hash, expiry, single use, email and seats. */
export async function acceptInvite(raw: string): Promise<{ ok: false; error: string }> {
  const token = cleanPastedToken(raw);
  if (!isInviteToken(token)) return { ok: false, error: "This invite link isn't valid. Ask for a new one." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_company_invite", { p_token: token });
  if (error) return { ok: false, error: teamErrorMessage(error) };
  (await cookies()).delete(INVITE_COOKIE);
  redirect("/dashboard");
}
