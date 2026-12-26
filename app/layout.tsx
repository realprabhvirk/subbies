import type { Metadata } from "next";
import { Geist_Mono, Manrope } from "next/font/google";
import "./globals.css";

import { getSiteUrl } from "@/lib/site-url";

/*
  Two faces, both variable and served from our own domain by next/font:
  - Manrope for everything you read: headings 700/800, body 400/500, labels 600.
  - Geist Mono for bare figures only (dates, counts, ABNs, money), where digits
    have to line up. Never for words.
  Only Manrope is preloaded: the figures appear in the fallback for a moment
  rather than hold up the page.
*/
const sans = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
  preload: false,
});

const siteUrl = getSiteUrl();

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
    "Collect insurance, licences and workers comp from your subcontractors, and see who's cleared for site.",
  openGraph: {
    type: "website",
    siteName: "Subbies",
    locale: "en_AU",
    title: "Subbies: cleared for site, without the chase",
    description:
      "Collect insurance, licences and workers comp from your subcontractors, and see who's cleared for site.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Subbies: cleared for site, without the chase",
    description:
      "Collect insurance, licences and workers comp from your subcontractors, and see who's cleared for site.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} h-full`}
      data-scroll-behavior="smooth"
    >
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
