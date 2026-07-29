"use client";

import { useState } from "react";
import type { DiffRow, VersionDiff } from "@/lib/diff";
import { describeDiff } from "@/lib/diff";
import { ModelBadge, cn, surface } from "./ui";

/**
 * Renders a `VersionDiff`. Purely presentational — every decision about what
 * changed was made in src/lib/diff.ts, so this file only picks colors and layout.
 *
 * Changes are marked with "+"/"−" and not by color alone, so the diff is still
 * readable without color vision.
 */
export function DiffView({ diff }: { diff: VersionDiff }) {
  const [sideBySide, setSideBySide] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);

  const rows = onlyChanges
    ? diff.rows.filter((row) => row.kind !== "unchanged")
    : diff.rows;

  const fieldChanges = diff.fields.filter((field) => field.changed);
  const hasTagChanges = diff.tags.added.length + diff.tags.removed.length > 0;

  return (
    <section className={cn(surface, "overflow-hidden")}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
        <div>
          <h2 className="text-sm font-semibold">
            Comparing v{diff.from.versionNumber} → v{diff.to.versionNumber}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {describeDiff(diff.summary)}
          </p>
        </div>

        <div className="flex items-center gap-1 text-xs">
          <Toggle
            active={!sideBySide}
            onClick={() => setSideBySide(false)}
            label="Unified"
          />
          <Toggle
            active={sideBySide}
            onClick={() => setSideBySide(true)}
            label="Side by side"
          />
          <span className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
          <Toggle
            active={onlyChanges}
            onClick={() => setOnlyChanges((value) => !value)}
            label="Only changes"
          />
        </div>
      </header>

      {diff.summary.identical ? (
        <p className="px-4 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
          These two versions are identical.
        </p>
      ) : (
        <>
          {fieldChanges.length > 0 || hasTagChanges ? (
            <div className="flex flex-col gap-2 border-b border-neutral-200 px-4 py-3 text-sm dark:border-neutral-800">
              {fieldChanges.map((field) => (
                <div key={field.field} className="flex flex-wrap items-baseline gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                    {field.label}
                  </span>
                  {field.field === "model" ? (
                    <span className="flex items-center gap-2">
                      <ModelBadge model={field.from} />
                      <span aria-hidden className="text-neutral-400">→</span>
                      <ModelBadge model={field.to} />
                    </span>
                  ) : (
                    <span className="flex flex-wrap items-baseline gap-2">
                      <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-800 line-through dark:bg-red-950 dark:text-red-300">
                        {field.from}
                      </span>
                      <span aria-hidden className="text-neutral-400">→</span>
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        {field.to}
                      </span>
                    </span>
                  )}
                </div>
              ))}

              {hasTagChanges ? (
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                    Tags
                  </span>
                  {diff.tags.removed.map((tag) => (
                    <span
                      key={`removed-${tag}`}
                      className="rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-800 dark:bg-red-950 dark:text-red-300"
                    >
                      − {tag}
                    </span>
                  ))}
                  {diff.tags.added.map((tag) => (
                    <span
                      key={`added-${tag}`}
                      className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    >
                      + {tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              The prompt text is unchanged between these versions.
            </p>
          ) : (
            <div className="overflow-x-auto">
              {sideBySide ? (
                <SideBySide rows={rows} />
              ) : (
                <Unified rows={rows} />
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Unified({ rows }: { rows: DiffRow[] }) {
  return (
    <table className="w-full border-collapse font-mono text-xs">
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} className={rowBackground(row.kind)}>
            <LineNumber value={row.fromLine} />
            <LineNumber value={row.toLine} />
            <td className="w-4 select-none pl-2 pr-1 align-top text-neutral-400">
              {row.kind === "added" ? "+" : row.kind === "removed" ? "−" : " "}
            </td>
            <td className="whitespace-pre-wrap break-words py-0.5 pr-3 align-top">
              <Segments row={row} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SideBySide({ rows }: { rows: DiffRow[] }) {
  return (
    <table className="w-full table-fixed border-collapse font-mono text-xs">
      <colgroup>
        <col className="w-10" />
        <col className="w-1/2" />
        <col className="w-10" />
        <col />
      </colgroup>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            <LineNumber value={row.fromLine} />
            <td
              className={cn(
                "whitespace-pre-wrap break-words py-0.5 pr-3 align-top",
                row.kind === "removed" && rowBackground("removed")
              )}
            >
              {row.kind !== "added" ? <Segments row={row} /> : null}
            </td>
            <LineNumber value={row.toLine} />
            <td
              className={cn(
                "whitespace-pre-wrap break-words py-0.5 pr-3 align-top",
                row.kind === "added" && rowBackground("added")
              )}
            >
              {row.kind !== "removed" ? <Segments row={row} /> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Word-level highlighting when the diff found a paired line, plain text otherwise. */
function Segments({ row }: { row: DiffRow }) {
  if (!row.segments) return <>{row.text || " "}</>;

  return (
    <>
      {row.segments.map((segment, index) => (
        <span
          key={index}
          className={
            segment.kind === "added"
              ? "rounded bg-emerald-200 dark:bg-emerald-800/70"
              : segment.kind === "removed"
                ? "rounded bg-red-200 dark:bg-red-800/70"
                : undefined
          }
        >
          {segment.text}
        </span>
      ))}
    </>
  );
}

function LineNumber({ value }: { value: number | null }) {
  return (
    <td className="w-10 select-none border-r border-neutral-200 px-2 py-0.5 text-right align-top text-neutral-400 dark:border-neutral-800 dark:text-neutral-600">
      {value ?? ""}
    </td>
  );
}

function rowBackground(kind: DiffRow["kind"]): string {
  if (kind === "added") return "bg-emerald-50 dark:bg-emerald-950/40";
  if (kind === "removed") return "bg-red-50 dark:bg-red-950/40";
  return "";
}

function Toggle({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-md px-2 py-1 font-medium transition-colors",
        active
          ? "bg-neutral-200 text-neutral-900 dark:bg-neutral-700 dark:text-neutral-100"
          : "text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
      )}
    >
      {label}
    </button>
  );
}
