import Link from "next/link";
import Image from "next/image";

import { Check } from "lucide-react";

import { PreloadPhoto } from "@/app/components/preload-photo";
import { Logo } from "@/app/components/logo";
import { WarmSupabase } from "@/app/components/warm-supabase";

const PERKS = ["Contractors upload from any phone", "Reminders before anything expires", "See who's cleared for every site"];

/**
 * The shared frame for login, signup, the password screens and plan selection.
 *
 * Form on the left on cream; on desktop, a dark photo panel on the right with
 * the logo and the tagline. On a phone the panel is dropped entirely: the form
 * is the job, and the logo sits above it instead.
 *
 * `wide` is for pages that need room (plan selection's three cards): the panel
 * only appears from 1280px up and is narrower, and the page supplies its own
 * header and footer.
 *
 * `artwork` (login only, for now): on a phone, instead of the bare logo
 * header, the same site photo runs as a band across the top with the logo on
 * it, and the form sits low in the screen where a thumb reaches it. Desktop
 * is unchanged.
 */
export function AuthShell({
  children,
  wide = false,
  artwork = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
  artwork?: boolean;
}) {
  return (
    <main
      className={
        wide
          ? "min-h-screen xl:grid xl:grid-cols-[minmax(0,1fr)_26rem]"
          : // artwork: a flat cream ground, covering the body's decorative
            // top-right glow (app-wide, in globals.css) on this page.
            `min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] ${artwork ? "bg-canvas" : ""}`
      }
    >
      {/* Every form in the narrow frame signs in, signs up or resets through Supabase. */}
      {!wide && <WarmSupabase />}
      {wide ? (
        <div className="min-w-0">{children}</div>
      ) : (
        <div
          className={`flex min-h-screen flex-col px-(--page-padding) pb-6 sm:px-10 lg:py-8 ${
            artwork ? "min-h-dvh pt-0 lg:min-h-screen" : "pt-6"
          }`}
        >
          {artwork ? (
            <PhotoBand />
          ) : (
            <header className="lg:hidden">
              <Link href="/" prefetch={false} aria-label="Subbies home" className="inline-block rounded-md">
                <Logo size="brand" priority />
              </Link>
            </header>
          )}

          <div
            className={`flex flex-1 justify-center ${
              artwork ? "items-end pt-8 pb-10 lg:items-center lg:py-12" : "items-center py-12"
            }`}
          >
            <div className="w-full max-w-md">{children}</div>
          </div>

          <footer className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
            <span>© {new Date().getFullYear()} Subbies</span>
            {/* prefetch off: these are rarely visited from here, and
                prefetching them would pull marketing-route code into every
                auth page load. */}
            <Link href="/privacy" prefetch={false} className="hover:text-ink hover:underline">
              Privacy
            </Link>
            <Link href="/terms" prefetch={false} className="hover:text-ink hover:underline">
              Terms
            </Link>
            <Link href="/contact" prefetch={false} className="hover:text-ink hover:underline">
              Contact
            </Link>
          </footer>
        </div>
      )}

      <PhotoPanel wide={wide} />
    </main>
  );
}

/**
 * Phone-only (hidden from 1024px, where the side panel takes over): the site
 * photo bled edge to edge across the top, with the logo and tagline on it.
 * Lazy by default, so a desktop browser, where it's display:none, never
 * fetches it; on a phone, where it's the first thing on screen, it's preloaded.
 */
function PhotoBand() {
  const sizes = "(min-width: 1024px) 1px, 100vw";
  return (
    <div
      data-surface="sidebar"
      className="relative -mx-(--page-padding) h-[clamp(13rem,34dvh,20rem)] overflow-hidden bg-sidebar-bg sm:-mx-10 lg:hidden"
    >
      <PreloadPhoto
        src="/marketing/hero-construction.webp"
        sizes={sizes}
        media="(max-width: 1023.98px)"
      />
      <Image
        src="/marketing/hero-construction.webp"
        alt=""
        fill
        sizes={sizes}
        fetchPriority="high"
        className="object-cover object-[50%_62%]"
      />
      {/* Legibility wash, top only: measured without it, the white logo on
          this sky is ~3.5:1. The tagline sits on the dark roofline (~17:1)
          and needs none, so the rest of the photo is left alone. */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-2/5 bg-gradient-to-b from-sidebar-bg/70 to-transparent"
      />
      <div className="relative flex h-full flex-col justify-between px-(--page-padding) pt-5 pb-6 sm:px-10">
        <Link href="/" prefetch={false} aria-label="Subbies home" className="self-start rounded-md">
          <Logo tone="inverse" size="brand" priority />
        </Link>
        <p className="font-display text-xl font-bold leading-tight tracking-display text-sidebar-ink">
          Compliance builds progress.
        </p>
      </div>
    </div>
  );
}

/** Decorative: an existing optimised photo under a dark wash, the logo, the tagline. */
function PhotoPanel({ wide }: { wide: boolean }) {
  const sizes = wide ? "(min-width: 1280px) 26rem, 1px" : "(min-width: 1024px) 52vw, 1px";
  return (
    <aside
      data-surface="sidebar"
      // Pinned to the viewport: on a tall page (signup's long form) the panel
      // would otherwise stretch to the full page height and push the tagline
      // below the fold.
      className={`relative hidden overflow-hidden bg-sidebar-bg ${
        wide ? "xl:sticky xl:top-0 xl:block xl:h-screen xl:self-start" : "lg:sticky lg:top-0 lg:block lg:h-screen lg:self-start"
      }`}
    >
      <PreloadPhoto
        src="/marketing/hero-construction.webp"
        sizes={sizes}
        media={wide ? "(min-width: 1280px)" : "(min-width: 1024px)"}
      />
      <Image
        src="/marketing/hero-construction.webp"
        alt=""
        fill
        sizes={sizes}
        className="object-cover object-[65%_center]"
      />
      {/* Legibility wash, kept because it's measured as needed: without it
          the logo on this sky is ~4:1 and the tagline's brightest pixels
          drop to ~1:1 where it crosses the horizon. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-b from-sidebar-bg/85 via-sidebar-bg/40 to-sidebar-bg/95"
      />
      <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
        <Link href="/" prefetch={false} aria-label="Subbies home" className="self-start rounded-md">
          <Logo tone="inverse" height={40} />
        </Link>
        <div>
          <p className="rise max-w-md font-display text-4xl font-bold leading-[1.05] tracking-display text-sidebar-ink [--anim-delay:200ms] xl:text-[3.25rem]">
            Compliance builds progress.
          </p>
          {!wide && (
            <ul className="rise mt-7 space-y-3 text-base text-sidebar-ink [--anim-delay:320ms]">
              {PERKS.map((p) => (
                <li key={p} className="flex items-center gap-3">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-white/15">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
