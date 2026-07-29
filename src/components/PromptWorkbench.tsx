"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PromptDetailDTO } from "@/lib/dto";
import { formatAbsolute, formatRelative, pluralize } from "@/lib/format";
import { ConfirmButton } from "./ConfirmButton";
import { CopyButton } from "./CopyButton";
import { PromptEditor } from "./PromptEditor";
import {
  ModelBadge,
  PromptBody,
  TagChip,
  VersionBadge,
  btnGhost,
  btnSecondary,
  cn,
  surface,
} from "./ui";

/**
 * The prompt detail screen: read the current version, edit it, or act on the
 * prompt as a whole. Edit mode is local state rather than a separate route, so
 * cancelling leaves the reader exactly where they were.
 */
export function PromptWorkbench({
  prompt,
  tagSuggestions,
}: {
  prompt: PromptDetailDTO;
  tagSuggestions: string[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inTrash = prompt.deletedAt !== null;

  async function call(path: string, method: "POST" | "DELETE") {
    setError(null);
    const response = await fetch(path, { method });
    if (!response.ok && response.status !== 204) {
      const payload = await response.json().catch(() => ({}));
      setError(payload.error ?? "That action failed. Please try again.");
      return false;
    }
    return true;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
        <Link href="/" className="hover:text-indigo-600 dark:hover:text-indigo-400">
          Vault
        </Link>
        <span aria-hidden>/</span>
        <span className="truncate text-neutral-700 dark:text-neutral-300">
          {prompt.current.title}
        </span>
      </div>

      {inTrash ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          This prompt is in the trash. Its {pluralize(prompt.versionCount, "version")}{" "}
          {prompt.versionCount === 1 ? "is" : "are"} intact — restore it to edit
          again.
        </div>
      ) : null}

      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {prompt.current.title}
        </h1>

        <div className="flex flex-wrap items-center gap-1.5">
          <ModelBadge model={prompt.current.model} />
          <VersionBadge versionNumber={prompt.current.versionNumber} />
          {prompt.current.tags.map((tag) => (
            <TagChip key={tag} name={tag} href={`/?tag=${encodeURIComponent(tag)}`} />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={prompt.current.body} label="Copy prompt" />

          <Link href={`/prompts/${prompt.id}/history`} className={btnSecondary}>
            History ({prompt.versionCount})
          </Link>

          {inTrash ? (
            <>
              <button
                type="button"
                className={btnSecondary}
                onClick={async () => {
                  if (await call(`/api/prompts/${prompt.id}/restore`, "POST")) {
                    router.refresh();
                  }
                }}
              >
                Restore from trash
              </button>
              <ConfirmButton
                tone="danger"
                label="Delete permanently"
                question={`Permanently delete this prompt and all ${prompt.versionCount} versions?`}
                confirmLabel="Delete forever"
                onConfirm={async () => {
                  if (await call(`/api/prompts/${prompt.id}/permanent`, "DELETE")) {
                    router.push("/");
                  }
                }}
              />
            </>
          ) : (
            <>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => setEditing((value) => !value)}
              >
                {editing ? "Close editor" : "Edit"}
              </button>

              <button
                type="button"
                aria-pressed={prompt.isFavorite}
                className={cn(
                  btnGhost,
                  prompt.isFavorite && "text-amber-500 dark:text-amber-400"
                )}
                onClick={async () => {
                  if (await call(`/api/prompts/${prompt.id}/favorite`, "POST")) {
                    router.refresh();
                  }
                }}
              >
                {prompt.isFavorite ? "★ Starred" : "☆ Star"}
              </button>

              <ConfirmButton
                tone="danger"
                label="Delete"
                question="Move this prompt to the trash?"
                confirmLabel="Move to trash"
                onConfirm={async () => {
                  if (await call(`/api/prompts/${prompt.id}`, "DELETE")) {
                    router.push("/");
                  }
                }}
              />
            </>
          )}
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </p>
        ) : null}
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex flex-col gap-5">
          {editing ? (
            <section className={cn(surface, "p-5")}>
              <h2 className="mb-4 text-sm font-semibold">
                Editing — saving creates v{prompt.current.versionNumber + 1}
              </h2>
              <PromptEditor
                prompt={prompt}
                tagSuggestions={tagSuggestions}
                onCancel={() => setEditing(false)}
              />
            </section>
          ) : (
            <section className={cn(surface, "p-5")}>
              <PromptBody body={prompt.current.body} />
            </section>
          )}
        </div>

        <aside className={cn(surface, "flex flex-col gap-4 p-4 text-sm")}>
          <Meta label="Versions">
            <Link
              href={`/prompts/${prompt.id}/history`}
              className="text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {pluralize(prompt.versionCount, "version")}
            </Link>
          </Meta>

          <Meta label="Last edited">
            <span title={formatAbsolute(prompt.updatedAt)}>
              {formatRelative(prompt.updatedAt)}
            </span>
          </Meta>

          <Meta label="Created">
            <span title={formatAbsolute(prompt.createdAt)}>
              {formatRelative(prompt.createdAt)}
            </span>
          </Meta>

          {/* A restore's note is always "Restored from vN", which the Origin row
              below already states as a link — no need to say it twice. */}
          {prompt.current.note && prompt.current.restoredFromVersionNumber === null ? (
            <Meta label={`Note on v${prompt.current.versionNumber}`}>
              <span className="text-neutral-600 dark:text-neutral-400">
                {prompt.current.note}
              </span>
            </Meta>
          ) : null}

          {prompt.current.restoredFromVersionNumber !== null ? (
            <Meta label="Origin">
              <Link
                href={`/prompts/${prompt.id}/history?from=${prompt.current.restoredFromVersionNumber}&to=${prompt.current.versionNumber}`}
                className="text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Restored from v{prompt.current.restoredFromVersionNumber}
              </Link>
            </Meta>
          ) : null}

          {prompt.versionCount > 1 ? (
            <Meta label="Compare">
              <Link
                href={`/prompts/${prompt.id}/history?from=${prompt.current.versionNumber - 1}&to=${prompt.current.versionNumber}`}
                className="text-indigo-600 hover:underline dark:text-indigo-400"
              >
                What my last edit changed
              </Link>
            </Meta>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </span>
      <span>{children}</span>
    </div>
  );
}
