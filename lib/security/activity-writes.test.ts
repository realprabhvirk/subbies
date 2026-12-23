import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Migration 0027 revoked the signed-in user's EXECUTE on the three activity
 * functions, so any member could no longer write any event in any words (or
 * flood the log) through the API. These guards keep the app from drifting
 * back: activity is written only through the service-role functions, and
 * jobsite photo files are written only by the server after re-encoding.
 */
const ROOT = join(import.meta.dirname, "..", "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) out.push(full);
  }
  return out;
}

const files = [...walk(join(ROOT, "app")), ...walk(join(ROOT, "lib"))];
const rel = (f: string) => relative(ROOT, f).split("\\").join("/");

test("no code calls the user-scoped activity functions revoked in 0027", () => {
  const offenders = files
    .filter((f) => /rpc\(\s*["'](record_project_activity|record_contractor_activity|sync_project_statuses)["']/.test(readFileSync(f, "utf8")))
    .map(rel);
  assert.deepEqual(offenders, []);
});

test("the server-only activity functions are only reached with the service role", () => {
  const offenders: string[] = [];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    if (!/["'](subbies_insert_project_activity|subbies_record_contractor_activity|subbies_sync_project_statuses)["']/.test(src)) continue;
    // The helpers in lib/projects take the admin client as a parameter.
    if (!["lib/projects/activity.ts", "lib/projects/status-sync.ts"].includes(rel(f))) offenders.push(rel(f));
  }
  assert.deepEqual(offenders, []);
});

test("jobsite photo files are uploaded by the server, not the signed-in user's client", () => {
  const route = readFileSync(join(ROOT, "app/api/projects/[id]/photos/route.ts"), "utf8");
  assert.match(route, /createAdminClient\(\)\.storage\.from\(PROJECT_PHOTOS_BUCKET\)/);
  assert.doesNotMatch(route, /supabase\.storage\.from\(PROJECT_PHOTOS_BUCKET\)/);
});
