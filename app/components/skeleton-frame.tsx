"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * The outer element of a page's loading placeholder. When the real page takes
 * its place, a picture of the placeholder stays exactly where it was and fades
 * off over 180ms, so the two crossfade.
 *
 * The real page is there, full strength and tappable, from the first frame:
 * the picture is on top, ignores taps, and is hidden from screen readers. It
 * lives in <body>, so it can't move anything.
 */
export function SkeletonFrame({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (!el?.isConnected) return;
      const box = el.getBoundingClientRect();
      if (box.bottom <= 0 || box.top >= window.innerHeight) return;
      const ghost = el.cloneNode(true) as HTMLDivElement;
      ghost.removeAttribute("aria-busy");
      ghost.removeAttribute("aria-label");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      ghost.classList.add("skeleton-ghost");
      ghost.style.cssText = `top:${box.top}px;left:${box.left}px;width:${box.width}px`;
      // Carry on from the same point of the pulse.
      const pulse = el.querySelector(".animate-pulse")?.getAnimations()[0]?.currentTime;
      if (typeof pulse === "number") ghost.style.setProperty("--pulse", `${-pulse}ms`);
      ghost.onanimationend = (e) => {
        if (e.target === ghost) ghost.remove();
      };
      document.body.appendChild(ghost);
    };
  }, []);

  return (
    <div ref={ref} className={className} aria-busy="true" aria-label="Loading">
      {children}
    </div>
  );
}
