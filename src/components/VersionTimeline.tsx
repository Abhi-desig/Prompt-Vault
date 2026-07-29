"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PromptDetailDTO, VersionSummaryDTO } from "@/lib/dto";
import { formatAbsolute, formatRelative } from "@/lib/format";
import { ConfirmButton } from "./ConfirmButton";
import { ModelBadge, cn, surface } from "./ui";

/**
 * The version history, newest first, with the two comparison selectors.
 *
 * Picking versions navigates (?from=&to=) instead of fetching, so the diff is
 * server-rendered and a specific comparison is a shareable URL.
 */
export function VersionTimeline({
  prompt,
  from,
  to,
}: {
  prompt: PromptDetailDTO;
  from: number;
  to: number;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function compare(next: { from?: number; to?: number }) {
    const nextFrom = next.from ?? from;
    const nextTo = next.to ?? to;
    router.push(`/prompts/${prompt.id}/history?from=${nextFrom}&to=${nextTo}`);
  }

  async function restore(versionNumber: number) {
    setError(null);
    setNotice(null);

    const response = await fetch(
      `/api/prompts/${prompt.id}/versions/${versionNumber}/restore`,
      { method: "POST" }
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      setError(payload.error ?? "Could not restore that version.");
      return;
    }

    if (payload.createdVersion) {
      setNotice(
        `Restored v${versionNumber} as the new v${payload.versionNumber}. Every earlier version is still here.`
      );
    } else {
      setNotice(`v${versionNumber} already matches the current version — nothing to restore.`);
    }

    router.refresh();
  }

  return (
    <section className={cn(surface, "overflow-hidden")}>
      <header className="border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
        <h2 className="text-sm font-semibold">History</h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Pick two versions to compare. Restoring adds a new version rather than
          deleting anything.
        </p>
      </header>

      {notice ? (
        <p
          role="status"
          className="border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
        >
          {notice}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-[3rem_3rem_1fr] items-center gap-2 border-b border-neutral-200 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
        <span title="Compare from this version">From</span>
        <span title="Compare to this version">To</span>
        <span>Version</span>
      </div>

      <ol>
        {prompt.versions.map((version) => (
          <TimelineRow
            key={version.id}
            version={version}
            isCurrent={version.versionNumber === prompt.current.versionNumber}
            selectedFrom={version.versionNumber === from}
            selectedTo={version.versionNumber === to}
            onSelectFrom={() => compare({ from: version.versionNumber })}
            onSelectTo={() => compare({ to: version.versionNumber })}
            onRestore={() => restore(version.versionNumber)}
            canRestore={prompt.deletedAt === null}
          />
        ))}
      </ol>
    </section>
  );
}

function TimelineRow({
  version,
  isCurrent,
  selectedFrom,
  selectedTo,
  onSelectFrom,
  onSelectTo,
  onRestore,
  canRestore,
}: {
  version: VersionSummaryDTO;
  isCurrent: boolean;
  selectedFrom: boolean;
  selectedTo: boolean;
  onSelectFrom: () => void;
  onSelectTo: () => void;
  onRestore: () => Promise<void>;
  canRestore: boolean;
}) {
  return (
    <li
      className={cn(
        "grid grid-cols-[3rem_3rem_1fr] items-start gap-2 border-b border-neutral-100 px-4 py-3 last:border-b-0 dark:border-neutral-800/60",
        (selectedFrom || selectedTo) && "bg-indigo-50/60 dark:bg-indigo-950/30"
      )}
    >
      <input
        type="radio"
        name="diff-from"
        checked={selectedFrom}
        onChange={onSelectFrom}
        aria-label={`Compare from version ${version.versionNumber}`}
        className="mt-1 justify-self-center accent-indigo-600"
      />
      <input
        type="radio"
        name="diff-to"
        checked={selectedTo}
        onChange={onSelectTo}
        aria-label={`Compare to version ${version.versionNumber}`}
        className="mt-1 justify-self-center accent-indigo-600"
      />

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold">
            v{version.versionNumber}
          </span>

          {isCurrent ? (
            <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white dark:bg-indigo-500">
              Current
            </span>
          ) : null}

          {version.restoredFromVersionNumber !== null ? (
            <span
              className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-800 dark:bg-violet-950 dark:text-violet-300"
              title={`Copied from version ${version.restoredFromVersionNumber}`}
            >
              ↺ from v{version.restoredFromVersionNumber}
            </span>
          ) : null}

          <ModelBadge model={version.model} />

          <span
            className="text-xs text-neutral-500 dark:text-neutral-500"
            title={formatAbsolute(version.createdAt)}
          >
            {formatRelative(version.createdAt)}
          </span>
        </div>

        <p className="truncate text-sm text-neutral-700 dark:text-neutral-300">
          {version.title}
        </p>

        {version.note ? (
          <p className="text-xs italic text-neutral-500 dark:text-neutral-400">
            “{version.note}”
          </p>
        ) : null}

        {!isCurrent && canRestore ? (
          <div className="mt-1">
            <ConfirmButton
              label="Restore this version"
              question={`Restore v${version.versionNumber}? This adds it as a new version — nothing is deleted.`}
              confirmLabel="Restore"
              onConfirm={onRestore}
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}
