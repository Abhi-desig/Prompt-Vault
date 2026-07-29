"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getModelMeta } from "@/lib/models";
import type { ModelWithCount, TagWithCount } from "@/lib/prompts";
import { SORT_OPTIONS, type SortOption } from "@/lib/validation";
import { cn, inputClass } from "./ui";

/**
 * Search and filter controls.
 *
 * All state lives in the URL rather than in React: a filtered view is then
 * shareable, survives a reload, and back/forward moves through filter history
 * the way a user expects. Current values arrive as props from the server page,
 * so this component never needs `useSearchParams` (and therefore no Suspense
 * boundary).
 */

export interface FilterState {
  q: string;
  tags: string[];
  model: string;
  sort: SortOption;
  favoritesOnly: boolean;
  deleted: boolean;
}

const SORT_LABELS: Record<SortOption, string> = {
  recent: "Recently edited",
  oldest: "Oldest first",
  title: "Title A–Z",
  versions: "Most versions",
};

export function FilterBar({
  state,
  tags,
  models,
  resultCount,
}: {
  state: FilterState;
  tags: TagWithCount[];
  models: ModelWithCount[];
  resultCount: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(state.q);
  const searchRef = useRef<HTMLInputElement>(null);

  // Keep the input in sync when navigation changes the URL underneath us
  // (back button, or clicking a tag link elsewhere on the page).
  useEffect(() => {
    setQuery(state.q);
  }, [state.q]);

  // "/" focuses search, the convention in every tool with a search box.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function navigate(next: Partial<FilterState>) {
    const merged = { ...state, ...next };
    const params = new URLSearchParams();

    if (merged.q.trim()) params.set("q", merged.q.trim());
    for (const tag of merged.tags) params.append("tag", tag);
    if (merged.model) params.set("model", merged.model);
    if (merged.sort !== "recent") params.set("sort", merged.sort);
    if (merged.favoritesOnly) params.set("favorites", "1");
    if (merged.deleted) params.set("deleted", "1");

    const search = params.toString();
    router.push(search ? `/?${search}` : "/");
  }

  // Debounce so typing does not fire a server round trip per keystroke.
  useEffect(() => {
    if (query === state.q) return;
    const timer = setTimeout(() => navigate({ q: query }), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function toggleTag(slug: string) {
    navigate({
      tags: state.tags.includes(slug)
        ? state.tags.filter((t) => t !== slug)
        : [...state.tags, slug],
    });
  }

  const hasFilters =
    Boolean(state.q) ||
    state.tags.length > 0 ||
    Boolean(state.model) ||
    state.favoritesOnly ||
    state.sort !== "recent";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search titles, prompt text, and tags…"
            aria-label="Search prompts"
            className={cn(inputClass, "w-full", query ? "pr-8" : "pr-9")}
          />
          {/* Hidden once there is a query, so it never collides with the
              browser's native clear button inside a search input. */}
          {query ? null : (
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-neutral-300 px-1 text-[10px] text-neutral-400 dark:border-neutral-700 dark:text-neutral-500">
              /
            </kbd>
          )}
        </div>

        <select
          value={state.model}
          onChange={(event) => navigate({ model: event.target.value })}
          aria-label="Filter by model"
          className={cn(inputClass, "w-auto")}
        >
          <option value="">All models</option>
          {models.map(({ model, count }) => (
            <option key={model} value={model}>
              {getModelMeta(model).label} ({count})
            </option>
          ))}
        </select>

        <select
          value={state.sort}
          onChange={(event) =>
            navigate({ sort: event.target.value as SortOption })
          }
          aria-label="Sort prompts"
          className={cn(inputClass, "w-auto")}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {SORT_LABELS[option]}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => navigate({ favoritesOnly: !state.favoritesOnly })}
          aria-pressed={state.favoritesOnly}
          className={cn(
            "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
            state.favoritesOnly
              ? "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300"
              : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800"
          )}
        >
          ★ Favorites
        </button>
      </div>

      {tags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tag) => {
            const active = state.tags.includes(tag.slug);
            return (
              <button
                key={tag.slug}
                type="button"
                onClick={() => toggleTag(tag.slug)}
                aria-pressed={active}
                className={cn(
                  "rounded-md px-2 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-indigo-600 text-white dark:bg-indigo-500"
                    : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                )}
              >
                {tag.name}
                <span className="ml-1 opacity-60">{tag.count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-500">
        <span>
          {resultCount} {resultCount === 1 ? "prompt" : "prompts"}
          {state.tags.length > 1 ? " matching all selected tags" : ""}
        </span>
        {hasFilters ? (
          <button
            type="button"
            onClick={() =>
              navigate({
                q: "",
                tags: [],
                model: "",
                sort: "recent",
                favoritesOnly: false,
              })
            }
            className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Clear filters
          </button>
        ) : null}
      </div>
    </div>
  );
}
