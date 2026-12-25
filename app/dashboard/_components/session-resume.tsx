"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { WifiOff } from "lucide-react";

import { Alert } from "@/app/components/alert";
import { useOnline } from "@/app/components/use-form-draft";
import { SESSION_EXPIRED_EVENT, sessionIsGone } from "@/app/components/guard-action";
import { reloginHref, shouldRevalidateOnReturn } from "@/lib/network/resume-logic";

/**
 * Coming back to a dashboard tab after a while (scenario 12: "three days
 * later, same screen"). When the tab has been hidden for a real absence:
 *
 * - the session is checked with the auth server (not just the local cookie);
 *   if it has expired, a banner says so and links to log in again, returning
 *   to exactly this page. Nothing is torn down: any form on screen keeps its
 *   values, and its local draft survives the trip through login.
 * - otherwise the page's server data is refreshed in place, so counts and
 *   statuses aren't three days old. Client state (typed values) is kept.
 *
 * Also says plainly when the device is offline, so a save that can't happen
 * isn't a mystery. This is UX only: every server action and RLS policy still
 * checks the session itself.
 */
export function SessionResume() {
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const [expired, setExpired] = useState(false);
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    const check = async () => {
      if (!navigator.onLine) return; // the offline banner covers it; checked again on "online"
      if (await sessionIsGone()) {
        setExpired(true);
        return;
      }
      router.refresh();
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        return;
      }
      if (shouldRevalidateOnReturn(hiddenAt.current, Date.now())) void check();
      hiddenAt.current = null;
    };
    // Back online after a drop: data may have moved meanwhile.
    const onOnline = () => void check();
    // A save just bounced because the session had gone.
    const onExpired = () => setExpired(true);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    };
  }, [router]);

  if (expired) {
    const href = reloginHref(pathname, typeof window === "undefined" ? "" : window.location.search);
    return (
      <div className="mb-6" role="alert">
        <Alert
          tone="warning"
          action={
            <a href={href} className="shrink-0 font-semibold underline underline-offset-2">
              Log in again
            </a>
          }
        >
          Your session expired while you were away. Log in again and you&apos;ll
          come straight back here. Anything you were typing is kept on this device.
        </Alert>
      </div>
    );
  }

  if (!online) {
    return (
      <div className="mb-6" role="status">
        <div className="flex items-start gap-2.5 rounded-md border border-attention-line bg-attention-bg/70 px-4 py-3.5 text-sm text-attention">
          <WifiOff className="mt-0.5 h-4.5 w-4.5 shrink-0" strokeWidth={2.25} aria-hidden />
          <span>You&apos;re offline. You can keep working; saving will wait until you&apos;re back online.</span>
        </div>
      </div>
    );
  }

  return null;
}
