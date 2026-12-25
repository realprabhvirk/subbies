import { unstable_rethrow } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import {
  actionFailureMessage,
  classifyActionFailure,
  type ActionFailureKind,
} from "@/lib/network/action-failure";

/** Fired when a guarded action failed because the session had expired; SessionResume shows the log-in banner. */
export const SESSION_EXPIRED_EVENT = "subbies:session-expired";

/**
 * True only when the auth server answered and there is no session. A request
 * that couldn't reach it (offline) is not "expired".
 */
export async function sessionIsGone(): Promise<boolean> {
  try {
    const { data, error } = await createClient().auth.getUser();
    if (data.user) return false;
    if (!error) return true;
    return error.name === "AuthSessionMissingError" || error.status === 401 || error.status === 403;
  } catch {
    return false;
  }
}

/**
 * Runs a server action from the browser and turns a *thrown* failure (the
 * connection dropped, the tab outlived a deploy, or the session expired so
 * the request was bounced to /login) into a message instead of a dead
 * spinner or the error page. Next's own redirect/notFound signals are
 * re-thrown untouched. Results the action returns (including its own errors)
 * pass straight through.
 *
 * `signedIn: true` for actions behind login: a failure then checks whether
 * the session is still there, so an expired one is named as such.
 */
export async function guardAction<R>(
  run: () => Promise<R>,
  onFailure: (message: string) => R,
  saved?: string,
  options: { signedIn?: boolean } = {},
): Promise<R> {
  try {
    return await run();
  } catch (error) {
    unstable_rethrow(error);
    const online = typeof navigator === "undefined" ? true : navigator.onLine;
    let kind: ActionFailureKind = classifyActionFailure(error, online);
    if (options.signedIn && kind === "network") {
      if (await sessionIsGone()) {
        kind = "session_expired";
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      }
    }
    console.error("server action did not complete", { kind });
    return onFailure(actionFailureMessage(kind, saved));
  }
}
