/**
 * Seat usage, the same rule as subbies_assert_can_add('seats') in 0024:
 * members plus open, unexpired invites. The owner counts as a seat.
 */
export interface SeatCount {
  used: number;
  limit: number;
  /** A seat is free for a new invite. */
  canInvite: boolean;
  /** Over the cap, e.g. after a downgrade: nobody is removed, but no new invites. */
  overCap: boolean;
}

export interface InviteLike {
  accepted_at: string | null;
  revoked_at: string | null;
  expires_at: string;
}

export function isOpenInvite(invite: InviteLike, now: Date = new Date()): boolean {
  return invite.accepted_at === null && invite.revoked_at === null && new Date(invite.expires_at) > now;
}

export function seatUsage(memberCount: number, invites: InviteLike[], limit: number, now: Date = new Date()): SeatCount {
  const used = memberCount + invites.filter((i) => isOpenInvite(i, now)).length;
  return { used, limit, canInvite: used < limit, overCap: used > limit };
}

/** "3 of 5 seats" */
export function seatLine(count: Pick<SeatCount, "used" | "limit">): string {
  return `${count.used} of ${count.limit} ${count.limit === 1 ? "seat" : "seats"}`;
}
