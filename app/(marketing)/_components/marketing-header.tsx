"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";

import { Logo } from "@/app/components/logo";
import { GlideThumb, useGlide } from "@/app/components/glide";
import { buttonClasses } from "@/app/components/button-styles";
import { CONTAINER } from "./ui";

const LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

/**
 * The marketing nav. At the top of a page it has no background of its own, so
 * the landing hero's sky runs up behind it; once the page scrolls it turns to
 * frosted white. A sentinel at the top of the page tells it which, so nothing
 * runs on scroll.
 */
export function MarketingHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(true);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sentinel.current || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setTop(e.isIntersecting));
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, []);
  // Sliding glass thumb: glides to the clicked link before the page loads.
  const glide = useGlide(LINKS.some((l) => l.href === pathname) ? pathname : null);

  return (
    <>
    <div ref={sentinel} aria-hidden className="absolute left-0 top-0 h-6 w-px" />
    <header className="on-sky sticky top-0 z-40">
      {/* Its own layer, so only opacity changes and the blur isn't animated. */}
      <div
        aria-hidden
        className={`absolute inset-0 -z-10 border-b border-line bg-white/85 backdrop-blur-lg transition-opacity duration-200 ${top && !open ? "opacity-0" : "opacity-100"}`}
      />
      <div className={`${CONTAINER} flex h-16 items-center justify-between gap-6 lg:h-[72px]`}>
        <Link href="/" aria-label="Subbies home" className="rounded-md">
          <Logo size="brand" priority />
        </Link>

        <nav
          aria-label="Main"
          className="glass-bar relative hidden items-center gap-1 rounded-full p-1 lg:flex"
        >
          <GlideThumb glide={glide} variant="glass" />
          {LINKS.map((l) => {
            const active = glide.selected === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                ref={glide.ref(l.href)}
                onClick={() => glide.select(l.href)}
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

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center rounded-full px-4 text-xs font-semibold text-ink-muted transition-colors hover:bg-white/60 hover:text-ink"
          >
            Log in
          </Link>
          <Link href="/signup" className={buttonClasses("provider", "cta", "rounded-full!")}>
            Start free trial
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="-mr-2 flex h-12 w-12 items-center justify-center rounded-md text-ink hover:bg-white/60 lg:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
        >
          {open ? <X className="h-6 w-6" strokeWidth={2} /> : <Menu className="h-6 w-6" strokeWidth={2} />}
        </button>
      </div>

      {open && (
        <div id="mobile-nav" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-white lg:hidden">
          <nav aria-label="Main" className={`${CONTAINER} flex flex-col pb-6 pt-2`}>
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={pathname === l.href ? "page" : undefined}
                className={`flex min-h-14 items-center justify-between border-b border-line text-lg font-semibold ${pathname === l.href ? "text-brand" : "text-ink"}`}
              >
                {l.label}
                <ArrowRight className="h-5 w-5 text-brand" strokeWidth={2.25} aria-hidden />
              </Link>
            ))}
            <div className="mt-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <Link href="/login" onClick={() => setOpen(false)} className={buttonClasses("provider", "lg", "rounded-full!")}>
                Log in
              </Link>
              <Link href="/signup" onClick={() => setOpen(false)} className={buttonClasses("primary", "lg", "rounded-full!")}>
                Start free trial
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
    </>
  );
}
