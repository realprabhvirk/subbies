import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeEmail, trialLedgerKey } from "@/lib/auth/normalize-email";
import {
  shouldSkipTrial,
  emailUsedTrialFromLookup,
} from "./trial-eligibility-policy";

export { shouldSkipTrial, emailUsedTrialFromLookup };

/**
 * Permanent ledger of normalized emails that have already consumed a free
 * trial — written once, on confirmed account deletion (see
 * app/dashboard/settings/deletion-actions.ts), and never cleared.
 *
 * Exists because the pre-existing loophole check in startCheckout
 * (`hadSubscriptionBefore`, keyed off the *company's* own subscription row)
 * only protects a company that still exists. Delete the account and its
 * company row is gone too, so that check alone would let the same person
 * sign up again under the same email and get a second free trial. This
 * table is keyed on the email instead, and survives the deletion.
 */

/** Has this email already consumed a trial under a now-deleted account? */
export async function hasUsedTrial(email: string): Promise<boolean> {
  const admin = createAdminClient();
  // Both keys: rows written before 0027 used normalizeEmail; new rows (and
  // 0027's backfill) use the stricter trialLedgerKey (Gmail dots etc.).
  const keys = [...new Set([normalizeEmail(email), trialLedgerKey(email)])];
  const { data: rows, error } = await admin
    .from("used_trial_emails")
    .select("email")
    .in("email", keys)
    .limit(1);
  const data = rows && rows.length > 0 ? rows[0] : null;

  if (error) {
    // Loud, because a broken ledger means the anti-abuse check is silently
    // not running — but it must NOT deny the trial to everyone. See
    // emailUsedTrialFromLookup for why this fails open rather than closed.
    // PGRST205 here means migration 0009 hasn't been run on this project.
    console.error("hasUsedTrial: lookup failed, allowing the trial", error);
  }

  return emailUsedTrialFromLookup({
    found: data !== null,
    lookupFailed: Boolean(error),
  });
}

/**
 * Cheap probe that the ledger table is actually reachable.
 *
 * Used as a preflight in the deletion flow specifically so a missing or
 * broken ledger is caught BEFORE the irreversible Stripe cancellation,
 * rather than after it — otherwise a failure to record the ledger leaves
 * someone with their subscription cancelled and their account still there.
 */
export async function isTrialLedgerReachable(): Promise<boolean> {
  const admin = createAdminClient();
  const { error } = await admin.from("used_trial_emails").select("email").limit(1);

  if (error) {
    console.error(
      "isTrialLedgerReachable: used_trial_emails is unreachable — has migration 0009 been run?",
      error,
    );
    return false;
  }
  return true;
}

/** Idempotent — safe to call even if this email is already recorded. */
export async function recordUsedTrial(email: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin
    .from("used_trial_emails")
    .upsert(
      { email: trialLedgerKey(email), deleted_at: new Date().toISOString() },
      { onConflict: "email" },
    );
  if (error) {
    console.error("recordUsedTrial: upsert failed", error);
    // Thrown rather than swallowed: confirmAccountDeletion treats a failure
    // to record this as fatal to the whole deletion, not just this ledger —
    // see the comment there for why.
    throw error;
  }
}
