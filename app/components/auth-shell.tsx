import Link from "next/link";
import Image from "next/image";

import { Check } from "lucide-react";

import { Logo } from "@/app/components/logo";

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
          : "min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
      }
    >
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
 * fetches it; fetchPriority lifts it on a phone, where it's the first thing
 * on screen.
 */
function PhotoBand() {
  return (
    <div
      data-surface="sidebar"
      className="relative -mx-(--page-padding) mb-2 h-[clamp(13rem,34dvh,20rem)] overflow-hidden rounded-b-[1.75rem] bg-sidebar-bg sm:-mx-10 lg:hidden"
    >
      <Image
        src="/marketing/hero-construction.webp"
        alt=""
        fill
        sizes="(min-width: 1024px) 1px, 100vw"
        fetchPriority="high"
        className="object-cover object-[50%_62%]"
      />
      {/* A wash only where text sits (top for the logo, bottom for the
          tagline), so the photo itself reads through the middle. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-b from-sidebar-bg/70 via-transparent to-sidebar-bg/80"
      />
      <div className="relative flex h-full flex-col justify-between px-(--page-padding) pt-5 pb-6 sm:px-10">
        <Link href="/" prefetch={false} aria-label="Subbies home" className="self-start rounded-md">
          <Logo tone="inverse" size="brand" priority />
        </Link>
        <p className="font-display text-2xl font-bold leading-tight tracking-display text-sidebar-ink">
          Compliance builds progress.
        </p>
      </div>
    </div>
  );
}

/** Decorative: an existing optimised photo under a dark wash, the logo, the tagline. */
function PhotoPanel({ wide }: { wide: boolean }) {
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
      <Image
        src="/marketing/hero-construction.webp"
        alt=""
        fill
        sizes={wide ? "(min-width: 1280px) 26rem, 1px" : "(min-width: 1024px) 52vw, 1px"}
        className="object-cover object-[65%_center]"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-b from-sidebar-bg/85 via-sidebar-bg/40 to-sidebar-bg/95"
      />
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-spark opacity-35 blur-3xl" />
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
