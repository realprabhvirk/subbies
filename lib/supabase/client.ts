import type { AuthError, SupabaseClient } from "@supabase/supabase-js";

import { sessionAccessToken, sessionCookieName, sessionCookieNames } from "./local-session";

/**
 * Supabase in the browser. Same calls as the real client, but the library
 * itself (about 66 KB on the wire) is only downloaded when one is made, so
 * pages that merely contain a sign-out button or a login form don't pay for
 * it up front.
 *
 * If the download fails, each call answers the way the library does when it
 * can't reach the server: an `error` in the result, never a throw. Callers'
 * existing error handling covers both.
 */
type Real = SupabaseClient;
type Auth = Real["auth"];
type Bucket = ReturnType<Real["storage"]["from"]>;

const load = async () => (await import("./browser-client")).createClient();

/** Starts the download early, so the click that needs it doesn't wait. A failure is retried on use. */
export function warmClient(): void {
  import("./browser-client").catch(() => {});
}

function unreachable(cause: unknown): AuthError {
  console.error("supabase: client library didn't load", cause);
  return Object.assign(new Error("Failed to fetch"), {
    name: "AuthRetryableFetchError",
    status: 0,
    code: undefined,
  }) as unknown as AuthError;
}

/** Runs `call` on the real client; if that can't be downloaded, returns `failed(error)`. */
async function lazily<T>(
  call: (client: Real) => PromiseLike<T>,
  failed: (error: AuthError) => unknown,
): Promise<T> {
  let client: Real;
  try {
    client = await load();
  } catch (cause) {
    return failed(unreachable(cause)) as T;
  }
  return call(client);
}

/**
 * Sign-out has to work even when the library can't be downloaded. The real
 * signOut clears this device's session whether or not the server answers, so
 * this does too, and asks the server to end the session if it can be reached.
 */
function signOutWithoutLibrary(): void {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const base = sessionCookieName(url);
  const token = sessionAccessToken(document.cookie, base);
  for (const name of sessionCookieNames(document.cookie, base)) {
    document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${
      process.env.NODE_ENV === "production" ? "; Secure" : ""
    }`;
  }
  if (!token) return;
  fetch(`${url}/auth/v1/logout?scope=global`, {
    method: "POST",
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
    keepalive: true,
  }).catch(() => {});
}

const noUser = (error: AuthError) => ({ data: { user: null, session: null }, error });
const noData = (error: AuthError) => ({ data: null, error });

export function createClient() {
  return {
    auth: {
      getUser: (): ReturnType<Auth["getUser"]> => lazily((c) => c.auth.getUser(), noUser),
      signUp: (credentials: Parameters<Auth["signUp"]>[0]): ReturnType<Auth["signUp"]> =>
        lazily((c) => c.auth.signUp(credentials), noUser),
      signInWithPassword: (
        credentials: Parameters<Auth["signInWithPassword"]>[0],
      ): ReturnType<Auth["signInWithPassword"]> =>
        lazily((c) => c.auth.signInWithPassword(credentials), noUser),
      signInWithOAuth: (
        credentials: Parameters<Auth["signInWithOAuth"]>[0],
      ): ReturnType<Auth["signInWithOAuth"]> =>
        lazily((c) => c.auth.signInWithOAuth(credentials), (error) => ({
          data: { provider: credentials.provider, url: null },
          error,
        })),
      resend: (credentials: Parameters<Auth["resend"]>[0]): ReturnType<Auth["resend"]> =>
        lazily((c) => c.auth.resend(credentials), noUser),
      resetPasswordForEmail: (
        email: string,
        options?: Parameters<Auth["resetPasswordForEmail"]>[1],
      ): ReturnType<Auth["resetPasswordForEmail"]> =>
        lazily((c) => c.auth.resetPasswordForEmail(email, options), noData),
      signOut: (): ReturnType<Auth["signOut"]> =>
        lazily((c) => c.auth.signOut(), (error) => {
          signOutWithoutLibrary();
          return { error };
        }),
    },
    storage: {
      from: (bucket: string) => ({
        uploadToSignedUrl: (
          ...args: Parameters<Bucket["uploadToSignedUrl"]>
        ): ReturnType<Bucket["uploadToSignedUrl"]> =>
          lazily((c) => c.storage.from(bucket).uploadToSignedUrl(...args), noData),
      }),
    },
    from: (table: string) => ({
      insert: (row: Record<string, unknown>): Promise<{ error: { message: string } | null }> =>
        lazily((c) => c.from(table).insert(row), noData),
    }),
  };
}
