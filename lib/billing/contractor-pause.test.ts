import { test } from "node:test";
import assert from "node:assert/strict";

import { contractorLimitFor, pausedContractorIds } from "./contractor-pause.ts";

const c = (id: string, day: number, archived = false) => ({
  id,
  created_at: `2026-01-${String(day).padStart(2, "0")}T00:00:00.000Z`,
  archived_at: archived ? "2026-02-01T00:00:00.000Z" : null,
});

test("over the limit, the most recently added contractors pause", () => {
  const list = [c("f", 6), c("a", 1), c("b", 2), c("c", 3), c("d", 4), c("e", 5), c("g", 7)];
  assert.deepEqual([...pausedContractorIds(list, 5)].sort(), ["f", "g"]);
});

test("archived contractors neither count nor pause", () => {
  const list = [c("a", 1), c("b", 2, true), c("c", 3)];
  assert.deepEqual([...pausedContractorIds(list, 2)], []);
  assert.deepEqual([...pausedContractorIds(list, 1)], ["c"]);
});

test("unlimited or within the limit: nobody pauses", () => {
  const list = [c("a", 1), c("b", 2)];
  assert.equal(pausedContractorIds(list, null).size, 0);
  assert.equal(pausedContractorIds(list, 2).size, 0);
});

test("limits come from the plan; unknown plans pause nobody", () => {
  assert.equal(contractorLimitFor("starter"), 5);
  assert.equal(contractorLimitFor("business"), 25);
  assert.equal(contractorLimitFor("pro"), null);
  assert.equal(contractorLimitFor(null), null);
  assert.equal(contractorLimitFor("legacy"), null);
});
