import { createBrowserClient } from "@supabase/ssr";

import { fetchWithUploadProgress } from "./upload-progress";

/**
 * The real Supabase browser client. About 66 KB on the wire, so import it
 * through ./client, which loads it on first use. Only the reset-password
 * page, which needs it the moment it opens, imports this directly.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Secure in production; off on http://localhost for local dev.
      cookieOptions: { secure: process.env.NODE_ENV === "production" },
      // Plain fetch, except that a file upload can report how far along it is.
      global: { fetch: fetchWithUploadProgress },
    }
  );
}
