"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/app/components/logo";
import { GlideThumb, useGlide } from "@/app/components/glide";
import { buttonClasses } from "@/app/components/button-styles";
import { MobileMenu } from "./mobile-menu";
import { CONTAINER } from "./ui";

const LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
];

/** The full-screen menu has room for one more. */
const MENU_LINKS = [...LINKS, { href: "/contact", label: "Contact" }];

/**
 * The marketing nav. At the top of a page it has no background of its own, so
 * the landing hero's sky runs up behind it; once the page scrolls it turns to
 * frosted white. A sentinel at the top of the page tells it which, so nothing
 * runs on scroll.
 */
export function MarketingHeader() {
  const pathname = usePathname();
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
        className={`absolute inset-0 -z-10 border-b border-line bg-white/85 backdrop-blur-lg transition-opacity duration-200 ${top ? "opacity-0" : "opacity-100"}`}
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

        <MobileMenu links={MENU_LINKS} />
      </div>
    </header>
    </>
  );
}
