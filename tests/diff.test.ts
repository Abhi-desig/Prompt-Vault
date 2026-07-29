import { describe, expect, it } from "vitest";
import { computeVersionDiff, describeDiff, type VersionSnapshot } from "@/lib/diff";

/** Pure unit tests — the diff module never touches the database. */

const snapshot = (overrides: Partial<VersionSnapshot> = {}): VersionSnapshot => ({
  versionNumber: 1,
  title: "A title",
  body: "line one\nline two\nline three",
  model: "claude",
  tagNames: ["Coding"],
  createdAt: new Date("2026-01-01T00:00:00Z"),
  ...overrides,
});

describe("computeVersionDiff", () => {
  it("reports identical snapshots as having no changes", () => {
    const diff = computeVersionDiff(snapshot(), snapshot({ versionNumber: 2 }));

    expect(diff.summary.identical).toBe(true);
    expect(diff.summary.addedLines).toBe(0);
    expect(diff.summary.removedLines).toBe(0);
    expect(diff.rows.every((row) => row.kind === "unchanged")).toBe(true);
    expect(describeDiff(diff.summary)).toBe("No changes");
  });

  it("pairs a modified line as one removal and one addition", () => {
    const diff = computeVersionDiff(
      snapshot({ body: "line one\nline two\nline three" }),
      snapshot({ versionNumber: 2, body: "line one\nline TWO\nline three" })
    );

    expect(diff.summary.addedLines).toBe(1);
    expect(diff.summary.removedLines).toBe(1);

    const removed = diff.rows.find((r) => r.kind === "removed");
    const added = diff.rows.find((r) => r.kind === "added");
    expect(removed?.text).toBe("line two");
    expect(added?.text).toBe("line TWO");

    // Line numbers track each side independently.
    expect(removed?.fromLine).toBe(2);
    expect(removed?.toLine).toBeNull();
    expect(added?.toLine).toBe(2);
    expect(added?.fromLine).toBeNull();
  });

  it("highlights the changed words inside a modified line", () => {
    const diff = computeVersionDiff(
      snapshot({ body: "a slow aerial push over the forest" }),
      snapshot({ versionNumber: 2, body: "a rapid aerial push over the forest" })
    );

    const removed = diff.rows.find((r) => r.kind === "removed");
    const added = diff.rows.find((r) => r.kind === "added");

    expect(removed?.segments?.filter((s) => s.kind === "removed").map((s) => s.text)).toEqual([
      "slow",
    ]);
    expect(added?.segments?.filter((s) => s.kind === "added").map((s) => s.text)).toEqual([
      "rapid",
    ]);

    // The segments reassemble into the original line.
    expect(removed?.segments?.map((s) => s.text).join("")).toBe(removed?.text);
  });

  it("skips word highlighting when two lines share almost nothing", () => {
    const diff = computeVersionDiff(
      snapshot({ body: "aaaaaaaaaaaaaaaa" }),
      snapshot({ versionNumber: 2, body: "zzzzzzzzzzzzzzzz" })
    );

    expect(diff.rows.find((r) => r.kind === "removed")?.segments).toBeNull();
    expect(diff.rows.find((r) => r.kind === "added")?.segments).toBeNull();
  });

  it("handles pure insertions and pure deletions", () => {
    const inserted = computeVersionDiff(
      snapshot({ body: "one" }),
      snapshot({ versionNumber: 2, body: "one\ntwo" })
    );
    expect(inserted.summary.addedLines).toBe(1);
    expect(inserted.summary.removedLines).toBe(0);

    const deleted = computeVersionDiff(
      snapshot({ body: "one\ntwo" }),
      snapshot({ versionNumber: 2, body: "one" })
    );
    expect(deleted.summary.removedLines).toBe(1);
    expect(deleted.summary.addedLines).toBe(0);
  });

  it("does not emit a phantom line for a trailing newline", () => {
    const diff = computeVersionDiff(
      snapshot({ body: "one\ntwo\n" }),
      snapshot({ versionNumber: 2, body: "one\ntwo\n" })
    );

    expect(diff.rows.map((r) => r.text)).toEqual(["one", "two"]);
  });

  it("tracks title and model changes as fields", () => {
    const diff = computeVersionDiff(
      snapshot({ title: "Before", model: "claude" }),
      snapshot({ versionNumber: 2, title: "After", model: "gpt" })
    );

    expect(diff.summary.changedFields).toBe(2);
    expect(diff.fields).toEqual([
      { field: "title", label: "Title", from: "Before", to: "After", changed: true },
      { field: "model", label: "Model", from: "claude", to: "gpt", changed: true },
    ]);
  });

  it("splits tags into added, removed, and unchanged", () => {
    const diff = computeVersionDiff(
      snapshot({ tagNames: ["Video", "Coding"] }),
      snapshot({ versionNumber: 2, tagNames: ["coding", "Audio"] })
    );

    expect(diff.tags.added).toEqual(["Audio"]);
    expect(diff.tags.removed).toEqual(["Video"]);
    // Matching is case-insensitive, so "coding" is not a change.
    expect(diff.tags.unchanged).toEqual(["coding"]);
    expect(diff.summary.tagChanges).toBe(2);
  });

  it("summarizes mixed changes in one line", () => {
    const diff = computeVersionDiff(
      snapshot({ title: "Before", body: "one\ntwo" }),
      snapshot({ versionNumber: 2, title: "After", body: "one", tagNames: ["Coding", "New"] })
    );

    expect(describeDiff(diff.summary)).toBe("+0 −1 lines · 1 field · 1 tag");
  });

  it("handles an empty body on either side", () => {
    const emptied = computeVersionDiff(
      snapshot({ body: "something" }),
      snapshot({ versionNumber: 2, body: "" })
    );
    expect(emptied.summary.removedLines).toBe(1);
    expect(emptied.summary.addedLines).toBe(0);
  });
});
