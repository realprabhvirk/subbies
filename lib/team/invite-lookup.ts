import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { hashInviteToken } from "./tokens";

export interface InviteView {
  email: string;
  role: "manager" | "member";
  companyId: string;
  companyName: string;
  state: "open" | "expired" | "revoked" | "accepted";
}

/**
 * Reads the invite with the service role (the invitee isn't a member yet), by
 * the hash of the token in the URL. Shows only what the email already said:
 * the company, the invited address and the role.
 */
export async function loadInviteByToken(token: string): Promise<InviteView | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("company_invites")
    .select("email, role, company_id, expires_at, accepted_at, revoked_at, companies(name)")
    .eq("token_hash", hashInviteToken(token))
    .maybeSingle<{
      email: string;
      role: string;
      company_id: string;
      expires_at: string;
      accepted_at: string | null;
      revoked_at: string | null;
      companies: { name: string } | { name: string }[] | null;
    }>();
  if (error) console.error("invite page: lookup failed", { code: error.code });
  if (!data) return null;
  const company = Array.isArray(data.companies) ? data.companies[0] : data.companies;
  return {
    email: data.email,
    role: data.role === "manager" ? "manager" : "member",
    companyId: data.company_id,
    companyName: company?.name ?? "your team",
    state: data.accepted_at ? "accepted" : data.revoked_at ? "revoked" : new Date(data.expires_at) <= new Date() ? "expired" : "open",
  };
}

