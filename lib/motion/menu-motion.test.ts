import { test } from "node:test";
import assert from "node:assert/strict";

import { partState, partTiming, type MenuPart } from "./menu-motion.ts";

const PARTS: MenuPart[] = ["disc", "sky", "item", "foot", "bar-top", "bar-bottom"];
const end = (p: MenuPart, open: boolean, i = 0) => partTiming(p, open, i).duration + partTiming(p, open, i).delay;

test("every part really moves or fades between closed and open", () => {
  for (const p of PARTS) assert.notDeepEqual(partState(p, false), partState(p, true), p);
});

test("opening runs disc, then links one after another, then the buttons", () => {
  assert.equal(partTiming("disc", true).delay, 0);
  const items = [0, 1, 2, 3, 4].map((i) => partTiming("item", true, i).delay);
  assert.ok(items[0] > 0 && items.every((d, i) => !i || d > items[i - 1]));
  assert.ok(partTiming("foot", true).delay > items[4]);
});

test("closing is quicker than opening and the disc is the last thing left", () => {
  const all = (open: boolean) => Math.max(...PARTS.map((p) => end(p, open, 4)));
  assert.ok(all(false) < all(true) / 2);
  assert.equal(end("disc", false), all(false));
});
