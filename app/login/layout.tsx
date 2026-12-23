import type { Metadata, Viewport } from "next";

import { AuthShell } from "@/app/components/auth-shell";

// The page itself is a client component, so its metadata lives here.
// Auth pages carry nothing worth indexing, so they're kept out of search.
export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to Subbies to review and track your contractors' compliance documents.",
  robots: { index: false, follow: false },
};

/**
 * Browser chrome matches what's at the top of the screen: on a phone that's
 * the dark photo band (sidebar-bg), on desktop the cream form column
 * (canvas). Hex because theme-color doesn't take CSS variables.
 *
 * resizes-content: on Chrome for Android the page shrinks to sit above the
 * keyboard instead of sliding under it (iOS ignores this; the login page
 * handles that case itself).
 */
export const viewport: Viewport = {
  themeColor: [
    { media: "(max-width: 1023px)", color: "#09101a" },
    { media: "(min-width: 1024px)", color: "#faf5ee" },
  ],
  interactiveWidget: "resizes-content",
};

/**
 * The auth frame is rendered here, on the server, rather than inside the
 * (client) page: the product panel is static, so as server HTML it costs no
 * JavaScript at all.
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AuthShell artwork>{children}</AuthShell>;
}
