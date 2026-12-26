import { test } from "node:test";
import assert from "node:assert/strict";

import { planHighlights } from "./plan-highlights.ts";
import { PLANS, PLAN_IDS } from "./plans.ts";

test("every plan shows five different lines, all from its own feature list", () => {
  for (const id of PLAN_IDS) {
    const lines = planHighlights(id);
    assert.equal(new Set(lines).size, 5, `${id}: ${lines.join(", ")}`);
    for (const l of lines) assert.ok(PLANS[id].features.includes(l));
  }
});
