import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Mona_Sans } from "next/font/google";
import "./globals.css";

import { getSiteUrl } from "@/lib/site-url";

/*
  Two faces:
  - Mona Sans (variable) for everything you read: body, UI, tables, figures
    in rows. Normal width.
  - Bricolage Grotesque (variable, optical size axis) for headings, big
    numbers and the wordmark. It gives the product its personality; the
    optical size axis keeps it tight at hero sizes and open at card titles.
  Only the latin subset is preloaded. Reference data (dates, ABNs, counts)
  used to be set in JetBrains Mono; it read like a terminal, so it's now
  Mona Sans with lining figures (see .font-mono in globals.css).
*/
const sans = Mona_Sans({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-mona",
  display: "swap",
});

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  variable: "--font-bricolage",
  display: "swap",
});

const siteUrl = getSiteUrl();

/*
  Android Chrome: the on-screen keyboard resizes the page instead of sliding
  over it, so a form's primary button and bottom sheets stay reachable above
  the keys (iOS does the equivalent per component, see useKeyboardInset).
*/
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  // One canonical host (NEXT_PUBLIC_APP_URL) drives absolute URLs for OG tags,
  // the sitemap and canonicals. Left undefined locally/in preview, where the
  // current origin is the right answer.
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: {
    default: "Subbies",
    template: "%s · Subbies",
  },
  description:
    "Collect, review, and track contractor compliance documents without chasing paperwork.",
  openGraph: {
    type: "website",
    siteName: "Subbies",
    title: "Subbies: contractor compliance, without the chasing",
    description:
      "Collect, review, and track contractor compliance documents without chasing paperwork.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Subbies: contractor compliance, without the chasing",
    description:
      "Collect, review, and track contractor compliance documents without chasing paperwork.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable} h-full`}
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
