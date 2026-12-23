import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/dal";
import { getSubscriptionRow } from "@/lib/billing/entitlements";
import { projectsForContractor, syncProjectStatusesAsServer } from "./status-sync";

/**
 * After something changed a contractor's documents or assignments: re-check
 * their standing on every open project they're on and record real changes.
 *
 * The inputs are read through the signed-in user's RLS-scoped client, and
 * the ledger is written by the service role for the caller's own company
 * (the company id comes from the server action's access check). Never throws.
 */
export async function syncAfterContractorChange(companyId: string, contractorId: string): Promise<void> {
  try {
    const supabase = await createClient();
    const sub = await getSubscriptionRow(companyId);
    const projects = await projectsForContractor(supabase, contractorId, sub?.plan ?? null);
    const actorId = (await getUser())?.id ?? null;
    await syncProjectStatusesAsServer(createAdminClient(), companyId, projects, contractorId, { read: supabase, actorId });
  } catch (err) {
    console.error("syncAfterContractorChange threw", { err: String(err) });
  }
}

/** After a project's requirements or assignments changed: every contractor on it. */
export async function syncAfterProjectChange(companyId: string, projectId: string): Promise<void> {
  try {
    const supabase = await createClient();
    const sub = await getSubscriptionRow(companyId);
    const actorId = (await getUser())?.id ?? null;
    await syncProjectStatusesAsServer(createAdminClient(), companyId, [{ id: projectId, plan: sub?.plan ?? null }], undefined, {
      read: supabase,
      actorId,
    });
  } catch (err) {
    console.error("syncAfterProjectChange threw", { err: String(err) });
  }
}
