"use server";

import { requireUser, getCompanyContext } from "@/lib/supabase/dal";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/billing/stripe";
import { getEntitlement } from "@/lib/billing/entitlements";
import { hasUsedTrial, recordUsedTrial, isTrialLedgerReachable } from "@/lib/billing/trial-eligibility";
import { deleteAllCompanyDocuments, deleteAllCompanyPhotos } from "@/lib/storage";
import {
  requestDeletionCode,
  verifyDeletionCode,
  type DeletionCodeCheck,
} from "@/lib/auth/deletion-codes";
import { cleanDeletionCode } from "@/lib/auth/deletion-code-logic";
import { sendAccountDeletionCodeEmail } from "@/lib/email/account-deletion";
import { normalizeEmail, trialLedgerKey } from "@/lib/auth/normalize-email";
import { checkRateLimit, RATE_LIMITS, TOO_MANY_REQUESTS_MESSAGE } from "@/lib/rate-limit";

export interface RequestCodeState {
  ok: boolean;
  error?: string;
}

export async function requestAccountDeletionCode(): Promise<RequestCodeState> {
  const user = await requireUser();
  if (!user.email) {
    return { ok: false, error: "Your account has no email on file. Contact support." };
  }
  if (!(await checkRateLimit(RATE_LIMITS.deletionCodeRequest, user.id))) {
    return { ok: false, error: TOO_MANY_REQUESTS_MESSAGE };
  }

  const result = await requestDeletionCode(user.id);
  if (!result.ok) {
    return {
      ok: false,
      error: `Please wait ${result.retryAfterSeconds}s before requesting another code.`,
    };
  }

  const sent = await sendAccountDeletionCodeEmail({
    to: user.email,
    code: result.code,
    expiresInMinutes: 10,
  });
  if (!sent.ok) {
    console.error("requestAccountDeletionCode: email send failed", sent);
    return { ok: false, error: "Couldn't send the code. Try again in a moment." };
  }

  return { ok: true };
}

export interface CodeCheckState {
  ok: boolean;
  error?: string;
}

const CODE_ERROR_MESSAGE: Record<
  Extract<DeletionCodeCheck, { ok: false }>["reason"],
  string
> = {
  no_code: "Request a code first.",
  expired: "That code has expired. Request a new one.",
  too_many_attempts: "Too many wrong attempts. Request a new code.",
  incorrect: "That code isn't right. Check your email and try again.",
};

/**
 * Checks a submitted code WITHOUT deleting anything. This is what gates
 * moving from the code-entry screen to the consent screen (warning text +
 * required checkbox) — the actual deletion only happens after that consent
 * step, via confirmAccountDeletion below, which re-checks the code itself
 * rather than trusting that this call already happened.
 */
export async function verifyAccountDeletionCode(code: string): Promise<CodeCheckState> {
  const user = await requireUser();
  if (!(await checkRateLimit(RATE_LIMITS.deletionCodeCheck, user.id))) {
    return { ok: false, error: TOO_MANY_REQUESTS_MESSAGE };
  }
  const check = await verifyDeletionCode(user.id, cleanDeletionCode(code));
  if (!check.ok) {
    return { ok: false, error: CODE_ERROR_MESSAGE[check.reason] };
  }
  return { ok: true };
}

export interface ConfirmDeletionState {
  ok: boolean;
  error?: string;
}

/**
 * Confirms a deletion code and, if the user has explicitly acknowledged the
 * consequences, deletes the account.
 *
 * `consentAcknowledged` mirrors the required checkbox on the confirmation
 * screen ("I understand my data and billing will be permanently deleted...")
 * — checked here server-side too, not just disabled client-side, because a
 * disabled button is a UI nicety, not a guarantee. The code itself is
 * re-verified from scratch rather than trusting that verifyAccountDeletionCode
 * already ran: this function is reachable directly, and the one thing that
 * must never be true is "the account got deleted without a correct code."
 *
 * Ordering from here is deliberate and matters:
 *   1. Stripe cancellation — has to actually succeed (or already be gone)
 *      before anything else moves. The one step that can't be undone from
 *      our side if it's skipped.
 *   2. Record the trial ledger, then 3. delete the auth user: kept adjacent
 *      and paired with a rollback, since these are the two steps closest to
 *      "point of no return."
 *   4. Wipe stored documents last (L7), so a failed delete never leaves a
 *      live account with its files already gone.
 */
export async function confirmAccountDeletion(
  code: string,
  consentAcknowledged: boolean,
): Promise<ConfirmDeletionState> {
  const user = await requireUser();
  if (!user.email) {
    return { ok: false, error: "Your account has no email on file. Contact support." };
  }

  if (!consentAcknowledged) {
    return {
      ok: false,
      error: "You need to confirm you understand this before continuing.",
    };
  }

  if (!(await checkRateLimit(RATE_LIMITS.deletionCodeCheck, user.id))) {
    return { ok: false, error: TOO_MANY_REQUESTS_MESSAGE };
  }
  const check = await verifyDeletionCode(user.id, cleanDeletionCode(code));
  if (!check.ok) {
    return { ok: false, error: CODE_ERROR_MESSAGE[check.reason] };
  }

  // Phase 5: a manager or member deleting their account removes only
  // themselves. Their auth user goes, which cascades their membership row;
  // the company, its billing and its files belong to the owner and are left
  // exactly as they are. (Before this branch, the owner-only path below
  // would have cancelled the company's subscription and wiped its files.)
  const context = await getCompanyContext();
  if (context && context.role !== "owner") {
    const { error: memberDeleteError } = await createAdminClient().auth.admin.deleteUser(user.id);
    if (memberDeleteError) {
      console.error("confirmAccountDeletion: member deleteUser failed", memberDeleteError);
      return { ok: false, error: "Couldn't delete your account. Try again, or contact support." };
    }
    return { ok: true };
  }

  // 0. Preflight (owner, or an account with no company). Step 3 below writes the trial ledger, and step 1 cancels
  //    billing irreversibly — so if the ledger is unreachable (most likely a
  //    migration never run), find that out now, while nothing has been
  //    touched, instead of after the subscription is already cancelled. That
  //    ordering is what stops a broken ledger from leaving someone cancelled
  //    but not deleted.
  if (!(await isTrialLedgerReachable())) {
    console.error(
      "confirmAccountDeletion: aborting before any irreversible step — trial ledger unreachable",
    );
    return {
      ok: false,
      error:
        "Account deletion isn't available right now. Nothing was changed or cancelled. Contact support.",
    };
  }

  const company = context?.company ?? null;
  const admin = createAdminClient();

  // 1. Cancel billing immediately (not cancel-at-period-end) and confirm it
  //    actually happened before touching anything else.
  if (company) {
    const entitlement = await getEntitlement(company.id);
    if (entitlement.stripeSubscriptionId) {
      const stripe = getStripe();
      if (!stripe) {
        return {
          ok: false,
          error: "Billing isn't configured right now. Try again later or contact support.",
        };
      }
      try {
        await stripe.subscriptions.cancel(entitlement.stripeSubscriptionId);
      } catch (err) {
        const stripeErr = err as { code?: string };
        if (stripeErr.code !== "resource_missing") {
          console.error("confirmAccountDeletion: Stripe cancellation failed", err);
          return {
            ok: false,
            error:
              "Couldn't cancel your subscription, so nothing was deleted. Try again, or contact support if this keeps happening.",
          };
        }
        // resource_missing: Stripe already has no subscription to cancel
        // (e.g. cancelled some other way already) — nothing left to do here.
      }
    }
  }

  // 2. Record the trial ledger before touching the auth user. If step 4
  //    fails, this one insert is rolled back below (best-effort) — there is
  //    no way to roll back step 1's Stripe cancellation, which is exactly
  //    why that one runs first and is allowed to hard-stop the whole flow
  //    while this one doesn't.
  const normalizedEmail = normalizeEmail(user.email);
  // Remembered so the undo below never removes a ledger row that was already
  // there from an earlier deletion (that would hand the email a fresh trial).
  const alreadyInLedger = await hasUsedTrial(normalizedEmail);
  try {
    await recordUsedTrial(normalizedEmail);
  } catch (err) {
    console.error("confirmAccountDeletion: failed to record trial ledger", err);
    return { ok: false, error: "Something went wrong. Try again, or contact support." };
  }

  // 3. Delete the auth user. This cascades (0008 + 0010 migrations) to the
  //    company row and everything under it — document types, contractors,
  //    contractor tokens, documents, projects, subscriptions, notifications
  //    — and to auth.sessions, which is what actually invalidates every
  //    session on every device. There is no separate revoke-all-sessions
  //    call; the cascade delete of the sessions table is what does it.
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error("confirmAccountDeletion: deleteUser failed", deleteError);
    // Best-effort undo of step 2 so this email isn't wrongly flagged as
    // trial-used for an account that, from the user's side, still exists.
    // Billing is already cancelled at this point and that part doesn't get
    // undone — the safe direction on failure is "not billed, not deleted"
    // rather than "billed and deleted" or "deleted and still billed."
    if (!alreadyInLedger) {
      await admin.from("used_trial_emails").delete().eq("email", trialLedgerKey(normalizedEmail));
    }
    return {
      ok: false,
      error:
        "Your subscription was cancelled but we couldn't finish deleting your account. Contact support. You won't be charged again.",
    };
  }

  // 4. Wipe stored documents, only now that the account is really gone (L7).
  //    This used to run before the auth user was deleted, so a failed
  //    deleteUser left a live account whose files had already been
  //    destroyed. Nothing in Postgres cascades Storage objects (storage has
  //    no FK to public.companies), so this has to happen in code. Best-effort:
  //    anything left behind is logged, and is unregistered once the rows
  //    have cascaded away, so the orphan upload sweep removes it.
  if (company) {
    // Jobsite photos too, straight away (they used to wait for the nightly
    // orphan sweep, so lingered up to a day). Best-effort, like documents.
    const photoResult = await deleteAllCompanyPhotos(company.id);
    if (photoResult.failedPaths.length > 0) {
      console.error("confirmAccountDeletion: some jobsite photos were not removed, the nightly sweep will catch them", {
        companyId: company.id,
        failed: photoResult.failedPaths.length,
      });
    }
    const storageResult = await deleteAllCompanyDocuments(company.id);
    if (storageResult.failedPaths.length > 0) {
      console.error(
        "confirmAccountDeletion: some stored documents were not removed, the orphan sweep will catch them",
        { companyId: company.id, failed: storageResult.failedPaths.length },
      );
    }
  }

  return { ok: true };
}
