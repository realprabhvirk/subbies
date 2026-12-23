/**
 * The contractors list shows "X was added / archived" after a redirect. The
 * redirect used to carry the business name in the query string, which puts
 * a third party's name into browser history, server and proxy logs and any
 * Referer. It now carries the contractor's id, and the page looks the name
 * up itself (RLS-scoped). Anything that isn't a known id shows nothing.
 *
 * Pure and dependency-free so it runs under plain `node --test`.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function bannerName(
  param: string | string[] | undefined,
  contractors: readonly { id: string; business_name: string }[],
): string | null {
  if (typeof param !== "string" || !UUID.test(param)) return null;
  return contractors.find((c) => c.id === param)?.business_name ?? null;
}
