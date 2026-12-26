/**
 * The paywall on dashboard pages. The lock screen in the layout only hides a
 * lapsed company's pages: Next still renders and sends them, so every page has
 * to refuse for itself, through getDashboardCompany.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";

const st = { company: { id: "c1", name: "Acme" } as object | null, entitlement: { hasAccess: true, needsOnboarding: false } };
(globalThis as Record<string, unknown>).__pay = st;

installServerModuleStubs({
  "server-only": ``,
  react: `export const cache = (fn) => fn;`,
  "@/lib/supabase/dal": `export async function getCompany(){ return globalThis.__pay.company; }`,
  "@/lib/billing/entitlements": `export async function getEntitlement(){ return globalThis.__pay.entitlement; }`,
});

const { getDashboardCompany } = await import("../billing/page-access.ts");

test("a company with live access gets its pages", async () => {
  assert.deepEqual(await getDashboardCompany(), st.company);
});

test("no pages for a lapsed company, one that never picked a plan, or no company", async () => {
  st.entitlement = { hasAccess: false, needsOnboarding: false };
  assert.equal(await getDashboardCompany(), null);
  st.entitlement = { hasAccess: true, needsOnboarding: true };
  assert.equal(await getDashboardCompany(), null);
  st.entitlement = { hasAccess: true, needsOnboarding: false };
  st.company = null;
  assert.equal(await getDashboardCompany(), null);
});

const DASHBOARD = join(import.meta.dirname, "../../app/dashboard");
const files = (readdirSync(DASHBOARD, { recursive: true }) as string[]).map((f) => f.replaceAll("\\", "/"));
const source = (f: string) => readFileSync(join(DASHBOARD, f), "utf8");

test("every dashboard page checks access before it loads anything", () => {
  const pages = files.filter((f) => f.endsWith("page.tsx"));
  assert.ok(pages.length >= 12, "found the pages");
  for (const f of pages) {
    const s = source(f);
    const gated =
      /getDashboardCompany\(\)/.test(s) ||
      // These load through getDashboardCompany in projects/[id]/_lib/workspace.ts.
      /getCompanyPlan\(\)|getProjectWorkspace\(/.test(s) ||
      // Settings has to check with Stripe first, so it tests the entitlement itself.
      /if \(!entitlement\.hasAccess \|\| entitlement\.needsOnboarding\) return null;/.test(s);
    assert.ok(gated, `${f} is sent to lapsed companies: load the company with getDashboardCompany()`);
  }
});

test("no page or loader under /dashboard takes the ungated company", () => {
  for (const f of files.filter((f) => /\.tsx?$/.test(f) && !/actions\.ts$/.test(f))) {
    assert.ok(!/await getCompany\(\)|\[getCompany\(\)/.test(source(f)), `${f}: use getDashboardCompany()`);
  }
});
