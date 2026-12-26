"use client";

import { useDeferredValue, useId, useMemo, useState } from "react";
import { Search, X } from "lucide-react";

import { RowList } from "@/app/components/list-row";
import { fieldClasses } from "@/app/components/input";
import { matchesSearch, searchHaystack } from "@/lib/contractor-search";
import { ContractorRow, type ContractorRowData } from "./contractor-row";

/**
 * Recognition over recall: type any part of a business name, contact, trade
 * or email and the list narrows as you type, so nobody has to remember how a
 * contractor's business name is spelled. Filters rows the page already has,
 * so there's no extra request and nothing to wait for.
 */
export function ContractorSearchList({
  rows,
  minRowsForSearch = 5,
}: {
  rows: ContractorRowData[];
  minRowsForSearch?: number;
}) {
  const [query, setQuery] = useState("");
  /** From the first keystroke on, rows that come back into the list fade in. */
  const [live, setLive] = useState(false);
  const deferred = useDeferredValue(query);
  const inputId = useId();
  const showSearch = rows.length >= minRowsForSearch;
  const haystacks = useMemo(
    () => new Map(rows.map((r) => [r.id, searchHaystack([r.name, r.contact, r.trade, r.email])])),
    [rows],
  );
  const visible = showSearch ? rows.filter((r) => matchesSearch(haystacks.get(r.id) ?? "", deferred)) : rows;
  const searching = deferred.trim() !== "";

  return (
    <div className="space-y-3">
      {showSearch && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="search" className="relative min-w-0 basis-full sm:max-w-md sm:flex-1 sm:basis-auto">
            <label htmlFor={inputId} className="sr-only">
              Search contractors
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
              strokeWidth={2}
              aria-hidden
            />
            <input
              id={inputId}
              // text + search keyboard, not type="search": that adds the
              // browser's own clear button beside ours.
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLive(true);
              }}
              placeholder="Search by name, contact, trade or email"
              autoComplete="off"
              spellCheck={false}
              className={fieldClasses(false, "pl-10 pr-11")}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="arrive absolute inset-y-0 right-0 flex min-w-11 items-center justify-center text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={2.25} aria-hidden />
              </button>
            )}
          </div>
          {searching && (
            <p className="text-sm text-ink-muted" aria-live="polite">
              <span className="font-medium text-ink">{visible.length}</span> of {rows.length}
            </p>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong bg-surface px-card py-8 text-center">
          <p className="font-semibold text-ink">No contractors match &ldquo;{deferred.trim()}&rdquo;</p>
          <p className="mt-1 text-sm text-ink-muted">
            Try part of the business name, the contact&apos;s first name, or their trade.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-sm">
          <RowList className={`border-t-0 ${live ? "rows-live" : ""}`}>
            {visible.map((r) => (
              <ContractorRow key={r.id} row={r} />
            ))}
          </RowList>
        </div>
      )}
    </div>
  );
}

