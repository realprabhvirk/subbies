/**
 * Reading and clearing the Supabase auth cookies without the Supabase
 * library, for the one case where it can't be downloaded (see ./client).
 * Pure, so it can be tested; the cookie format is @supabase/ssr's.
 */

/** Name the library stores the session under, e.g. "sb-abcd-auth-token". */
export function sessionCookieName(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
}

function parse(cookieHeader: string): [string, string][] {
  return cookieHeader.split(/;\s*/).flatMap((pair): [string, string][] => {
    const eq = pair.indexOf("=");
    return eq < 1 ? [] : [[pair.slice(0, eq), pair.slice(eq + 1)]];
  });
}

/** Every cookie belonging to the session: whole, in chunks (".0"), and "-code-verifier". */
export function sessionCookieNames(cookieHeader: string, base: string): string[] {
  return parse(cookieHeader)
    .map(([name]) => name)
    .filter((name) => name === base || name.startsWith(`${base}.`) || name.startsWith(`${base}-`));
}

/** The session's access token, or null if there isn't one we can read. */
export function sessionAccessToken(cookieHeader: string, base: string): string | null {
  const cookies = new Map(parse(cookieHeader));
  let value = cookies.get(base) ?? "";
  for (let i = 0; !cookies.has(base) && cookies.has(`${base}.${i}`); i++) {
    value += cookies.get(`${base}.${i}`);
  }
  try {
    const json = value.startsWith("base64-")
      ? new TextDecoder().decode(
          Uint8Array.from(atob(value.slice(7).replace(/-/g, "+").replace(/_/g, "/")), (c) =>
            c.charCodeAt(0),
          ),
        )
      : decodeURIComponent(value);
    const token = (JSON.parse(json) as { access_token?: unknown }).access_token;
    return typeof token === "string" ? token : null;
  } catch {
    return null;
  }
}
