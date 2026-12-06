"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";

import { Logo } from "@/app/components/logo";
import { buttonClasses } from "@/app/components/button-styles";
import { CONTAINER } from "./ui";

const LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
];

/**
 * The marketing nav: 80px (72px on phones), sticky, solid cream with a
 * hairline, brand-size logo, 18px links with a clear active state, and a
 * real navy "Start free trial" button. Same container as every section.
 */
// useLayoutEffect warns during SSR; this header renders on the server too.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function MarketingHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Sliding glass thumb: it sits under the selected link and glides to the
  // next one on click, before the new page has even loaded.
  // A click picks the target straight away; once the route changes the
  // pathname takes over again (the click is tied to the page it came from).
  const [clicked, setClicked] = useState<{ href: string; from: string } | null>(null);
  const selected = clicked && clicked.from === pathname ? clicked.href : pathname;
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const [ready, setReady] = useState(false);
  const links = useRef<Record<string, HTMLAnchorElement | null>>({});

  const measure = useCallback(() => {
    const el = selected ? links.current[selected] : null;
    setThumb(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  }, [selected]);

  useIsoLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    // Only animate after the first placement, so it doesn't slide in from 0.
    const t = requestAnimationFrame(() => setReady(true));
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      cancelAnimationFrame(t);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-lg backdrop-saturate-150">
      <div className={`${CONTAINER} flex h-16 items-center justify-between gap-6 lg:h-[72px]`}>
        <Link href="/" aria-label="Subbies home" className="rounded-md">
          <Logo size="brand" priority />
        </Link>

        <nav
          aria-label="Main"
          className="relative hidden items-center gap-1 rounded-full border border-white/70 bg-white/45 p-1 shadow-[0_1px_0_rgb(255_255_255/0.8)_inset,0_8px_28px_-10px_rgb(22_40_63/0.22),0_2px_6px_-2px_rgb(22_40_63/0.08)] backdrop-blur-xl backdrop-saturate-150 md:flex"
        >
          <span
            aria-hidden
            className={`pointer-events-none absolute bottom-1 left-0 top-1 rounded-full border border-white/90 bg-white/80 shadow-[0_1px_0_rgb(255_255_255)_inset,0_6px_16px_-6px_rgb(22_40_63/0.28),0_1px_3px_rgb(22_40_63/0.1)] backdrop-blur-md ${
              ready ? "transition-[transform,width,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" : ""
            }`}
            style={{
              width: thumb?.w ?? 0,
              transform: `translateX(${thumb?.x ?? 0}px)`,
              opacity: thumb ? 1 : 0,
            }}
          />
          {LINKS.map((l) => {
            const active = selected === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                ref={(el) => {
                  links.current[l.href] = el;
                }}
                onClick={() => setClicked({ href: l.href, from: pathname })}
                aria-current={pathname === l.href ? "page" : undefined}
                className={`relative z-10 inline-flex min-h-10 items-center rounded-full px-4 text-xs font-semibold transition-colors duration-300 ${
                  active ? "text-brand" : "text-ink-muted hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-full px-4 text-xs font-semibold text-ink-muted transition-colors hover:bg-brand-tint hover:text-brand"
          >
            Log in
          </Link>
          <Link href="/signup" className={buttonClasses("primary", "cta", "group rounded-full")}>
            Start free trial
            <ArrowRight className="h-4 w-4 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5" strokeWidth={2.25} aria-hidden />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="-mr-2 flex h-12 w-12 items-center justify-center rounded-md text-ink hover:bg-surface-muted md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
        >
          {open ? <X className="h-6 w-6" strokeWidth={2} /> : <Menu className="h-6 w-6" strokeWidth={2} />}
        </button>
      </div>

      {open && (
        <div id="mobile-nav" className="border-t border-line bg-canvas/95 backdrop-blur-lg md:hidden">
          <nav aria-label="Main" className={`${CONTAINER} flex flex-col pb-6 pt-2`}>
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={pathname === l.href ? "page" : undefined}
                className={`flex min-h-14 items-center justify-between border-b border-line font-display text-xl font-bold ${pathname === l.href ? "text-brand" : "text-ink"}`}
              >
                {l.label}
                <ArrowRight className="h-5 w-5 text-brand" strokeWidth={2.25} aria-hidden />
              </Link>
            ))}
            <div className="mt-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <Link href="/login" onClick={() => setOpen(false)} className={buttonClasses("outline", "lg")}>
                Log in
              </Link>
              <Link href="/signup" onClick={() => setOpen(false)} className={buttonClasses("primary", "lg")}>
                Start free trial
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
