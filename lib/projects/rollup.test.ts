import test from "node:test";
import assert from "node:assert/strict";

import { computeProjectCompliance, type EngineContractor, type EngineDocument, type EngineRequirement } from "../compliance/project.ts";
import { loadApprovedDocs, loadProjectRollup } from "./rollup.ts";

const NOW = new Date("2026-03-10T00:00:00Z");

/** Small seeded generator, so a failure can be repeated. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

test("rollup: approved documents alone give the same assigned and cleared counts as all of them", () => {
  const rand = rng(7);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  let cleared = 0;
  let notCleared = 0;
  for (let round = 0; round < 400; round++) {
    const types = ["t1", "t2", "t3"];
    const contractors: EngineContractor[] = Array.from({ length: 4 }, (_, i) => ({
      id: `c${i}`, businessName: `C${i}`, trade: null, archived: false,
      status: pick(["pending", "awaiting_review", "approved", "approved", "attention_required", "expired"] as const),
    }));
    const requirements: EngineRequirement[] = types.slice(0, Math.floor(rand() * 4)).map((t) => ({
      id: `r-${t}`, documentTypeId: t, documentTypeName: t, isMandatory: rand() < 0.7, minDaysValid: pick([null, 0, 60]),
    }));
    const documents: EngineDocument[] = contractors.flatMap((c) =>
      Array.from({ length: Math.floor(rand() * 7) }, (_, i) => ({
        id: `${c.id}-${i}`, contractorId: c.id, documentTypeId: pick(types), documentTypeName: "x",
        status: pick(["requested", "uploaded", "approved", "approved", "approved", "rejected", "revoked"] as const),
        expiryDate: pick([null, day(-5), day(0), day(20), day(200)]),
        createdAt: day(-Math.floor(rand() * 90)), updatedAt: day(-Math.floor(rand() * 90)),
      })),
    );
    for (const mode of ["requirements", "basic"] as const) {
      const all = computeProjectCompliance({ requirements, contractors, documents, now: NOW, mode });
      const approved = computeProjectCompliance({
        requirements, contractors, now: NOW, mode,
        documents: documents.filter((d) => d.status === "approved").map((d) => ({ ...d, createdAt: "", updatedAt: "" })),
      });
      assert.equal(approved.clearedCount, all.clearedCount, `round ${round} ${mode}`);
      assert.equal(approved.assignedCount, all.assignedCount);
      cleared += all.clearedCount;
      notCleared += all.assignedCount - all.clearedCount;
    }
  }
  assert.ok(cleared > 100 && notCleared > 100, "the data covers both outcomes");
});

/** A query builder that records its filters and answers like PostgREST with a 1000-row cap. */
function fakeDb(tables: Record<string, { data?: unknown[]; error?: { code: string } }>) {
  const calls: { table: string; filters: string[] }[] = [];
  return {
    calls,
    from(table: string) {
      const call = { table, filters: [] as string[] };
      calls.push(call);
      let range: [number, number] = [0, 999];
      const q: Record<string, unknown> = {};
      for (const op of ["select", "eq", "neq", "is", "in", "order"]) {
        q[op] = (...a: unknown[]) => {
          call.filters.push([op, ...a.map(String)].join(" "));
          return q;
        };
      }
      q.range = (from: number, to: number) => {
        range = [from, to];
        return q;
      };
      q.then = (ok: (v: unknown) => unknown) => {
        const t = tables[table] ?? {};
        return Promise.resolve(t.error ? { data: null, error: t.error } : { data: (t.data ?? []).slice(range[0], range[1] + 1), error: null }).then(ok);
      };
      return q;
    },
  };
}

const doc = (i: number) => ({ document_type_id: `t${i}`, expiry_date: null, replaces_document_id: null, contractors: { id: `c${i}` } });

test("rollup: documents past the row limit are paged in, and a short answer takes one query", async () => {
  for (const [rows, queries] of [[0, 1], [999, 1], [1000, 3], [2300, 4]] as const) {
    const db = fakeDb({ contractor_documents: { data: Array.from({ length: rows }, (_, i) => doc(i)) } });
    const docs = await loadApprovedDocs(db, "co");
    assert.equal(docs.length, rows);
    assert.equal(new Set(docs.map((d) => d.contractorId)).size, rows);
    assert.equal(db.calls.length, queries);
  }
});

test("rollup: every query carries the company id", async () => {
  const db = fakeDb({});
  await loadProjectRollup(db, "co-1", { docs: loadApprovedDocs(db, "co-1"), mode: "basic", openOnly: true });
  assert.deepEqual(db.calls.map((c) => c.table).sort(), ["contractor_documents", "project_contractors", "project_requirements"]);
  for (const c of db.calls) {
    assert.ok(c.filters.some((f) => /^eq (contractors\.|projects\.)?company_id co-1$/.test(f)), c.table);
  }
});

test("rollup: a failed assignments or requirements query counts nothing; missing requirements table means basic mode", async () => {
  const project_contractors = { data: [{ project_id: "p1", contractors: { id: "c1", status: "approved" } }] };
  const run = (project_requirements: object, assignments: object = project_contractors) => {
    const db = fakeDb({ project_contractors: assignments, project_requirements });
    return loadProjectRollup(db, "co", { docs: loadApprovedDocs(db, "co"), mode: "requirements" });
  };
  assert.deepEqual([...(await run({ data: [] }))], [["p1", { assigned: 1, cleared: 1 }]]);
  assert.deepEqual([...(await run({ error: { code: "PGRST205" } }))], [["p1", { assigned: 1, cleared: 1 }]]);
  assert.equal((await run({ error: { code: "57014" } })).size, 0);
  assert.equal((await run({ data: [] }, { error: { code: "57014" } })).size, 0);
});
