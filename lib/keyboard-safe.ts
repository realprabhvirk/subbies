/**
 * How far to scroll so an element sits above the on-screen keyboard.
 *
 * When a phone keyboard opens, the *visual* viewport shrinks but (on iOS
 * Safari, and on Chrome unless told otherwise) the layout doesn't, so a
 * submit button just under the focused field can end up behind the keys.
 * The visible area, in the same coordinates getBoundingClientRect() uses, is
 * `offsetTop` to `offsetTop + height` of window.visualViewport.
 *
 * Returns the px to scroll down (0 when it's already in view). Pure, so it
 * runs under plain `node --test`.
 */
export function keyboardRevealOffset(
  elementBottom: number,
  viewportOffsetTop: number,
  viewportHeight: number,
  margin = 16,
): number {
  const visibleBottom = viewportOffsetTop + viewportHeight;
  const overlap = elementBottom + margin - visibleBottom;
  return overlap > 0 ? Math.ceil(overlap) : 0;
}

/**
 * How much of the bottom of the layout viewport the on-screen keyboard (or
 * any bottom browser chrome that overlays content) is covering, in px.
 * iOS Safari doesn't shrink the layout viewport for the keyboard, so a
 * bottom-anchored sheet's primary button sits behind the keys unless it's
 * lifted by this much. 0 when nothing covers it. Pure.
 */
export function keyboardInset(
  layoutHeight: number,
  viewportOffsetTop: number,
  viewportHeight: number,
): number {
  const covered = layoutHeight - (viewportOffsetTop + viewportHeight);
  // Sub-pixel rounding and a collapsing URL bar aren't a keyboard.
  return covered > 40 ? Math.round(covered) : 0;
}
