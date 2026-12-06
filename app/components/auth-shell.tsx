import Link from "next/link";
import Image from "next/image";

import { Check, CircleCheck } from "lucide-react";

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
 */
export function AuthShell({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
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
        <div className="flex min-h-screen flex-col px-(--page-padding) py-6 sm:px-10 lg:py-8">
          <header className="lg:hidden">
            <Link href="/" prefetch={false} aria-label="Subbies home" className="inline-block rounded-md">
              <Logo size="brand" priority />
            </Link>
          </header>

          <div className="flex flex-1 items-center justify-center py-12">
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
        {!wide && (
          <div aria-hidden className="pop-in flex w-fit items-center gap-3 self-end rounded-full border border-white/15 bg-white/10 py-2 pl-2 pr-5 text-sidebar-ink shadow-xl backdrop-blur-md [--anim-delay:700ms]">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-approved text-white">
              <CircleCheck className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <span className="text-sm font-semibold">Harbour Concreting cleared for site</span>
          </div>
        )}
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
