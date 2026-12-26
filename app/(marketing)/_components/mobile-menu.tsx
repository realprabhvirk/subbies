"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { Logo } from "@/app/components/logo";
import { buttonClasses } from "@/app/components/button-styles";
import { TRIAL_DAYS } from "@/lib/billing/plans";
import { CONTAINER } from "./ui";

/** Matches the closing transitions of .mm in marketing.css. */
const CLOSE_MS = 240;

/** Two bars that swing into a cross. The same drawing opens and closes the menu. */
function Bars() {
  return (
    <span aria-hidden className="mm-bars relative block h-3 w-6">
      <span className="absolute left-0 top-0 h-0.5 w-6 rounded-full bg-current" />
      <span className="absolute bottom-0 left-0 h-0.5 w-6 rounded-full bg-current" />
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
 */
export function MobileMenu({ links }: { links: readonly { href: string; label: string }[] }) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [open, setOpen] = useState(false);

  const show = () => {
    clearTimeout(timer.current);
    if (!dialog.current?.open) dialog.current?.showModal();
    setOpen(true);
  };
  const hide = useCallback(() => {
    setOpen(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => dialog.current?.close(), CLOSE_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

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
        data-open={open ? "" : undefined}
        onCancel={(e) => {
          e.preventDefault();
          hide();
        }}
        className="mm on-sky fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 text-ink backdrop:bg-transparent"
      >
        <div aria-hidden className="mm-bloom" />
        <div aria-hidden className="mm-sky sky-hero absolute inset-0" />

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

          <nav aria-label="Main" className={`${CONTAINER} mm-items my-auto py-6`}>
            {links.map((l) => {
              const here = pathname === l.href;
              return (
                <Link
                  key={l.href}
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

          <div className={`${CONTAINER} mm-foot shrink-0 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-4`}>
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
