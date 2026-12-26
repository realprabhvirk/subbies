"use client";

import { useEffect } from "react";

import { warmClient } from "@/lib/supabase/client";

/**
 * On pages whose form talks to Supabase: fetch the library at the first tap
 * or keystroke, so it's there by the time the form is sent. Renders nothing.
 */
export function WarmSupabase() {
  useEffect(() => {
    const events = ["pointerdown", "keydown", "focusin"] as const;
    const stop = () => events.forEach((e) => window.removeEventListener(e, start));
    const start = () => {
      stop();
      warmClient();
    };
    events.forEach((e) => window.addEventListener(e, start, { passive: true }));
    return stop;
  }, []);

  return null;
}
