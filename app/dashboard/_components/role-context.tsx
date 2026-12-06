"use client";

import { createContext, useContext } from "react";

import { canManage, type TeamRole } from "@/lib/team/roles";

/**
 * The signed-in user's role, for hiding controls a role can't use. Display
 * only: every action is enforced on the server and in the database (0024).
 * Defaults to owner so components rendered outside the dashboard shell (and
 * single-user companies) behave exactly as before Phase 5.
 */
const RoleContext = createContext<TeamRole>("owner");

export function RoleProvider({ role, children }: { role: TeamRole; children: React.ReactNode }) {
  return <RoleContext.Provider value={role}>{children}</RoleContext.Provider>;
}

export function useRole(): TeamRole {
  return useContext(RoleContext);
}

export function useCanManage(): boolean {
  return canManage(useContext(RoleContext));
}

/** Renders its children for owners and managers only. */
export function ManagerOnly({ children }: { children: React.ReactNode }) {
  return useCanManage() ? <>{children}</> : null;
}
