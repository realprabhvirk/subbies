import test from "node:test";
import assert from "node:assert/strict";

import { keyboardRevealOffset } from "./keyboard-safe.ts";

test("no scroll when the element is already above the keyboard", () => {
  assert.equal(keyboardRevealOffset(300, 0, 500), 0);
  assert.equal(keyboardRevealOffset(484, 0, 500), 0); // exactly at the margin
});

test("scrolls by the overlap plus the margin when it's hidden", () => {
  assert.equal(keyboardRevealOffset(700, 0, 420), 296);
  assert.equal(keyboardRevealOffset(700, 0, 420, 0), 280);
});

test("accounts for the visual viewport already being scrolled", () => {
  assert.equal(keyboardRevealOffset(700, 200, 420), 96);
  assert.equal(keyboardRevealOffset(500, 200, 420), 0);
});

test("rounds partial pixels up so the edge isn't clipped", () => {
  assert.equal(keyboardRevealOffset(450.2, 0, 450, 0), 1);
});

test("keyboard inset: covered bottom of the layout viewport", async () => {
  const { keyboardInset } = await import("./keyboard-safe.ts");
  assert.equal(keyboardInset(844, 0, 844), 0); // no keyboard
  assert.equal(keyboardInset(844, 0, 820), 0); // URL bar jitter, not a keyboard
  assert.equal(keyboardInset(844, 0, 508), 336); // keyboard up
  assert.equal(keyboardInset(844, 120, 508), 216); // visual viewport scrolled
});
