import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  recordContractorActivityAsServer,
  recordProjectActivityAsServer,
  type ProjectEventType,
} from "./activity";

/**
 * Activity recorded by a signed-in user's action (approve, assign, edit).
 *
 * The caller passes the company and user from requireActiveCompany() /
 * requireManager(), never anything from the request. The service-role
 * function still checks that the project, contractor and document belong to
 * that company (migration 0022), and the event is written with the real
 * actor so the feed can say who did it.
 */
export interface ActivityActor {
  companyId: string;
  userId: string | null;
}

export async function recordProjectActivity(
  actor: ActivityActor,
  input: {
    projectId: string;
    eventType: ProjectEventType;
    description: string;
    contractorId?: string | null;
    documentId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await recordProjectActivityAsServer(createAdminClient(), {
      ...input,
      companyId: actor.companyId,
      actorId: actor.userId,
    });
  } catch (err) {
    console.error("project activity: threw", { eventType: input.eventType, err: String(err) });
  }
}

export async function recordContractorActivity(
  actor: ActivityActor,
  input: {
    contractorId: string;
    eventType: ProjectEventType;
    description: string;
    documentId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await recordContractorActivityAsServer(createAdminClient(), {
      ...input,
      companyId: actor.companyId,
      actorId: actor.userId,
    });
  } catch (err) {
    console.error("project activity: threw", { eventType: input.eventType, err: String(err) });
  }
}
