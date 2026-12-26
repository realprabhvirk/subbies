import Link from "next/link";

import { Logo } from "@/app/components/logo";
import { CONTAINER } from "./ui";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/contact", label: "Contact" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/#faq", label: "Questions" },
      { href: "/login", label: "Log in" },
      { href: "/signup", label: "Create account" },
    ],
  },
];

/** Quiet white footer on the shared container. Only links that go somewhere. */
export function MarketingFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className={`${CONTAINER} grid gap-12 py-16 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)] lg:py-20`}>
        <div className="max-w-sm">
          <Logo size="brand" />
          <p className="mt-5 text-sm text-ink-muted">
            Contractor compliance for Australian builders and trade businesses.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="label-caps text-ink-muted">{col.title}</p>
              <ul className="mt-3">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="inline-flex min-h-11 items-center text-sm font-medium text-ink transition-colors hover:text-spark"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className={`${CONTAINER} flex flex-wrap items-center justify-between gap-2 border-t border-line py-6 text-xs text-ink-muted`}>
        <p>© {new Date().getFullYear()} Subbies</p>
        <p>Prices in AUD.</p>
      </div>
    </footer>
  );
}
