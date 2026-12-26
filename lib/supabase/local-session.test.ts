import test from "node:test";
import assert from "node:assert/strict";

import { sessionAccessToken, sessionCookieName, sessionCookieNames } from "./local-session.ts";

const BASE = "sb-abcd-auth-token";
const encoded = `base64-${Buffer.from(JSON.stringify({ access_token: "a.b.c", user: { name: "Zoë ✓" } })).toString("base64url")}`;

test("cookie name follows the project's hostname", () => {
  assert.equal(sessionCookieName("https://abcd.supabase.co"), BASE);
  assert.equal(sessionCookieName("http://127.0.0.1:54399"), "sb-127-auth-token");
});

test("finds the whole, chunked and code-verifier cookies, and nobody else's", () => {
  const header = `theme=dark; ${BASE}.0=x; ${BASE}.1=y; ${BASE}-code-verifier=z; sb-other-auth-token=n; ${BASE}s=n`;
  assert.deepEqual(sessionCookieNames(header, BASE), [`${BASE}.0`, `${BASE}.1`, `${BASE}-code-verifier`]);
  assert.deepEqual(sessionCookieNames(`${BASE}=x`, BASE), [BASE]);
  assert.deepEqual(sessionCookieNames("", BASE), []);
});

test("reads the access token whole or in chunks", () => {
  assert.equal(sessionAccessToken(`a=1; ${BASE}=${encoded}`, BASE), "a.b.c");
  const cut = 20;
  assert.equal(sessionAccessToken(`${BASE}.1=${encoded.slice(cut)}; ${BASE}.0=${encoded.slice(0, cut)}`, BASE), "a.b.c");
  assert.equal(sessionAccessToken(`${BASE}=${encodeURIComponent('{"access_token":"t"}')}`, BASE), "t");
});

test("no session, or one it can't read, is null rather than a throw", () => {
  for (const header of ["", "a=1", `${BASE}=`, `${BASE}=base64-!!!`, `${BASE}=%`, `${BASE}=null`, `${BASE}={}`]) {
    assert.equal(sessionAccessToken(header, BASE), null, header);
  }
});
