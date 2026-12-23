import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { contractorLimitFor, pausedContractorIds } from "./contractor-pause";

/**
 * The company's paused contractors right now (see contractor-pause.ts).
 * Service role: callers have already resolved the company from the session
 * or a server-side lookup. Fails OPEN (nobody paused) on a read error, like
 * the other anti-abuse checks: a broken lookup must not stop a company
 * reaching its contractors.
 */
export async function getPausedContractorIds(companyId: string): Promise<Set<string>> {
  try {
    const admin = createAdminClient();
    const { data: sub } = await admin
      .from("subscriptions")
      .select("plan")
      .eq("company_id", companyId)
      .maybeSingle<{ plan: string | null }>();
    const limit = contractorLimitFor(sub?.plan);
    if (limit === null) return new Set();
    const { data, error } = await admin
      .from("contractors")
      .select("id, created_at, archived_at")
      .eq("company_id", companyId)
      .is("archived_at", null);
    if (error) {
      console.error("getPausedContractorIds: lookup failed, treating none as paused", { code: error.code });
      return new Set();
    }
    return pausedContractorIds((data ?? []) as { id: string; created_at: string; archived_at: string | null }[], limit);
  } catch (err) {
    console.error("getPausedContractorIds threw", { err: String(err) });
    return new Set();
  }
}

export async function isContractorPaused(companyId: string, contractorId: string): Promise<boolean> {
  return (await getPausedContractorIds(companyId)).has(contractorId);
}
