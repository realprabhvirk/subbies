"use server";

import { requireUser, getCompanyContext } from "@/lib/supabase/dal";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/billing/stripe";
import { getEntitlement } from "@/lib/billing/entitlements";
import { endNow, resumeRenewal, stopRenewal, type Renewal } from "@/lib/billing/closing-subscription";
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
 *   1. Stop the subscription renewing. Has to succeed (or already be ended)
 *      before anything else moves, and can be undone.
 *   2. Record the trial ledger. Can be undone.
 *   3. Delete the auth user, and the company with it. The point of no return:
 *      if it fails, 1 and 2 are undone and the account is as it was.
 *   4. Cancel the subscription for good, only now that the account is gone.
 *   5. Wipe stored documents last (L7), so a failed delete never leaves a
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

  // 0. Preflight (owner, or an account with no company). Step 2 below writes
  //    the trial ledger, so if it's unreachable (most likely a migration never
  //    run), find that out now, while nothing has been touched.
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
  const normalizedEmail = normalizeEmail(user.email);
  // Remembered so the undo below never removes a ledger row that was already
  // there from an earlier deletion (that would hand the email a fresh trial).
  const alreadyInLedger = await hasUsedTrial(normalizedEmail);

  // 1. Stop the subscription renewing, and confirm it before touching
  //    anything else. Not cancelled yet: that can't be undone, so it waits
  //    until the account is really gone (step 4).
  const stripe = getStripe();
  let renewal: Renewal = { state: "none" };
  if (company) {
    const entitlement = await getEntitlement(company.id);
    if (entitlement.stripeSubscriptionId) {
      if (!stripe) {
        return {
          ok: false,
          error: "Billing isn't configured right now. Try again later or contact support.",
        };
      }
      try {
        renewal = await stopRenewal(stripe, entitlement.stripeSubscriptionId);
      } catch (err) {
        console.error("confirmAccountDeletion: Stripe couldn't stop the renewal", err);
        return {
          ok: false,
          error:
            "Couldn't cancel your subscription, so nothing was deleted. Try again, or contact support if this keeps happening.",
        };
      }
    }
  }

  // Puts billing back and says so, for the steps below that can still fail.
  const giveUp = async (reason: string): Promise<ConfirmDeletionState> => {
    const restored = !stripe || (await resumeRenewal(stripe, renewal));
    return {
      ok: false,
      error: restored
        ? `${reason} Your subscription hasn't changed. Try again, or contact support if this keeps happening.`
        : `${reason} Your subscription is set to end with the current billing period. You can turn it back on under Settings, Billing.`,
    };
  };

  // 2. Record the trial ledger before touching the auth user. Undone below
  //    (best-effort) if step 3 fails.
  try {
    await recordUsedTrial(normalizedEmail);
  } catch (err) {
    console.error("confirmAccountDeletion: failed to record trial ledger", err);
    return giveUp("Something went wrong, so nothing was deleted.");
  }

  // 3. Delete the auth user. This cascades (0008 + 0010 migrations) to the
  //    company row and everything under it — document types, contractors,
  //    contractor tokens, documents, projects, subscriptions, notifications
  //    — and to auth.sessions, which is what actually invalidates every
  //    session on every device. There is no separate revoke-all-sessions
  //    call; the cascade delete of the sessions table is what does it.
  const deleteError = await deleteOwner(admin, user.id, company?.id ?? null);
  if (deleteError) {
    console.error("confirmAccountDeletion: deleteUser failed", deleteError);
    // Best-effort undo of step 2 so this email isn't wrongly flagged as
    // trial-used for an account that, from the user's side, still exists.
    if (!alreadyInLedger) {
      await admin.from("used_trial_emails").delete().eq("email", trialLedgerKey(normalizedEmail));
    }
    return giveUp("We couldn't delete your account.");
  }

  // 4. The account is gone, so end the billing for good.
  if (stripe && !(await endNow(stripe, renewal))) {
    console.error(
      "confirmAccountDeletion: account deleted, but Stripe wouldn't cancel. It won't renew; cancel it by hand in Stripe.",
      renewal,
    );
  }

  // 5. Wipe stored documents, only now that the account is really gone (L7).
  //    This used to run before the auth user was deleted, so a failed
  //    deleteUser left a live account whose files had already been
  //    destroyed. Nothing in Postgres cascades Storage objects (storage has
  //    no FK to public.companies), so this has to happen in code. Best-effort:
  //    anything left behind is logged, and is unregistered once the rows
  //    have cascaded away, so the orphan upload sweep removes it.
  if (company) await wipeStoredFiles(company.id);

  return { ok: true };
}

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Deletes the owner's login, and through it the company and everything in it.
 *
 * One statement does it all, unless the company has contractor documents. The
 * database then removes the document types while documents still point at
 * them, and refuses the whole delete, changing nothing. So on a refusal the
 * contractors (and their documents) are removed first and the delete is run
 * again. Any other failure, such as the auth server being down, is returned
 * without touching the contractors.
 */
async function deleteOwner(
  admin: AdminClient,
  userId: string,
  companyId: string | null,
): Promise<{ message: string } | null> {
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (!error) return null;
  if (!companyId || !/database error/i.test(error.message)) return error;

  const { error: contractorsError } = await admin.from("contractors").delete().eq("company_id", companyId);
  if (contractorsError) return contractorsError;
  const { error: retryError } = await admin.auth.admin.deleteUser(userId);
  return retryError;
}

/** Never throws: the account is already gone, so the person must still get their confirmation. */
async function wipeStoredFiles(companyId: string): Promise<void> {
  try {
    // Jobsite photos too, straight away (they used to wait for the nightly
    // orphan sweep, so lingered up to a day). Best-effort, like documents.
    const photoResult = await deleteAllCompanyPhotos(companyId);
    if (photoResult.failedPaths.length > 0) {
      console.error("confirmAccountDeletion: some jobsite photos were not removed, the nightly sweep will catch them", {
        companyId,
        failed: photoResult.failedPaths.length,
      });
    }
    const storageResult = await deleteAllCompanyDocuments(companyId);
    if (storageResult.failedPaths.length > 0) {
      console.error(
        "confirmAccountDeletion: some stored documents were not removed, the orphan sweep will catch them",
        { companyId, failed: storageResult.failedPaths.length },
      );
    }
  } catch (err) {
    console.error("confirmAccountDeletion: removing stored files failed, the nightly sweep will catch them", {
      companyId,
      err: String(err),
    });
  }
}
