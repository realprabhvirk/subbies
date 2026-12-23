import "server-only";

import { createClient } from "@/lib/supabase/server";

export interface SeatPause {
  companyName: string;
  seatLimit: number | null;
}

/**
 * Whether the signed-in user is a team member whose seat is paused because
 * the company's plan now has fewer seats than people (migration 0027). The
 * database already gives them no company; this only says why, so the
 * dashboard can explain instead of offering to create a new company.
 * null for everyone else, and before 0027 is applied.
 */
export async function getSeatPause(): Promise<SeatPause | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("my_team_seat")
    .maybeSingle<{ company_name: string; role: string; has_seat: boolean; seat_limit: number | null }>();
  if (error || !data || data.has_seat !== false) return null;
  return { companyName: data.company_name, seatLimit: data.seat_limit };
}
