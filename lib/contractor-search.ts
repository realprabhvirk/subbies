/**
 * Matching for the contractors list search. Every word typed has to appear
 * somewhere in the contractor's text (business name, contact, trade, email),
 * in any order, ignoring case, accents and punctuation spacing: "jo elec"
 * finds "Jo's Electrical", "smith plumb" finds "Plumbing — Smith & Co".
 * Pure, so it's unit-tested and runs per keystroke without a request.
 */

function fold(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // accents
    .toLowerCase()
    .replace(/['’]/g, ""); // "jo's" ~ "jos"
}

/** One searchable string per contractor: its parts joined. */
export function searchHaystack(parts: (string | null | undefined)[]): string {
  return fold(parts.filter(Boolean).join(" "));
}

export function matchesSearch(haystack: string, query: string): boolean {
  const q = fold(query.slice(0, 200)).trim();
  if (!q) return true;
  return q.split(/\s+/).every((word) => haystack.includes(word));
}
