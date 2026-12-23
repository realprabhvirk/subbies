import test from "node:test";
import assert from "node:assert/strict";

import { isGoogleEnabled, oauthCallbackUrl, parseSignInMethod } from "./sign-in-method.ts";

test("only the two known methods are read back from storage", () => {
  assert.equal(parseSignInMethod("google"), "google");
  assert.equal(parseSignInMethod("email"), "email");
  assert.equal(parseSignInMethod(null), null);
  assert.equal(parseSignInMethod(""), null);
  assert.equal(parseSignInMethod("apple"), null);
  assert.equal(parseSignInMethod("someone@example.com"), null);
});

test("Google counts as enabled only when settings say exactly true", () => {
  assert.equal(isGoogleEnabled({ external: { google: true, email: true } }), true);
  assert.equal(isGoogleEnabled({ external: { google: false, email: true } }), false);
  assert.equal(isGoogleEnabled({ external: { google: "true" } }), false);
  assert.equal(isGoogleEnabled({ external: {} }), false);
  assert.equal(isGoogleEnabled({}), false);
  assert.equal(isGoogleEnabled(null), false);
  assert.equal(isGoogleEnabled("nope"), false);
});

test("the callback URL carries next and the oauth flag, encoded", () => {
  const url = new URL(oauthCallbackUrl("https://subbies.example", "/dashboard/settings?tab=billing"));
  assert.equal(url.origin, "https://subbies.example");
  assert.equal(url.pathname, "/auth/callback");
  assert.equal(url.searchParams.get("next"), "/dashboard/settings?tab=billing");
  assert.equal(url.searchParams.get("flow"), "oauth");
});
