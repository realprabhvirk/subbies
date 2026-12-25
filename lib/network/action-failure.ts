/**
 * What to tell someone when a server action never came back.
 *
 * A server action called from the browser is a fetch. If the connection drops
 * mid-save (lift doors, a tunnel, Low Power Mode pausing the radio), or the
 * tab sat open across a deploy so its action IDs are gone ("Failed to find
 * Server Action", see the Next.js server-actions guide), the call *throws*
 * instead of returning. Uncaught, that either leaves a spinner going forever
 * or lands on the error page, and the form is gone.
 *
 * Callers catch it and show one of these instead, with the form left as it
 * was. Pure, so it runs under plain `node --test`.
 */

export type ActionFailureKind = "offline" | "stale_app" | "network" | "session_expired";

export function classifyActionFailure(error: unknown, online: boolean): ActionFailureKind {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/failed to find server action|server action .* not found/i.test(message)) return "stale_app";
  if (!online) return "offline";
  return "network";
}

export function actionFailureMessage(kind: ActionFailureKind, saved = "Nothing you entered has been lost"): string {
  switch (kind) {
    case "offline":
      return `You're offline. ${saved}. Try again once you're back online.`;
    case "stale_app":
      return `Subbies was updated while this page was open. ${saved}. Refresh the page, then try again.`;
    case "network":
      return `We couldn't reach Subbies. ${saved}. Check your connection and try again.`;
    case "session_expired":
      return `Your session expired. ${saved}: log in again and it'll be waiting for you.`;
  }
}
