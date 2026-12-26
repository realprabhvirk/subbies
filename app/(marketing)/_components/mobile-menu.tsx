"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { Logo } from "@/app/components/logo";
import { buttonClasses } from "@/app/components/button-styles";
import { TRIAL_DAYS } from "@/lib/billing/plans";
import { partState, partTiming, type MenuPart } from "@/lib/motion/menu-motion";
import { prefersReducedMotion } from "@/lib/motion/reduced";
import { CONTAINER } from "./ui";

/** Two bars that swing into a cross. The same drawing opens and closes the menu. */
function Bars() {
  return (
    <span aria-hidden className="relative block h-3 w-6">
      <span data-part="bar-top" className="absolute left-0 top-0 h-0.5 w-6 rounded-full bg-current" />
      <span data-part="bar-bottom" className="absolute bottom-0 left-0 h-0.5 w-6 rounded-full bg-current" />
    </span>
  );
}

/**
 * The phone and tablet menu: a full screen of sky that opens out of the menu
 * button and folds back into it.
 *
 * A native modal <dialog>, so the page behind can't be reached, Tab stays
 * inside, Escape closes it and focus goes back to the button, all from the
 * browser. The bar at the top repeats the page's own, so the logo never moves
 * and the button turns into the cross under your thumb.
 *
 * Each part is animated from wherever it is to its open or closed state (see
 * lib/motion/menu-motion.ts), so a tap part-way simply turns it around.
 * Reduced motion: one short fade.
 */
export function MobileMenu({ links }: { links: readonly { href: string; label: string }[] }) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const running = useRef<Animation[]>([]);
  const [open, setOpen] = useState(false);

  /** Sends every part to its open or closed state, from where it is now. */
  const play = useCallback((opening: boolean, fresh: boolean, onDone?: () => void) => {
    const parts = [...(dialog.current?.querySelectorAll<HTMLElement>("[data-part]") ?? [])];
    const still = prefersReducedMotion();
    let item = 0;
    const plan = parts.map((el) => {
      const part = el.dataset.part as MenuPart;
      const to = partState(part, opening);
      const now = getComputedStyle(el);
      const from = fresh ? partState(part, false) : { opacity: Number(now.opacity), transform: now.transform };
      const timing = partTiming(part, opening, part === "item" ? item++ : 0);
      return { el, part, from, to, timing };
    });
    // Read everything first, then start everything, so they set off together.
    running.current.forEach((a) => a.cancel());
    running.current = plan.map(({ el, part, from, to, timing }) => {
      if (!still) return el.animate([{ ...from }, { ...to }], { ...timing, fill: "both" });
      const o = part === "disc" ? 0 : opening ? 1 : 0;
      const transform = partState(part, true).transform;
      return el.animate([{ opacity: fresh ? 0 : from.opacity, transform }, { opacity: o, transform }], { duration: 120, fill: "both" });
    });
    const batch = running.current;
    // The first frame of a menu that was hidden is the slow one to draw. Hold
    // everything at the start until it is on screen, or the opening is skipped.
    if (fresh) {
      batch.forEach((a) => a.pause());
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (running.current === batch) batch.forEach((a) => a.play());
        }),
      );
    }
    if (!onDone) return;
    Promise.all(batch.map((a) => a.finished)).then(
      () => running.current === batch && onDone(),
      () => {}, // turned around part-way: the new run decides
    );
  }, []);

  const show = () => {
    const fresh = !dialog.current?.open;
    if (fresh) {
      dialog.current?.showModal();
      // Onto the menu itself, not its first link: Safari would ring the logo.
      dialog.current?.focus({ preventScroll: true });
    }
    setOpen(true);
    play(true, fresh);
  };
  const hide = useCallback(() => {
    if (!dialog.current?.open) return;
    setOpen(false);
    play(false, false, () => dialog.current?.close());
  }, [play]);

  useEffect(() => () => running.current.forEach((a) => a.cancel()), []);

  // Turned sideways or resized to the desktop layout, which has its own nav.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    const onChange = () => wide.matches && hide();
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, [hide]);

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="-mr-3 flex h-12 w-12 items-center justify-center rounded-full text-ink lg:hidden"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bars />
      </button>

      <dialog
        ref={dialog}
        aria-label="Menu"
        tabIndex={-1}
        onCancel={(e) => {
          e.preventDefault();
          hide();
        }}
        className="mm on-sky fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 text-ink outline-none backdrop:bg-transparent"
      >
        <div aria-hidden data-part="disc" className="mm-disc" />
        <div aria-hidden data-part="sky" className="sky-hero absolute inset-0" />

        <div className="relative flex h-full flex-col overflow-y-auto overscroll-contain">
          <div className={`${CONTAINER} flex h-16 shrink-0 items-center justify-between`}>
            <Link href="/" aria-label="Subbies home" onClick={hide} className="rounded-md">
              <Logo size="brand" />
            </Link>
            <button
              type="button"
              onClick={hide}
              className="-mr-3 flex h-12 w-12 items-center justify-center rounded-full text-ink"
              aria-label="Close menu"
            >
              <Bars />
            </button>
          </div>

          <nav aria-label="Main" className={`${CONTAINER} my-auto py-6`}>
            {links.map((l) => {
              const here = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  data-part="item"
                  href={l.href}
                  onClick={hide}
                  aria-current={here ? "page" : undefined}
                  className="group flex min-h-16 items-center justify-between gap-6 border-b border-ink/10 py-2.5 text-[clamp(1.75rem,5svh,2.5rem)] font-medium leading-tight tracking-[-0.035em] last:border-b-0 active:text-spark"
                >
                  <span className="flex items-center gap-3">
                    {l.label}
                    {here && <span aria-hidden className="h-2 w-2 rounded-full bg-spark" />}
                  </span>
                  <ArrowRight
                    className="h-6 w-6 shrink-0 text-ink/35 transition-[transform,color] duration-200 group-hover:translate-x-1 group-hover:text-spark group-active:translate-x-1 group-active:text-spark"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                </Link>
              );
            })}
          </nav>

          <div data-part="foot" className={`${CONTAINER} shrink-0 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-4`}>
            <Link href="/signup" onClick={hide} className={buttonClasses("primary", "lg", "h-14! w-full rounded-full!")}>
              Start free for {TRIAL_DAYS} days
            </Link>
            <Link href="/login" onClick={hide} className={buttonClasses("provider", "lg", "mt-3 h-14! w-full rounded-full!")}>
              Log in
            </Link>
            <p className="mt-4 text-center text-2xs text-ink-muted">Month to month. Cancel any time.</p>
          </div>
        </div>
      </dialog>
    </>
  );
}
