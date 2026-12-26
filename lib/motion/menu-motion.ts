/**
 * The full-screen menu's movement, as data, so its order and timing can be
 * tested without a browser. mobile-menu.tsx plays it.
 *
 * Every part is animated from where it is right now to where it should be, with
 * both ends stated. Nothing relies on the browser noticing a change of style on
 * an element that was hidden a moment ago: Safari doesn't, and simply showed
 * the finished menu.
 */
export type MenuPart = "disc" | "sky" | "item" | "foot" | "bar-top" | "bar-bottom";

export interface PartState {
  opacity: number;
  transform: string;
}

const HIDDEN: Record<MenuPart, PartState> = {
  disc: { opacity: 1, transform: "scale(0)" },
  sky: { opacity: 0, transform: "none" },
  item: { opacity: 0, transform: "translateY(28px)" },
  foot: { opacity: 0, transform: "translateY(28px)" },
  "bar-top": { opacity: 1, transform: "none" },
  "bar-bottom": { opacity: 1, transform: "none" },
};
const SHOWN: Record<MenuPart, PartState> = {
  // The disc is drawn small and scaled up (see .mm-disc), so a phone holds a
  // small picture in memory instead of one several screens wide.
  disc: { opacity: 1, transform: "scale(6)" },
  sky: { opacity: 1, transform: "none" },
  item: { opacity: 1, transform: "translateY(0px)" },
  foot: { opacity: 1, transform: "translateY(0px)" },
  "bar-top": { opacity: 1, transform: "translateY(5px) rotate(45deg)" },
  "bar-bottom": { opacity: 1, transform: "translateY(-5px) rotate(-45deg)" },
};

export function partState(part: MenuPart, open: boolean): PartState {
  return (open ? SHOWN : HIDDEN)[part];
}

export interface PartTiming {
  duration: number;
  delay: number;
  easing: string;
}

const SETTLE = "cubic-bezier(0.22, 1, 0.36, 1)";

/** `index` is the item's place in the list; items follow one another. */
export function partTiming(part: MenuPart, open: boolean, index = 0): PartTiming {
  if (!open) {
    // Words go first, then the disc folds back into the button.
    if (part === "disc") return { duration: 280, delay: 50, easing: "cubic-bezier(0.5, 0, 0.7, 0.3)" };
    if (part.startsWith("bar")) return { duration: 280, delay: 0, easing: SETTLE };
    return { duration: 120, delay: 0, easing: "ease-out" };
  }
  if (part === "disc") return { duration: 480, delay: 0, easing: "cubic-bezier(0.45, 0, 0.25, 1)" };
  if (part === "sky") return { duration: 300, delay: 300, easing: "ease-out" };
  if (part === "item") return { duration: 440, delay: 200 + index * 50, easing: SETTLE };
  if (part === "foot") return { duration: 440, delay: 460, easing: SETTLE };
  return { duration: 320, delay: 0, easing: SETTLE };
}
