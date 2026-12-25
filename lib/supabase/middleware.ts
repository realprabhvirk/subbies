import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { hasSupabaseAuthCookie } from "@/lib/network/resume-logic";

/**
 * Refreshes the Supabase auth session on every request and applies an
 * optimistic redirect for the authenticated area.
 *
 * The real authorization checks live next to the data (see lib/supabase/dal.ts
 * and the RLS policies). This is only a fast first gate so unauthenticated
 * users never see the dashboard shell flash.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
      cookieOptions: { secure: process.env.NODE_ENV === "production" },
    },
  );

  // IMPORTANT: do not run code between createServerClient and the auth call.
  //
  // getClaims() verifies the JWT signature locally via WebCrypto against a
  // cached JWKS when the project uses asymmetric signing keys, so this gate
  // costs no network round trip — it used to call getUser(), which hit the
  // auth server on every single request to every dashboard page. On a project
  // still using a symmetric JWT secret it falls back to a server call, which
  // is exactly the previous behaviour.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? claimsData.claims : null;

  const { pathname } = request.nextUrl;

  if (
    !user &&
    (pathname.startsWith("/dashboard") ||
      pathname.startsWith("/onboarding") ||
      pathname.startsWith("/billing"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // The whole place, query included (?tab=billing), so logging back in
    // after an expired session lands exactly where they were.
    const back = `${pathname}${request.nextUrl.search}`;
    url.search = "";
    url.searchParams.set("redirectTo", back);
    // They had a session cookie that no longer verifies: it expired. The
    // login page says so instead of treating them as a stranger.
    if (hasSupabaseAuthCookie(request.cookies.getAll().map((c) => c.name))) {
      url.searchParams.set("reason", "expired");
    }
    return NextResponse.redirect(url);
  }

  if (user && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
