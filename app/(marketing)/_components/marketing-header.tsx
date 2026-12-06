"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";

import { Logo } from "@/app/components/logo";
import { GlideThumb, useGlide } from "@/app/components/glide";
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
export function MarketingHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Sliding glass thumb: glides to the clicked link before the page loads.
  const glide = useGlide(LINKS.some((l) => l.href === pathname) ? pathname : null);

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-lg backdrop-saturate-150">
      <div className={`${CONTAINER} flex h-16 items-center justify-between gap-6 lg:h-[72px]`}>
        <Link href="/" aria-label="Subbies home" className="rounded-md">
          <Logo size="brand" priority />
        </Link>

        <nav
          aria-label="Main"
          className="glass-bar relative hidden items-center gap-1 rounded-full p-1 md:flex"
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
