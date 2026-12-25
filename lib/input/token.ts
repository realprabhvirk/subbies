/**
 * Link tokens (team invites, contractor upload links) arrive in the URL path,
 * and URLs get copied with junk attached: a trailing full stop from the end
 * of a sentence, a closing bracket, quotes, a stray space (%20).
 *
 * This only peels that wrapping off. It never changes the token's own
 * characters, and every caller still runs its exact check afterwards
 * (INVITE_TOKEN_PATTERN, an exact database match on the upload token, the
 * hashed single-use invite RPC), so a token is accepted only if it was
 * already right underneath.
 */

const MAX_TOKEN_RAW = 256;

export function cleanPastedToken(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > MAX_TOKEN_RAW) return "";
  let s = raw;
  if (s.includes("%")) {
    try {
      s = decodeURIComponent(s);
    } catch {
      // malformed escape: leave it, the exact check refuses it
    }
  }
  return s
    .trim()
    .replace(/^["'(<\[{]+/, "")
    .replace(/["')>\]}.,;:!?]+$/, "")
    .trim();
}
