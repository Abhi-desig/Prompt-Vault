import Link from "next/link";
import { formatRelative, pluralize } from "@/lib/format";
import type { PromptListItemDTO } from "@/lib/dto";
import { CopyButton } from "./CopyButton";
import { ModelBadge, TagChip, VersionBadge, cn, surface } from "./ui";

export function PromptCard({ prompt }: { prompt: PromptListItemDTO }) {
  return (
    <article
      className={cn(
        surface,
        "flex flex-col gap-3 p-4 transition-shadow hover:shadow-sm"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold leading-snug">
          <Link
            href={`/prompts/${prompt.id}`}
            className="hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            {prompt.title}
          </Link>
        </h2>
        {prompt.isFavorite ? (
          <span
            className="shrink-0 text-amber-500"
            title="Favorite"
            aria-label="Favorite"
          >
            ★
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <ModelBadge model={prompt.model} />
        <VersionBadge versionNumber={prompt.versionNumber} />
        {prompt.tags.map((tag) => (
          <TagChip key={tag} name={tag} />
        ))}
      </div>

      <p className="line-clamp-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
        {prompt.excerpt}
      </p>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800">
        <p className="text-xs text-neutral-500 dark:text-neutral-500">
          {prompt.deletedAt ? (
            <span className="text-red-600 dark:text-red-400">
              In trash · deleted {formatRelative(prompt.deletedAt)}
            </span>
          ) : (
            <>
              Edited {formatRelative(prompt.updatedAt)} ·{" "}
              <Link
                href={`/prompts/${prompt.id}/history`}
                className="hover:text-indigo-600 dark:hover:text-indigo-400"
              >
                {pluralize(prompt.versionCount, "version")}
              </Link>
            </>
          )}
        </p>
        <CopyButton text={prompt.body} label="Copy" className="shrink-0" />
      </div>
    </article>
  );
}
