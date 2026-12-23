/**
 * Contractors over the plan's limit after a downgrade (D-downgrade, 0027).
 *
 * Nothing is deleted or archived. Live (non-archived) contractors are ranked
 * by when they were added, oldest first; the first `limit` stay active and
 * the rest are PAUSED: no expiry reminders, no request or resend emails, and
 * the dashboard marks them. Upgrading (or archiving others) makes them active
 * again automatically, because nothing is stored: it's worked out each time.
 *
 * An unknown plan (a price that doesn't map) pauses nobody, the same rule as
 * seats: a billing misconfiguration must not silently stop reminders.
 *
 * Pure and dependency-free so it runs under plain `node --test`.
 */
import { PLANS, isPlanId } from "./plans.ts";

export interface RankableContractor {
  id: string;
  created_at: string;
  archived_at?: string | null;
}

export function contractorLimitFor(plan: string | null | undefined): number | null {
  if (!isPlanId(plan)) return null;
  return PLANS[plan].limits.contractors;
}

/** The ids of live contractors beyond `limit`. `limit` null = unlimited. */
export function pausedContractorIds(contractors: readonly RankableContractor[], limit: number | null): Set<string> {
  if (limit === null) return new Set();
  const live = contractors
    .filter((c) => !c.archived_at)
    .slice()
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return new Set(live.slice(Math.max(limit, 0)).map((c) => c.id));
}

export const PAUSED_CONTRACTOR_MESSAGE =
  "This contractor is paused because your plan now has fewer contractor slots than you have contractors. Upgrade, or archive another contractor, to send requests and reminders again.";
