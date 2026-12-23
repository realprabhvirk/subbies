/**
 * Who the project activity feed says did something.
 *
 * Pure and dependency-free so it runs under plain `node --test`.
 *
 * - The signed-in user's own events: "You".
 * - A teammate's: their email when the viewer is an owner or manager (who
 *   can already see the team's emails on the team page), otherwise their
 *   role ("The owner", "A manager", "A member"), so a member isn't shown
 *   addresses they couldn't see before.
 * - Someone no longer on the team: "A former team member".
 * - No user: "Contractor" for a token upload, otherwise "Subbies" (the
 *   daily job).
 */
export type ActorRole = "owner" | "manager" | "member";

export interface ActorDirectoryEntry {
  role: ActorRole;
  /** Only present when the viewer may see teammates' emails. */
  email?: string | null;
}

const ROLE_PHRASE: Record<ActorRole, string> = {
  owner: "The owner",
  manager: "A manager",
  member: "A member",
};

export function actorLabel(
  row: { actorUserId: string | null; eventType: string },
  viewerId: string | null,
  directory: ReadonlyMap<string, ActorDirectoryEntry>,
): string {
  if (!row.actorUserId) return row.eventType === "document_uploaded" ? "Contractor" : "Subbies";
  if (viewerId && row.actorUserId === viewerId) return "You";
  const who = directory.get(row.actorUserId);
  if (!who) return "A former team member";
  if (who.email) return who.email;
  return ROLE_PHRASE[who.role];
}
