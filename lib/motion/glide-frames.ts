/**
 * The path of a sliding thumb from one box to another, as transforms on an
 * element already laid out at the destination size.
 *
 * Along the direction of travel the two edges are timed separately: the
 * leading edge gets there early, the trailing edge catches up. The stretch is
 * capped, so a jump across five tabs still looks like the same pill.
 *
 * Pure, so it can be tested without a browser.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const GLIDE_MS = 280;
/** Longest the thumb gets, against its natural length at that moment. */
export const MAX_STRETCH = 1.35;
const STEPS = 14;

const lead = (t: number) => 1 - (1 - t) ** 4;
const trail = (t: number) => 1 - (1 - t) ** 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Start and end of the thumb along one axis at time t. */
function span(from: [number, number], to: [number, number], t: number, stretch: boolean): [number, number] {
  if (!stretch) return [mix(from[0], to[0], lead(t)), mix(from[1], to[1], lead(t))];
  const forwards = to[0] + to[1] >= from[0] + from[1];
  let start = mix(from[0], to[0], forwards ? trail(t) : lead(t));
  let end = mix(from[1], to[1], forwards ? lead(t) : trail(t));
  const natural = mix(from[1] - from[0], to[1] - to[0], lead(t));
  const longest = natural * MAX_STRETCH;
  if (end - start > longest) {
    if (forwards) end = start + longest;
    else start = end - longest;
  }
  return [start, end];
}

export function glideFrames(from: Box, to: Box): { transform: string }[] {
  const sideways = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y);
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const [x1, x2] = span([from.x, from.x + from.w], [to.x, to.x + to.w], t, sideways);
    const [y1, y2] = span([from.y, from.y + from.h], [to.y, to.y + to.h], t, !sideways);
    const n = (v: number) => +v.toFixed(3);
    return { transform: `translate(${n(x1)}px, ${n(y1)}px) scale(${n((x2 - x1) / to.w)}, ${n((y2 - y1) / to.h)})` };
  });
}
