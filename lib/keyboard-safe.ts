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
