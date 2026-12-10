/**
 * Password changes:
 *  - L2: the password rule is enforced on the server, not only in the browser.
 *  - Sweep (Dec 2026): setting a password with no current password only works
 *    for a fresh reset-link session; Settings needs the current password; a
 *    change signs out every other session.
 * Runs the real actions with Supabase recorded.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";
import { isFreshEmailLinkSession } from "./session-proof.ts";

interface PwState {
  updates: string[];
  signOuts: string[];
  probeSignIns: { email: string; password: string }[];
  claims: Record<string, unknown> | null;
  realPassword: string;
  rateLimited: boolean;
}
const S: PwState = { updates: [], signOuts: [], probeSignIns: [], claims: null, realPassword: "", rateLimited: false };
(globalThis as Record<string, unknown>).__pw = S;

installServerModuleStubs({
  "@/lib/supabase/server": `export async function createClient(){ const S = globalThis.__pw; return { auth: {
    getClaims: async () => ({ data: S.claims ? { claims: S.claims } : null, error: null }),
    updateUser: async ({ password }) => { S.updates.push(password); return { error: null }; },
    signOut: async ({ scope }) => { S.signOuts.push(scope); return { error: null }; },
  } }; }`,
  "@supabase/supabase-js": `export function createClient(){ const S = globalThis.__pw; return { auth: {
    signInWithPassword: async ({ email, password }) => { S.probeSignIns.push({ email, password });
      return password === S.realPassword
        ? { data: { session: { access_token: "x" }, user: { id: S.claims && S.claims.sub } }, error: null }
        : { data: { session: null, user: null }, error: { message: "Invalid login credentials" } }; },
    signOut: async () => ({ error: null }),
  } }; }`,
  "@/lib/rate-limit": `export const RATE_LIMITS = { passwordChange: { bucket: "password_change", limit: 5, windowSeconds: 900 } };
    export const TOO_MANY_REQUESTS_MESSAGE = "Too many attempts.";
    export async function checkRateLimit(){ return !globalThis.__pw.rateLimited; }`,
});

// Placeholders: the current-password probe needs a URL and key to build its client.
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example.test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-placeholder";

const { saveNewPassword, changePassword } = await import("./password-actions.ts");

const now = () => Math.floor(Date.now() / 1000);
const USER = "00000000-0000-4000-8000-000000000001";
function reset(claims: Record<string, unknown> | null, realPassword = "old-password-1") {
  S.updates.length = 0;
  S.signOuts.length = 0;
  S.probeSignIns.length = 0;
  S.claims = claims;
  S.realPassword = realPassword;
  S.rateLimited = false;
}
const recoverySession = (ageSeconds = 60) => ({
  sub: USER,
  email: "owner@example.test",
  amr: [{ method: "recovery", timestamp: now() - ageSeconds }],
});
const passwordSession = () => ({
  sub: USER,
  email: "owner@example.test",
  amr: [{ method: "password", timestamp: now() - 60 }],
});

// --- L2: password rules on the server -----------------------------------------------

test("L2: a 7-character password is refused before Supabase is called", async () => {
  reset(recoverySession());
  const r = await saveNewPassword("brick42");
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /8 characters/);
  assert.deepEqual(S.updates, []);
});

test("L2: common and repeated passwords are refused on the server", async () => {
  reset(recoverySession());
  assert.equal((await saveNewPassword("12345678")).ok, false);
  assert.equal((await saveNewPassword("password123")).ok, false);
  assert.equal((await saveNewPassword("aaaaaaaaaaaa")).ok, false);
  assert.equal((await saveNewPassword(undefined)).ok, false);
  assert.deepEqual(S.updates, []);
});

// --- Reset page: only a fresh reset-link session ------------------------------------

test("reset link: a session from a reset link in the last hour can set a new password", async () => {
  reset(recoverySession(5 * 60));
  assert.deepEqual(await saveNewPassword("tradie-2026"), { ok: true });
  assert.deepEqual(S.updates, ["tradie-2026"]);
  assert.deepEqual(S.signOuts, ["others"], "other sessions are signed out");
});

test("reset link: an ordinary logged-in session can't skip the current password", async () => {
  reset(passwordSession());
  const r = await saveNewPassword("tradie-2026");
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /Settings/);
  assert.deepEqual(S.updates, []);
});

test("reset link: a reset session older than an hour is refused", async () => {
  reset(recoverySession(2 * 60 * 60));
  assert.equal((await saveNewPassword("tradie-2026")).ok, false);
  assert.deepEqual(S.updates, []);
});

test("reset link: no session is refused", async () => {
  reset(null);
  assert.equal((await saveNewPassword("tradie-2026")).ok, false);
  assert.deepEqual(S.updates, []);
});

// --- Settings: current password required -------------------------------------------------

test("settings: the right current password changes it and signs out other sessions", async () => {
  reset(passwordSession(), "old-password-1");
  assert.deepEqual(await changePassword("old-password-1", "tradie-2026"), { ok: true });
  assert.deepEqual(S.probeSignIns, [{ email: "owner@example.test", password: "old-password-1" }]);
  assert.deepEqual(S.updates, ["tradie-2026"]);
  assert.deepEqual(S.signOuts, ["others"]);
});

test("settings: a wrong current password changes nothing", async () => {
  reset(passwordSession(), "old-password-1");
  const r = await changePassword("guess-password-9", "tradie-2026");
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /current password/);
  assert.deepEqual(S.updates, []);
  assert.deepEqual(S.signOuts, []);
});

test("settings: a missing current password is refused before anything is called", async () => {
  reset(passwordSession());
  assert.equal((await changePassword("", "tradie-2026")).ok, false);
  assert.equal((await changePassword(undefined, "tradie-2026")).ok, false);
  assert.deepEqual(S.probeSignIns, []);
  assert.deepEqual(S.updates, []);
});

test("settings: too many attempts are refused before the password is checked", async () => {
  reset(passwordSession(), "old-password-1");
  S.rateLimited = true;
  const r = await changePassword("old-password-1", "tradie-2026");
  assert.equal(r.ok, false);
  assert.deepEqual(S.probeSignIns, []);
  assert.deepEqual(S.updates, []);
});

test("settings: the new password still has to pass the rules, and differ from the old one", async () => {
  reset(passwordSession(), "old-password-1");
  assert.equal((await changePassword("old-password-1", "short")).ok, false);
  assert.equal((await changePassword("old-password-1", "old-password-1")).ok, false);
  assert.deepEqual(S.updates, []);
});

test("settings: no session is refused", async () => {
  reset(null);
  assert.equal((await changePassword("old-password-1", "tradie-2026")).ok, false);
  assert.deepEqual(S.updates, []);
});

// --- The session rule itself ---------------------------------------------------------------

test("isFreshEmailLinkSession: recovery, otp and magic link count; password and odd shapes don't", () => {
  const t = Date.now();
  const at = (s: number) => Math.floor(t / 1000) - s;
  assert.equal(isFreshEmailLinkSession([{ method: "recovery", timestamp: at(10) }], t), true);
  assert.equal(isFreshEmailLinkSession([{ method: "otp", timestamp: at(10) }], t), true);
  assert.equal(isFreshEmailLinkSession([{ method: "magiclink", timestamp: at(10) }], t), true);
  assert.equal(isFreshEmailLinkSession([{ method: "password", timestamp: at(10) }], t), false);
  assert.equal(isFreshEmailLinkSession([{ method: "oauth", timestamp: at(10) }], t), false);
  assert.equal(isFreshEmailLinkSession([{ method: "recovery", timestamp: at(3601) }], t), false);
  assert.equal(isFreshEmailLinkSession([{ method: "recovery", timestamp: at(-3600) }], t), false, "far-future timestamp");
  assert.equal(isFreshEmailLinkSession([{ method: "recovery" }], t), false);
  assert.equal(isFreshEmailLinkSession("recovery", t), false);
  assert.equal(isFreshEmailLinkSession(undefined, t), false);
  assert.equal(
    isFreshEmailLinkSession([{ method: "password", timestamp: at(10) }, { method: "recovery", timestamp: at(30) }], t),
    true,
  );
});
