"use client";

import { useEffect, useState } from "react";

import { keyboardInset } from "@/lib/keyboard-safe";

/**
 * Live px the on-screen keyboard covers at the bottom of the screen (see
 * keyboardInset). Android Chrome already resizes the page for it
 * (interactive-widget=resizes-content in app/layout.tsx), so this is ~0
 * there; on iOS Safari it lifts bottom sheets above the keys.
 */
export function useKeyboardInset(active = true): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport;
    if (!active || !vv) return;
    const update = () => setInset(keyboardInset(window.innerHeight, vv.offsetTop, vv.height));
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return inset;
}
