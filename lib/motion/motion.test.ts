import { test } from "node:test";
import assert from "node:assert/strict";

import { glideFrames, GLIDE_MS, MAX_STRETCH, type Box } from "./glide-frames.ts";
import { reportPercent, uploadPercent, UNCONFIRMED_MAX } from "./progress-logic.ts";

const parse = (frame: { transform: string }, to: Box) => {
  const m = /translate\((.+)px, (.+)px\) scale\((.+), (.+)\)/.exec(frame.transform)!.slice(1).map(Number);
  return { x1: m[0], x2: m[0] + to.w * m[2], y1: m[1], y2: m[1] + to.h * m[3] };
};

test("a glide starts exactly where the thumb is and ends exactly on the new tab", () => {
  const from = { x: 4, y: 4, w: 60, h: 40 };
  const to = { x: 300, y: 4, w: 120, h: 40 };
  const f = glideFrames(from, to);
  const a = parse(f[0], to);
  assert.ok(Math.abs(a.x1 - 4) < 0.1 && Math.abs(a.x2 - 64) < 0.2);
  assert.equal(f.at(-1)!.transform, "translate(300px, 4px) scale(1, 1)");
  assert.ok(GLIDE_MS <= 300);
});

test("going right the right edge leads; going left the left edge leads", () => {
  const l = { x: 0, y: 0, w: 100, h: 40 };
  const r = { x: 110, y: 0, w: 100, h: 40 };
  const right = parse(glideFrames(l, r)[4], r);
  assert.ok(right.x2 - 100 > right.x1 - 0, "leading edge is further along");
  const left = parse(glideFrames(r, l)[4], l);
  assert.ok(110 - left.x1 > 210 - left.x2);
});

test("the stretch is capped and the thumb never turns inside out", () => {
  const from = { x: 0, y: 0, w: 80, h: 40 };
  const to = { x: 900, y: 0, w: 80, h: 40 };
  for (const [a, b] of [[from, to], [to, from]] as const)
    for (const frame of glideFrames(a, b)) {
      const p = parse(frame, b);
      assert.ok(p.x2 - p.x1 > 0);
      assert.ok(p.x2 - p.x1 <= 80 * MAX_STRETCH + 0.5);
    }
});

test("a sidebar glide stretches down, not sideways", () => {
  const from = { x: 0, y: 0, w: 200, h: 48 };
  const to = { x: 0, y: 52, w: 200, h: 48 };
  const mid = parse(glideFrames(from, to)[4], to);
  assert.ok(Math.abs(mid.x2 - mid.x1 - 200) < 0.5);
  assert.ok(mid.y2 - mid.y1 > 48);
});

test("upload percent is real bytes across the whole batch, never past 90 before confirmation", () => {
  const sizes = [1000, 3000];
  assert.equal(uploadPercent(sizes, 0, null), 0);
  assert.equal(uploadPercent(sizes, 0, { loaded: 600, total: 1200 }), 11); // half of a quarter, of 90
  assert.equal(uploadPercent(sizes, 1, null), 22);
  assert.equal(uploadPercent(sizes, 1, { loaded: 3200, total: 3200 }), UNCONFIRMED_MAX);
  assert.equal(uploadPercent(sizes, 2, null), UNCONFIRMED_MAX);
  assert.equal(uploadPercent(sizes, 2, { loaded: 9, total: 3 }), UNCONFIRMED_MAX);
  assert.equal(uploadPercent([], 0, null), 0);
  assert.equal(uploadPercent([0], 0, { loaded: 5, total: 5 }), 0);
});

test("the report bar only steps forward and stays under 90 until the file has arrived", () => {
  for (const hasMap of [true, false]) {
    const p = [reportPercent("map", hasMap), reportPercent("build", hasMap), reportPercent("download", hasMap)];
    assert.ok(p[0] < p[1] && p[1] < p[2] && p[2] < UNCONFIRMED_MAX);
  }
});
