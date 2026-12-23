import { test } from "node:test";
import assert from "node:assert/strict";

import { bannerName } from "./contractor-banner.ts";

const list = [{ id: "3f2b6a1e-0000-4000-8000-000000000001", business_name: "Sparky Co" }];

test("an id resolves to the contractor's name", () => {
  assert.equal(bannerName("3f2b6a1e-0000-4000-8000-000000000001", list), "Sparky Co");
});

test("a name in the URL is no longer shown", () => {
  assert.equal(bannerName("Sparky Co", list), null);
  assert.equal(bannerName("<script>", list), null);
});

test("an unknown id, or no param, shows nothing", () => {
  assert.equal(bannerName("3f2b6a1e-0000-4000-8000-000000000009", list), null);
  assert.equal(bannerName(undefined, list), null);
  assert.equal(bannerName(["a", "b"], list), null);
});
