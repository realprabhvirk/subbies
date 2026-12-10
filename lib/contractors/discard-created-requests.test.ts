/**
 * Sweep (Dec 2026): the server-side tidy-up for a failed archive or resend.
 * It runs with the service role, so its limits are what keep it safe:
 * only the given ids, only that contractor, and only if the contractor is in
 * the caller's company, and only empty requests.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";

interface Recorded {
  table: string;
  op: "select" | "delete";
  filters: [string, string, unknown][];
}
const S: { calls: Recorded[]; contractorFound: boolean; deleteError: { code: string; message: string } | null } = {
  calls: [],
  contractorFound: true,
  deleteError: null,
};
(globalThis as Record<string, unknown>).__discard = S;

installServerModuleStubs({
  "server-only": "export {};",
  "@/lib/supabase/admin": `export function createAdminClient(){
    const S = globalThis.__discard;
    return { from(table){
      const rec = { table, op: "select", filters: [] };
      S.calls.push(rec);
      const q = {
        select(){ rec.op = "select"; return q; },
        delete(){ rec.op = "delete"; return q; },
        eq(c, v){ rec.filters.push(["eq", c, v]); return q; },
        in(c, v){ rec.filters.push(["in", c, v]); return q; },
        is(c, v){ rec.filters.push(["is", c, v]); return q; },
        maybeSingle: async () => ({ data: S.contractorFound ? { id: "c1" } : null, error: null }),
        then(resolve){ resolve({ error: rec.op === "delete" ? S.deleteError : null }); },
      };
      return q;
    } };
  }`,
});

const { discardCreatedRequests } = await import("./discard-created-requests.ts");

function reset() {
  S.calls.length = 0;
  S.contractorFound = true;
  S.deleteError = null;
}

test("deletes only the given ids, for that contractor, still requested and empty", async () => {
  reset();
  assert.equal(await discardCreatedRequests("co-1", "c1", ["d1", "d2"]), true);
  const [lookup, del] = S.calls;
  assert.equal(lookup.table, "contractors");
  assert.deepEqual(lookup.filters, [["eq", "id", "c1"], ["eq", "company_id", "co-1"]]);
  assert.equal(del.table, "contractor_documents");
  assert.equal(del.op, "delete");
  assert.deepEqual(del.filters, [
    ["in", "id", ["d1", "d2"]],
    ["eq", "contractor_id", "c1"],
    ["eq", "status", "requested"],
    ["is", "file_url", null],
  ]);
});

test("a contractor outside the company deletes nothing", async () => {
  reset();
  S.contractorFound = false;
  assert.equal(await discardCreatedRequests("co-1", "c-other", ["d1"]), false);
  assert.equal(S.calls.filter((c) => c.op === "delete").length, 0);
});

test("no ids: nothing is called", async () => {
  reset();
  assert.equal(await discardCreatedRequests("co-1", "c1", []), true);
  assert.equal(S.calls.length, 0);
});

test("a failed delete reports false", async () => {
  reset();
  S.deleteError = { code: "XX000", message: "boom" };
  assert.equal(await discardCreatedRequests("co-1", "c1", ["d1"]), false);
});
