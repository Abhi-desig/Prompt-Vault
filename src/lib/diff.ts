import { diffLines, diffWordsWithSpace } from "diff";

/**
 * Version comparison.
 *
 * This module returns a structured description of the difference between two
 * snapshots — never HTML or class names. The renderer (`src/components/DiffView`)
 * stays a dumb projection of this data, and the comparison logic itself is
 * directly unit-testable without touching React or the database.
 */

export type ChangeKind = "added" | "removed" | "unchanged";

/** A word-level run inside a single line, for intra-line highlighting. */
export interface InlineSegment {
  text: string;
  kind: ChangeKind;
}

export interface DiffRow {
  kind: ChangeKind;
  text: string;
  /** 1-based line number in the "from" version; null for added lines. */
  fromLine: number | null;
  /** 1-based line number in the "to" version; null for removed lines. */
  toLine: number | null;
  /**
   * Word-level breakdown, populated only when this line could be paired with a
   * counterpart on the other side and the two are similar enough that the
   * highlighting clarifies rather than confuses.
   */
  segments: InlineSegment[] | null;
}

export interface FieldChange {
  field: "title" | "model";
  label: string;
  from: string;
  to: string;
  changed: boolean;
}

export interface TagDiff {
  added: string[];
  removed: string[];
  unchanged: string[];
}

export interface DiffSummary {
  addedLines: number;
  removedLines: number;
  changedFields: number;
  tagChanges: number;
  /** True when the two snapshots are identical in every compared respect. */
  identical: boolean;
}

/** The subset of a version needed to compare it. */
export interface VersionSnapshot {
  versionNumber: number;
  title: string;
  body: string;
  model: string;
  tagNames: string[];
  note?: string | null;
  createdAt: Date | string;
}

export interface VersionDiff {
  from: VersionSnapshot;
  to: VersionSnapshot;
  fields: FieldChange[];
  tags: TagDiff;
  rows: DiffRow[];
  summary: DiffSummary;
}

/**
 * Below this fraction of shared characters, two paired lines are treated as
 * unrelated rewrites and shown as plain remove/add rather than being word-diffed
 * into confetti.
 */
const INLINE_SIMILARITY_THRESHOLD = 0.3;

export function computeVersionDiff(
  from: VersionSnapshot,
  to: VersionSnapshot
): VersionDiff {
  const rows = withInlineHighlights(diffBody(from.body, to.body));

  const fields: FieldChange[] = [
    {
      field: "title",
      label: "Title",
      from: from.title,
      to: to.title,
      changed: from.title !== to.title,
    },
    {
      field: "model",
      label: "Model",
      from: from.model,
      to: to.model,
      changed: from.model !== to.model,
    },
  ];

  const tags = diffTags(from.tagNames, to.tagNames);

  const addedLines = rows.filter((r) => r.kind === "added").length;
  const removedLines = rows.filter((r) => r.kind === "removed").length;
  const changedFields = fields.filter((f) => f.changed).length;
  const tagChanges = tags.added.length + tags.removed.length;

  return {
    from,
    to,
    fields,
    tags,
    rows,
    summary: {
      addedLines,
      removedLines,
      changedFields,
      tagChanges,
      identical:
        addedLines === 0 &&
        removedLines === 0 &&
        changedFields === 0 &&
        tagChanges === 0,
    },
  };
}

function diffTags(from: readonly string[], to: readonly string[]): TagDiff {
  const key = (name: string) => name.trim().toLowerCase();
  const fromKeys = new Set(from.map(key));
  const toKeys = new Set(to.map(key));

  return {
    added: to.filter((name) => !fromKeys.has(key(name))),
    removed: from.filter((name) => !toKeys.has(key(name))),
    unchanged: to.filter((name) => fromKeys.has(key(name))),
  };
}

function diffBody(before: string, after: string): DiffRow[] {
  const parts = diffLines(withTrailingNewline(before), withTrailingNewline(after));
  const rows: DiffRow[] = [];
  let fromLine = 1;
  let toLine = 1;

  for (const part of parts) {
    for (const text of splitLines(part.value)) {
      if (part.added) {
        rows.push({ kind: "added", text, fromLine: null, toLine: toLine++, segments: null });
      } else if (part.removed) {
        rows.push({ kind: "removed", text, fromLine: fromLine++, toLine: null, segments: null });
      } else {
        rows.push({
          kind: "unchanged",
          text,
          fromLine: fromLine++,
          toLine: toLine++,
          segments: null,
        });
      }
    }
  }

  return rows;
}

/**
 * `diffLines` reports a modified line as a removal immediately followed by an
 * addition. Pairing those runs up index-wise and word-diffing each pair recovers
 * the "this word changed" detail that line granularity throws away.
 */
function withInlineHighlights(rows: DiffRow[]): DiffRow[] {
  let i = 0;

  while (i < rows.length) {
    if (rows[i].kind !== "removed") {
      i += 1;
      continue;
    }

    let removedEnd = i;
    while (removedEnd < rows.length && rows[removedEnd].kind === "removed") removedEnd += 1;

    let addedEnd = removedEnd;
    while (addedEnd < rows.length && rows[addedEnd].kind === "added") addedEnd += 1;

    const pairCount = Math.min(removedEnd - i, addedEnd - removedEnd);
    for (let k = 0; k < pairCount; k += 1) {
      annotatePair(rows[i + k], rows[removedEnd + k]);
    }

    // `addedEnd` is always > i here, so this terminates.
    i = addedEnd > i ? addedEnd : i + 1;
  }

  return rows;
}

function annotatePair(removedRow: DiffRow, addedRow: DiffRow): void {
  const parts = diffWordsWithSpace(removedRow.text, addedRow.text);

  const sharedChars = parts
    .filter((p) => !p.added && !p.removed)
    .reduce((total, p) => total + p.value.length, 0);
  const longest = Math.max(removedRow.text.length, addedRow.text.length);

  // Two lines with almost nothing in common read better as a clean
  // removal/addition than as a shredded word diff.
  if (longest === 0 || sharedChars / longest < INLINE_SIMILARITY_THRESHOLD) return;

  removedRow.segments = parts
    .filter((p) => !p.added)
    .map((p) => ({ text: p.value, kind: p.removed ? "removed" : "unchanged" }));

  addedRow.segments = parts
    .filter((p) => !p.removed)
    .map((p) => ({ text: p.value, kind: p.added ? "added" : "unchanged" }));
}

/**
 * `diffLines` tokenizes on newlines, so a final line WITHOUT a trailing newline
 * is a different token from the same text WITH one. Left alone, that makes
 * "one" vs "one\ntwo" report the whole body as rewritten instead of one added
 * line. Normalizing both sides to end with a newline fixes the comparison, and
 * `splitLines` strips the artifact back out. Empty bodies stay empty — adding a
 * newline there would invent a blank line that was never in the prompt.
 */
function withTrailingNewline(value: string): string {
  if (value === "" || value.endsWith("\n")) return value;
  return `${value}\n`;
}

/**
 * Split a diff chunk into display lines. A chunk's value ends with "\n" when the
 * source did, which would otherwise yield a phantom trailing empty line.
 */
function splitLines(value: string): string[] {
  if (value === "") return [];
  const lines = value.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** Short human-readable summary, e.g. "+12 −3 lines · 1 field · 2 tags". */
export function describeDiff(summary: DiffSummary): string {
  if (summary.identical) return "No changes";

  const parts: string[] = [];
  if (summary.addedLines || summary.removedLines) {
    parts.push(`+${summary.addedLines} −${summary.removedLines} lines`);
  }
  if (summary.changedFields) {
    parts.push(`${summary.changedFields} field${summary.changedFields === 1 ? "" : "s"}`);
  }
  if (summary.tagChanges) {
    parts.push(`${summary.tagChanges} tag${summary.tagChanges === 1 ? "" : "s"}`);
  }
  return parts.join(" · ");
}
