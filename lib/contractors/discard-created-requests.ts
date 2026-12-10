import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Removes document request rows that THIS server call inserted a moment ago,
 * when the rest of the operation failed (an archive or a resend that couldn't
 * finish). Team members may not delete documents (migration 0025: delete is
 * owners and managers only), but this tidy-up is the server undoing its own
 * half-finished write, so it runs with the service role, held to:
 *  - the exact ids the caller just inserted (never ids from the browser),
 *  - that contractor, which must belong to that company,
 *  - rows still in "requested" with no file attached.
 */
export async function discardCreatedRequests(
  companyId: string,
  contractorId: string,
  ids: string[],
): Promise<boolean> {
  if (ids.length === 0) return true;
  const admin = createAdminClient();

  const { data: contractor } = await admin
    .from("contractors")
    .select("id")
    .eq("id", contractorId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!contractor) {
    console.error("discardCreatedRequests: contractor not in company", { companyId });
    return false;
  }

  const { error } = await admin
    .from("contractor_documents")
    .delete()
    .in("id", ids)
    .eq("contractor_id", contractorId)
    .eq("status", "requested")
    .is("file_url", null);
  if (error) {
    console.error("discardCreatedRequests: delete failed", { code: error.code, message: error.message });
    return false;
  }
  return true;
}
