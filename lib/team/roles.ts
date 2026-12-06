/**
 * Team roles (Phase 5). The database enforces them (RLS and the SECURITY
 * DEFINER RPCs in migration 0024); these helpers only decide what the app
 * shows and which server actions refuse early with a clear message.
 */
export type TeamRole = "owner" | "manager" | "member";

export const TEAM_ROLES: readonly TeamRole[] = ["owner", "manager", "member"];

/** Roles that can be given by invite or role change (never owner). */
export const ASSIGNABLE_ROLES: readonly Exclude<TeamRole, "owner">[] = ["manager", "member"];

export const ROLE_LABEL: Record<TeamRole, string> = {
  owner: "Owner",
  manager: "Manager",
  member: "Member",
};

export const ROLE_DESCRIPTION: Record<Exclude<TeamRole, "owner">, string> = {
  manager: "Everything except billing and deleting the company. Can invite and remove people.",
  member: "Can view everything, review documents, upload photos and send onboarding requests.",
};

export function isTeamRole(value: unknown): value is TeamRole {
  return value === "owner" || value === "manager" || value === "member";
}

export function isAssignableRole(value: unknown): value is Exclude<TeamRole, "owner"> {
  return value === "manager" || value === "member";
}

/** Owner or manager: company setup, projects, document types, the team. */
export function canManage(role: TeamRole | null | undefined): boolean {
  return role === "owner" || role === "manager";
}

/** Billing, plan changes and deleting the company. */
export function isOwner(role: TeamRole | null | undefined): boolean {
  return role === "owner";
}

export const MANAGER_ONLY_MESSAGE = "Only the owner or a manager can do that.";
export const OWNER_ONLY_MESSAGE = "Only the account owner can manage billing.";
