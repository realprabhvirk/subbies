/**
 * Complete reads for the scheduled jobs, which look across every company.
 *
 * Two limits make a plain `.in("id", ids)` wrong once there's enough data:
 * the id list travels in the URL, which the API refuses past a certain
 * length, and one request returns at most 1000 rows, silently. So long id
 * lists go out in chunks, and every read follows pages until a short one.
 *
 * The first error is returned with no data, so callers that must fail closed
 * still can. Pure and dependency-free so it runs under plain `node --test`.
 */
export const READ_PAGE = 1000;
/** 100 ids is about 3.7 KB of URL. */
export const ID_CHUNK = 100;
/** Chunks in flight at once: quick, without flooding the database. */
const CHUNKS_AT_ONCE = 4;

export interface ReadError {
  code?: string;
  message?: string;
}

interface Pageable {
  range(from: number, to: number): PromiseLike<{ data: unknown[] | null; error: ReadError | null }>;
}

export type ReadResult<T> = { data: T[]; error: null } | { data: null; error: ReadError };

/** Every row of one query. It must have a total order, or pages could skip rows. */
export async function readAll<T>(query: () => Pageable): Promise<ReadResult<T>> {
  const rows: T[] = [];
  for (let from = 0; ; from += READ_PAGE) {
    const { data, error } = await query().range(from, from + READ_PAGE - 1);
    if (error) return { data: null, error };
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < READ_PAGE) return { data: rows, error: null };
  }
}

/** Every row of `query(ids)` for a list of any length, in chunk order. */
export async function readAllIn<T>(ids: readonly string[], query: (chunk: string[]) => Pageable): Promise<ReadResult<T>> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) chunks.push(ids.slice(i, i + ID_CHUNK));

  const rows: T[] = [];
  for (let i = 0; i < chunks.length; i += CHUNKS_AT_ONCE) {
    const results = await Promise.all(chunks.slice(i, i + CHUNKS_AT_ONCE).map((chunk) => readAll<T>(() => query(chunk))));
    for (const r of results) {
      if (r.error) return { data: null, error: r.error };
      for (const row of r.data) rows.push(row);
    }
  }
  return { data: rows, error: null };
}

/** Runs `work` over the items, a few at a time. */
export async function forEachLimited<T>(items: Iterable<T>, limit: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const worker = async () => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) await work(next);
  };
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker));
}
