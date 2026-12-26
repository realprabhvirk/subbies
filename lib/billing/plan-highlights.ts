import { PLANS, type PlanId } from "./plans.ts";

/**
 * The five lines each plan shows on the landing page, picked from the plan's
 * own feature list so the wording and limits can't drift from what is sold.
 */
const PICK: Record<PlanId, RegExp[]> = {
  starter: [/contractors?$/, /projects?$/, /upload links/, /approve and reject/, /reminders/],
  business: [/contractors?$/, /projects?$/, /team members/, /PDF/, /document register/],
  pro: [/contractors?$/, /projects?$/, /document types?$/, /team members/, /Everything in/],
};

export function planHighlights(id: PlanId): string[] {
  return PICK[id].flatMap((re) => PLANS[id].features.find((f) => re.test(f)) ?? []);
}
