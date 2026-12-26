"use client";

import { memo } from "react";

import { Avatar } from "@/app/components/avatar";
import { ListRow } from "@/app/components/list-row";
import { StatusBadge } from "@/app/components/status-badge";
import type { ContractorStatus } from "@/lib/types";
import { ResendButton } from "./resend-button";

export interface ContractorRowData {
  id: string;
  name: string;
  /** Searched, not shown. */
  contact: string | null;
  trade: string | null;
  email: string;
  status: ContractorStatus;
  /** "Added 3 Oct 2026", worded on the server so its clock and zone decide. */
  added: string;
  approved: number;
  total: number;
  paused: boolean;
  canResend: boolean;
}

/**
 * One contractor on the list. Built here from plain data rather than passed in
 * as server-rendered markup: a long register was sending every row twice, once
 * as HTML and again, spelled out in full, for the browser to rebuild it.
 *
 * Memoised so that typing in the search box only touches rows that come or go.
 */
export const ContractorRow = memo(function ContractorRow({ row }: { row: ContractorRowData }) {
  const pausedTag = row.paused ? (
    <span className="whitespace-nowrap rounded-full bg-attention-bg px-2 py-0.5 text-xs font-semibold text-attention">
      Paused: over plan limit
    </span>
  ) : null;
  const docs =
    row.total > 0 ? (
      <div className="w-28">
        <p className="font-mono text-xs text-ink">
          {row.approved}/{row.total}
          <span className="font-sans text-ink-muted"> approved</span>
        </p>
        <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-tile-approved-disc"
            style={{ width: `${Math.round((row.approved / row.total) * 100)}%` }}
          />
        </div>
      </div>
    ) : (
      <p className="w-28 text-xs text-ink-subtle">No documents</p>
    );

  return (
    <ListRow
      href={`/dashboard/contractors/${row.id}`}
      leading={<Avatar name={row.name} />}
      title={row.name}
      meta={[row.trade, row.email].filter(Boolean).join(" · ")}
      footer={
        <>
          <StatusBadge kind="contractor" status={row.status} size="sm" />
          {pausedTag}
          {docs}
          <span className="whitespace-nowrap font-mono text-xs text-ink-muted">{row.added}</span>
        </>
      }
      trailing={
        <>
          {docs}
          <span className="flex w-52 flex-wrap items-center justify-start gap-1.5">
            <StatusBadge kind="contractor" status={row.status} />
            {pausedTag}
          </span>
          <span className="hidden w-44 whitespace-nowrap font-mono text-xs text-ink-muted xl:block">{row.added}</span>
        </>
      }
      actions={row.canResend ? <ResendButton contractorId={row.id} /> : undefined}
    />
  );
});
