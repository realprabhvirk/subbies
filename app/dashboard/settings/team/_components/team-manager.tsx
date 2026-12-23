"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mail, RotateCw, UserPlus, Users, X } from "lucide-react";

import { Card } from "@/app/components/card";
import { Button } from "@/app/components/button";
import { IconButton } from "@/app/components/icon-button";
import { Alert } from "@/app/components/alert";
import { ConfirmDialog } from "@/app/components/confirm-dialog";
import { Field, fieldClasses } from "@/app/components/input";
import { ROLE_DESCRIPTION, ROLE_LABEL, type TeamRole } from "@/lib/team/roles";
import { seatLine, type SeatCount } from "@/lib/team/seats";
import {
  changeTeamMemberRole,
  inviteTeamMember,
  removeTeamMember,
  resendTeamInvite,
  revokeTeamInvite,
  type TeamResult,
} from "../actions";

export interface TeamMemberView {
  id: string;
  email: string;
  role: TeamRole;
  isYou: boolean;
  /** Over the plan's seat limit after a downgrade (0027): no access until a seat frees up. */
  paused?: boolean;
}

export interface TeamInviteView {
  id: string;
  email: string;
  role: "manager" | "member";
  expiresAt: string;
  expired: boolean;
}

function fmtDate(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Brisbane" }).format(new Date(iso));
}

export function TeamManager({
  members,
  invites,
  seats,
  included,
  viewerRole,
}: {
  members: TeamMemberView[];
  invites: TeamInviteView[];
  seats: SeatCount;
  /** The plan includes team members (Business and up). */
  included: boolean;
  viewerRole: TeamRole;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "manager">("member");
  const [removing, setRemoving] = useState<TeamMemberView | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const run = (id: string | null, action: () => Promise<TeamResult>, onOk?: () => void) =>
    start(async () => {
      setBusyId(id);
      setMessage(null);
      const r = await action();
      setBusyId(null);
      if (!r.ok) return setMessage({ ok: false, text: r.error });
      if (r.notice) setMessage({ ok: !r.notice.includes("didn't"), text: r.notice });
      onOk?.();
      router.refresh();
    });

  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    run(null, () => inviteTeamMember(email, role), () => setEmail(""));
  };

  const pct = Math.min(100, Math.round((seats.used / Math.max(seats.limit, 1)) * 100));
  const canInvite = included && seats.canInvite;

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label-caps text-ink-muted">Seats</p>
            <p className="mt-1 font-display text-2xl font-semibold">{seatLine(seats)}</p>
          </div>
          <p className="max-w-sm text-xs text-ink-muted">
            The owner counts as a seat. A pending invite holds a seat until it&apos;s accepted, cancelled or expires.
          </p>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
          <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
        </div>
      </Card>

      {seats.overCap && (
        <Alert tone="info">
          Your plan includes {seats.limit} {seats.limit === 1 ? "seat" : "seats"} and {seats.used} are in use. Everyone
          keeps access, but you can&apos;t send new invites until you&apos;re under the limit. Remove someone, cancel an
          invite, or upgrade in Settings → Billing.
        </Alert>
      )}

      {message && <Alert tone={message.ok ? "success" : "error"}>{message.text}</Alert>}

      {included && (
        <Card>
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-brand" strokeWidth={2} aria-hidden />
            <h2 className="text-base font-semibold">Invite someone</h2>
          </div>
          <form onSubmit={invite} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
            <Field label="Email" htmlFor="invite-email">
              <input
                id="invite-email"
                type="email"
                autoComplete="off"
                required
                maxLength={320}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!canInvite}
                className={fieldClasses()}
                placeholder="name@company.com.au"
              />
            </Field>
            <Field label="Role" htmlFor="invite-role">
              <select
                id="invite-role"
                value={role}
                onChange={(e) => setRole(e.target.value === "manager" ? "manager" : "member")}
                disabled={!canInvite}
                className={fieldClasses()}
              >
                <option value="member">Member</option>
                <option value="manager">Manager</option>
              </select>
            </Field>
            <Button type="submit" disabled={!canInvite || !email.trim()} pending={pending && busyId === null}>
              <Mail className="h-4 w-4" strokeWidth={2} aria-hidden />
              Send invite
            </Button>
          </form>
          <p className="mt-3 text-xs text-ink-muted">
            <span className="font-semibold text-ink">{ROLE_LABEL[role]}:</span> {ROLE_DESCRIPTION[role]}
          </p>
          {!seats.canInvite && !seats.overCap && (
            <p className="mt-2 text-xs text-ink-muted">Every seat is taken. Remove someone or cancel an invite to free one.</p>
          )}
        </Card>
      )}

      <Card padded={false}>
        <div className="flex items-center gap-2 px-card pt-5 sm:px-6">
          <Users className="h-5 w-5 text-brand" strokeWidth={2} aria-hidden />
          <h2 className="text-base font-semibold">Members</h2>
        </div>
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {members.map((m) => {
            const locked = m.role === "owner" || m.isYou;
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-card py-3.5 sm:px-6">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="break-all text-sm font-semibold text-ink">
                    {m.email}
                    {m.isYou && <span className="ml-2 text-xs font-normal text-ink-muted">You</span>}
                  </p>
                  {m.paused && (
                    <p className="mt-0.5 text-xs font-medium text-attention">
                      Paused: over your plan&apos;s seat limit. They can&apos;t sign in to the dashboard until a seat frees up or you upgrade.
                    </p>
                  )}
                </div>
                {locked ? (
                  <span className="text-sm font-medium text-ink-muted">{ROLE_LABEL[m.role]}</span>
                ) : (
                  <label className="flex items-center gap-2">
                    <span className="sr-only">Role for {m.email}</span>
                    <select
                      value={m.role}
                      disabled={pending}
                      onChange={(e) => run(m.id, () => changeTeamMemberRole(m.id, e.target.value))}
                      className={`${fieldClasses()} !min-h-10 !w-36 !py-1.5`}
                    >
                      <option value="member">Member</option>
                      <option value="manager">Manager</option>
                    </select>
                  </label>
                )}
                {!locked ? (
                  <IconButton
                    tone="danger"
                    onClick={() => {
                      setRemoveError(null);
                      setRemoving(m);
                    }}
                    disabled={pending}
                    aria-label={`Remove ${m.email} from the team`}
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </IconButton>
                ) : (
                  <span aria-hidden className="w-11" />
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {invites.length > 0 && (
        <Card padded={false}>
          <div className="flex items-center gap-2 px-card pt-5 sm:px-6">
            <Mail className="h-5 w-5 text-brand" strokeWidth={2} aria-hidden />
            <h2 className="text-base font-semibold">Pending invites</h2>
          </div>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-card py-3.5 sm:px-6">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="break-all text-sm font-semibold text-ink">{i.email}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {ROLE_LABEL[i.role]} · {i.expired ? "Expired" : `Expires ${fmtDate(i.expiresAt)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => run(i.id, () => resendTeamInvite(i.id))}
                    disabled={pending}
                    pending={pending && busyId === i.id}
                  >
                    <RotateCw className="h-4 w-4" strokeWidth={2} aria-hidden />
                    Resend
                  </Button>
                  <IconButton
                    tone="danger"
                    onClick={() => run(i.id, () => revokeTeamInvite(i.id))}
                    disabled={pending}
                    aria-label={`Cancel the invite to ${i.email}`}
                  >
                    <X className="h-4 w-4" strokeWidth={2} />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {viewerRole === "manager" && (
        <p className="text-xs text-ink-muted">Billing and deleting the company are for the owner only.</p>
      )}

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.email}?`}
          confirmLabel="Remove from team"
          pendingLabel="Removing…"
          pending={pending}
          error={removeError}
          onClose={() => setRemoving(null)}
          onConfirm={() =>
            start(async () => {
              const r = await removeTeamMember(removing.id);
              if (!r.ok) return setRemoveError(r.error);
              setRemoving(null);
              router.refresh();
            })
          }
        >
          <p>They lose access straight away. Their past activity stays on record. You can invite them again later.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
