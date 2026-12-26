import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getRole, getUser } from "@/lib/supabase/dal";
import { canManage, isTeamRole } from "@/lib/team/roles";
import { actorLabel, type ActorDirectoryEntry } from "@/lib/projects/actor-label";

export interface ActivityEvent {
  id: string;
  eventType: string;
  description: string;
  createdAt: string;
  /** See lib/projects/actor-label.ts: "You", a teammate's email or role, "Contractor" or "Subbies". */
  actor: string;
}

export const ACTIVITY_PAGE = 30;

/**
 * One page of a project's activity, newest first. Cursor = the last event's
 * "created_at|id", so pages never skip or repeat rows that share a timestamp.
 * Filtered by the caller's company as well as by RLS; the caller also checks
 * the project is theirs before showing any of it. Returns [] before
 * migration 0022.
 */
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadProjectActivity(
  projectId: string,
  companyId: string,
  opts: { limit?: number; cursor?: string | null } = {},
): Promise<{ events: ActivityEvent[]; nextCursor: string | null; error: boolean }> {
  // This can run before the ownership check has turned a bad URL away.
  if (!UUID.test(projectId)) return { events: [], nextCursor: null, error: true };
  const limit = Math.min(Math.max(opts.limit ?? ACTIVITY_PAGE, 1), 100);
  const supabase = await createClient();
  let q = supabase
    .from("project_activity")
    .select("id, event_type, description, created_at, actor_user_id, contractor_id")
    .eq("project_id", projectId)
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (opts.cursor) {
    // The cursor comes back from the browser and is spliced into a PostgREST
    // filter, so both halves are held to strict shapes (an ISO timestamp, a
    // UUID): nothing else can ride along into the filter.
    const [at, id] = opts.cursor.split("|");
    if (at && id && ISO_TIMESTAMP.test(at) && UUID.test(id) && !Number.isNaN(Date.parse(at))) {
      q = q.or(`created_at.lt.${at},and(created_at.eq.${at},id.lt.${id})`);
    }
  }

  const [{ data, error }, directory] = await Promise.all([q, loadActorDirectory(supabase)]);
  if (error) {
    const missing = error.code === "42P01" || error.code === "PGRST205";
    if (!missing) console.error("loadProjectActivity failed", { code: error.code });
    return { events: [], nextCursor: null, error: !missing };
  }

  type Row = { id: string; event_type: string; description: string; created_at: string; actor_user_id: string | null; contractor_id: string | null };
  const rows = (data ?? []) as Row[];
  const page = rows.slice(0, limit);
  const me = (await getUser())?.id ?? null;
  const events = page.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    description: r.description,
    createdAt: r.created_at,
    actor: actorLabel({ actorUserId: r.actor_user_id, eventType: r.event_type }, me, directory),
  }));
  const last = page[page.length - 1];
  return { events, nextCursor: rows.length > limit && last ? `${last.created_at}|${last.id}` : null, error: false };
}

/**
 * The team, for naming who did what. Everyone on the team can read the
 * membership rows (user id and role). Emails come from list_company_members,
 * which only owners and managers may call, the same people who see them on
 * the team page. Any failure just falls back to role labels.
 */
async function loadActorDirectory(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, ActorDirectoryEntry>> {
  const directory = new Map<string, ActorDirectoryEntry>();
  const [{ data: members }, listed] = await Promise.all([
    supabase.from("company_members").select("user_id, role"),
    canManage(await getRole()) ? supabase.rpc("list_company_members") : null,
  ]);
  for (const m of (members ?? []) as { user_id: string; role: string }[]) {
    if (isTeamRole(m.role)) directory.set(m.user_id, { role: m.role });
  }
  for (const m of (listed?.data ?? []) as { user_id: string; email: string | null; role: string }[]) {
    if (isTeamRole(m.role)) directory.set(m.user_id, { role: m.role, email: m.email });
  }
  return directory;
}
