import test from "node:test";
import assert from "node:assert/strict";

import { forEachLimited, ID_CHUNK, READ_PAGE, readAll, readAllIn } from "./read-all.ts";

type Row = { id: string; owner: string };

/** An API like PostgREST: never more than READ_PAGE rows a request. */
function api(rows: Row[], opts: { failAfter?: number } = {}) {
  const calls: { ids?: string[]; from: number }[] = [];
  const pageable = (ids?: string[]) => ({
    async range(from: number, to: number) {
      calls.push({ ids, from });
      if (opts.failAfter !== undefined && calls.length > opts.failAfter) return { data: null, error: { code: "X" } };
      const match = ids ? rows.filter((r) => ids.includes(r.owner)) : rows;
      return { data: match.slice(from, Math.min(to + 1, from + READ_PAGE)), error: null };
    },
  });
  return { calls, pageable };
}
const make = (n: number, owner = (i: number) => `o${i}`): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, owner: owner(i) }));

test("readAll: follows pages past the 1000-row cap, once each", async () => {
  for (const n of [0, 1, READ_PAGE - 1, READ_PAGE, READ_PAGE + 1, 2 * READ_PAGE + 5]) {
    const a = api(make(n));
    const res = await readAll<Row>(() => a.pageable());
    assert.equal(res.data?.length, n);
    assert.equal(new Set(res.data!.map((r) => r.id)).size, n);
  }
});

test("readAllIn: every id is asked for exactly once, in short lists, results in order", async () => {
  const rows = make(ID_CHUNK * 9 + 3);
  const a = api(rows);
  const res = await readAllIn<Row>(rows.map((r) => r.owner), (ids) => a.pageable(ids));
  assert.deepEqual(res.data!.map((r) => r.id), rows.map((r) => r.id));
  assert.ok(a.calls.every((c) => c.ids!.length <= ID_CHUNK));
  assert.equal(a.calls.flatMap((c) => c.ids!).length, rows.length);
});

test("readAllIn: one id with more rows than a page still returns them all", async () => {
  const a = api(make(READ_PAGE + 200, () => "one"));
  assert.equal((await readAllIn<Row>(["one"], (ids) => a.pageable(ids))).data?.length, READ_PAGE + 200);
});

test("readAllIn: no ids, no request", async () => {
  const a = api(make(5));
  assert.deepEqual(await readAllIn<Row>([], (ids) => a.pageable(ids)), { data: [], error: null });
  assert.equal(a.calls.length, 0);
});

test("a failed page or chunk returns the error and no partial data", async () => {
  const paged = api(make(READ_PAGE + 1), { failAfter: 1 });
  assert.deepEqual(await readAll(() => paged.pageable()), { data: null, error: { code: "X" } });
  const rows = make(ID_CHUNK * 6);
  const chunked = api(rows, { failAfter: 4 });
  assert.deepEqual(await readAllIn(rows.map((r) => r.owner), (ids) => chunked.pageable(ids)), { data: null, error: { code: "X" } });
});

test("forEachLimited: does everything once, never over the limit, and passes errors on", async () => {
  let now = 0;
  let peak = 0;
  const seen: number[] = [];
  await forEachLimited(Array.from({ length: 23 }, (_, i) => i), 4, async (i) => {
    peak = Math.max(peak, ++now);
    await new Promise((r) => setTimeout(r, 1));
    seen.push(i);
    now--;
  });
  assert.equal(peak, 4);
  assert.deepEqual(seen.sort((a, b) => a - b), Array.from({ length: 23 }, (_, i) => i));
  await assert.rejects(forEachLimited([1, 2], 2, async () => { throw new Error("no"); }));
});
