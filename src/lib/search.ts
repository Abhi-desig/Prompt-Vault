/**
 * Search index construction.
 *
 * Every `PromptVersion` carries a denormalized, pre-lowercased `searchText`
 * column. Two reasons it exists instead of querying the real columns directly:
 *
 *  1. Prisma's SQLite connector does not support `mode: "insensitive"`, so
 *     case-insensitive matching would otherwise depend on SQLite's `LIKE`
 *     quirks (ASCII-only folding, and different behavior again on Postgres).
 *     Comparing a lowercased needle against a lowercased column is the same on
 *     every provider.
 *  2. It collapses a multi-column OR plus a join through the tag tables into a
 *     single indexed column read, so tag names become searchable for free.
 *
 * The tradeoff is that the column must be rebuilt on every write. Because
 * versions are immutable, "every write" only means "when a version is created",
 * and that happens in exactly one place per service function.
 */

export interface SearchTextParts {
  title: string;
  body: string;
  model: string;
  tagNames: readonly string[];
}

export function buildSearchText({
  title,
  body,
  model,
  tagNames,
}: SearchTextParts): string {
  return [title, body, model, ...tagNames]
    .join(" \n ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Prepare a user's query for comparison against `searchText`. Returns null when
 * the query has no searchable content, which callers treat as "no filter".
 */
export function normalizeSearchQuery(query: string | null | undefined): string | null {
  if (!query) return null;
  const normalized = query.toLowerCase().replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized : null;
}
