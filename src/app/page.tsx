import Link from "next/link";
import { FilterBar, type FilterState } from "@/components/FilterBar";
import { PromptCard } from "@/components/PromptCard";
import { EmptyState, btnPrimary, cn } from "@/components/ui";
import { serializePromptListItem } from "@/lib/dto";
import { pluralize } from "@/lib/format";
import {
  countPrompts,
  listModelsInUse,
  listPrompts,
  listTags,
} from "@/lib/prompts";
import { slugifyTag } from "@/lib/tags";
import { parseListParams } from "@/lib/validation";

/** The vault: every prompt, searchable and filterable. */
export default async function VaultPage({
  searchParams,
}: {
  // Next 16 hands searchParams to the page as a Promise.
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const filters = parseListParams(toSearchParams(raw));

  const [result, tags, models, counts] = await Promise.all([
    listPrompts(filters),
    listTags(),
    listModelsInUse(),
    countPrompts(),
  ]);

  const state: FilterState = {
    q: filters.q ?? "",
    // Slugified so a tag arriving by display name (e.g. from a chip link on the
    // detail page) still highlights the matching chip in the filter bar.
    tags: filters.tags.map(slugifyTag).filter(Boolean),
    model: filters.model ?? "",
    sort: filters.sort,
    favoritesOnly: filters.favoritesOnly,
    deleted: filters.deleted,
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {filters.deleted ? "Trash" : "Your prompt vault"}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {filters.deleted ? (
              <>
                Deleted prompts keep their full history and can be restored.
                {counts.deleted === 0 ? " The trash is empty." : ""}
              </>
            ) : (
              <>
                {pluralize(counts.live, "prompt")} ·{" "}
                {pluralize(counts.versions, "version")} saved ·{" "}
                {counts.favorites} starred
              </>
            )}
          </p>
        </div>

        {filters.deleted ? (
          <Link href="/" className={cn(btnPrimary)}>
            Back to vault
          </Link>
        ) : (
          <Link href="/prompts/new" className={cn(btnPrimary)}>
            New prompt
          </Link>
        )}
      </div>

      {filters.deleted ? null : (
        <FilterBar
          state={state}
          tags={tags}
          models={models}
          resultCount={result.total}
        />
      )}

      {result.items.length === 0 ? (
        <EmptyState
          title={
            filters.deleted
              ? "Nothing in the trash"
              : hasActiveFilters(state)
                ? "No prompts match those filters"
                : "Your vault is empty"
          }
        >
          {filters.deleted ? (
            <>Deleted prompts appear here until you remove them permanently.</>
          ) : hasActiveFilters(state) ? (
            <>Try a different search, or clear the filters to see everything.</>
          ) : (
            <>
              Save your first prompt and every later edit will be kept as a new
              version, so you can always compare drafts or go back to one.
            </>
          )}
        </EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((item) => (
            <PromptCard key={item.id} prompt={serializePromptListItem(item)} />
          ))}
        </div>
      )}

      {result.hasMore || result.offset > 0 ? (
        <nav
          aria-label="Pagination"
          className="flex items-center justify-center gap-4 text-sm"
        >
          {result.offset > 0 ? (
            <Link
              href={buildPageHref(raw, Math.max(0, result.offset - result.limit))}
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              ← Previous
            </Link>
          ) : (
            <span className="text-neutral-400 dark:text-neutral-600">
              ← Previous
            </span>
          )}

          <span className="text-neutral-500 dark:text-neutral-400">
            {result.offset + 1}–{result.offset + result.items.length} of{" "}
            {result.total}
          </span>

          {result.hasMore ? (
            <Link
              href={buildPageHref(raw, result.offset + result.limit)}
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Next →
            </Link>
          ) : (
            <span className="text-neutral-400 dark:text-neutral-600">Next →</span>
          )}
        </nav>
      ) : null}
    </div>
  );
}

function hasActiveFilters(state: FilterState): boolean {
  return (
    Boolean(state.q) ||
    state.tags.length > 0 ||
    Boolean(state.model) ||
    state.favoritesOnly
  );
}

/** Normalize Next's searchParams object into a URLSearchParams. */
function toSearchParams(
  raw: Record<string, string | string[] | undefined>
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, item);
    }
  }
  return params;
}

function buildPageHref(
  raw: Record<string, string | string[] | undefined>,
  offset: number
): string {
  const params = toSearchParams(raw);
  params.set("offset", String(offset));
  return `/?${params.toString()}`;
}
