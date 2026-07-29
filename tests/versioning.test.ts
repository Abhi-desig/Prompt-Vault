import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import {
  createPrompt,
  diffVersions,
  getPromptDetail,
  getVersion,
  restoreVersion,
  updatePrompt,
} from "@/lib/prompts";
import { makePrompt, resetDatabase } from "./helpers";

/**
 * The append-only versioning contract. These are the tests that matter: if any
 * of them fails, the app has lost the property it exists to provide.
 */

beforeEach(resetDatabase);

describe("createPrompt", () => {
  it("starts history at version 1 and points the prompt at it", async () => {
    const detail = await makePrompt({ title: "Storyboard helper" });

    expect(detail.versionCount).toBe(1);
    expect(detail.current.versionNumber).toBe(1);
    expect(detail.versions.map((v) => v.versionNumber)).toEqual([1]);

    const row = await prisma.prompt.findUniqueOrThrow({
      where: { id: detail.id },
    });
    expect(row.currentVersionId).toBe(detail.current.id);
  });

  it("normalizes the model and de-duplicates tags case-insensitively", async () => {
    const detail = await makePrompt({
      model: "  Stable Diffusion ",
      tags: ["Video", "video", " VIDEO ", "Coding"],
    });

    expect(detail.current.model).toBe("stable-diffusion");
    expect(detail.current.tags).toEqual(["Coding", "Video"]);
  });

  it("keeps the display form a tag was first created with", async () => {
    // Uniqueness lives on the slug, so the second prompt reuses the existing
    // "Video" row rather than creating a near-duplicate "video".
    await makePrompt({ title: "First", tags: ["Video"] });
    const second = await makePrompt({ title: "Second", tags: ["video"] });

    expect(second.current.tags).toEqual(["Video"]);
    expect(await prisma.tag.count()).toBe(1);
  });
});

describe("updatePrompt", () => {
  it("appends a new version and leaves the previous one byte-identical", async () => {
    const created = await makePrompt({
      title: "Original title",
      body: "Original body",
      tags: ["video"],
    });

    // Capture the raw row before editing, so we can prove it was not touched.
    const before = await prisma.promptVersion.findUniqueOrThrow({
      where: { id: created.current.id },
    });

    const result = await updatePrompt(created.id, {
      title: "Revised title",
      body: "Revised body",
    });

    expect(result.createdVersion).toBe(true);
    expect(result.versionNumber).toBe(2);
    expect(result.detail.current.title).toBe("Revised title");
    expect(result.detail.versionCount).toBe(2);

    const after = await prisma.promptVersion.findUniqueOrThrow({
      where: { id: created.current.id },
    });
    expect(after).toEqual(before);

    // v1 is still readable in full, including its tags.
    const v1 = await getVersion(created.id, 1);
    expect(v1.title).toBe("Original title");
    expect(v1.body).toBe("Original body");
    expect(v1.tags).toEqual(["video"]);
  });

  it("inherits omitted fields from the current version", async () => {
    const created = await makePrompt({
      title: "Keep me",
      body: "Original body",
      model: "claude",
      tags: ["coding"],
    });

    const { detail } = await updatePrompt(created.id, { body: "Only the body moved" });

    expect(detail.current.title).toBe("Keep me");
    expect(detail.current.model).toBe("claude");
    expect(detail.current.tags).toEqual(["coding"]);
    expect(detail.current.body).toBe("Only the body moved");
  });

  it("writes no version when nothing actually changed", async () => {
    const created = await makePrompt({
      title: "Same",
      body: "Same body",
      model: "gpt",
      tags: ["coding", "video"],
    });

    const result = await updatePrompt(created.id, {
      title: "Same",
      body: "Same body",
      model: "gpt",
      // Different order and casing, same set.
      tags: ["VIDEO", "Coding"],
    });

    expect(result.createdVersion).toBe(false);
    expect(result.versionNumber).toBe(1);
    expect(result.detail.versionCount).toBe(1);
  });

  it("treats a note-only save as no change, since a note describes a change", async () => {
    const created = await makePrompt();

    const result = await updatePrompt(created.id, {
      title: created.current.title,
      note: "just adding a comment",
    });

    expect(result.createdVersion).toBe(false);
    expect(result.detail.versionCount).toBe(1);
  });

  it("treats a tag-only edit as a real change and surfaces it in the diff", async () => {
    const created = await makePrompt({ tags: ["video"] });

    const result = await updatePrompt(created.id, { tags: ["video", "cinematic"] });
    expect(result.createdVersion).toBe(true);
    expect(result.versionNumber).toBe(2);

    const diff = await diffVersions(created.id, 1, 2);
    expect(diff.tags.added).toEqual(["cinematic"]);
    expect(diff.tags.removed).toEqual([]);
    expect(diff.summary.identical).toBe(false);
    expect(diff.summary.tagChanges).toBe(1);
  });

  it("records the note on the version it belongs to", async () => {
    const created = await makePrompt();
    await updatePrompt(created.id, {
      body: "Tightened the wording",
      note: "shortened for clarity",
    });

    const detail = await getPromptDetail(created.id);
    expect(detail.current.note).toBe("shortened for clarity");
    expect(detail.versions.find((v) => v.versionNumber === 1)?.note).toBeNull();
  });

  it("rejects edits to a prompt that does not exist", async () => {
    await expect(updatePrompt("nope", { body: "x" })).rejects.toThrow(NotFoundError);
  });
});

describe("restoreVersion", () => {
  it("restores by appending a copy, keeping the versions in between", async () => {
    const created = await makePrompt({ title: "v1 title", body: "v1 body" });
    await updatePrompt(created.id, { title: "v2 title", body: "v2 body" });
    await updatePrompt(created.id, { title: "v3 title", body: "v3 body" });

    const result = await restoreVersion(created.id, 1);

    expect(result.createdVersion).toBe(true);
    expect(result.versionNumber).toBe(4);

    // v4 carries v1's content...
    expect(result.detail.current.title).toBe("v1 title");
    expect(result.detail.current.body).toBe("v1 body");

    // ...and nothing was rewound or removed.
    expect(result.detail.versions.map((v) => v.versionNumber)).toEqual([4, 3, 2, 1]);
    expect((await getVersion(created.id, 2)).title).toBe("v2 title");
    expect((await getVersion(created.id, 3)).title).toBe("v3 title");
  });

  it("marks the restore in the timeline with its source version", async () => {
    const created = await makePrompt({ body: "first" });
    await updatePrompt(created.id, { body: "second" });

    const { detail } = await restoreVersion(created.id, 1);

    expect(detail.current.restoredFromVersionNumber).toBe(1);
    expect(detail.current.note).toBe("Restored from v1");
  });

  it("restores tags along with the text", async () => {
    const created = await makePrompt({ tags: ["video", "cinematic"] });
    await updatePrompt(created.id, { tags: ["coding"] });

    const { detail } = await restoreVersion(created.id, 1);
    expect(detail.current.tags).toEqual(["cinematic", "video"]);
  });

  it("is a no-op when the target version is already the current content", async () => {
    const created = await makePrompt();

    const result = await restoreVersion(created.id, 1);

    expect(result.createdVersion).toBe(false);
    expect(result.detail.versionCount).toBe(1);
  });

  it("rejects a version number that does not exist", async () => {
    const created = await makePrompt();
    await expect(restoreVersion(created.id, 99)).rejects.toThrow(NotFoundError);
  });
});

describe("version numbering", () => {
  it("refuses a duplicate version number at the database level", async () => {
    const created = await makePrompt();

    await expect(
      prisma.promptVersion.create({
        data: {
          promptId: created.id,
          versionNumber: 1,
          title: "collision",
          body: "collision",
          model: "gpt",
          searchText: "collision",
        },
      })
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("reports a conflict instead of losing an edit when the head moved", async () => {
    const created = await makePrompt();

    // Simulate a concurrent save landing after our read of the head: version 2
    // already exists, but the prompt still points at version 1.
    await prisma.promptVersion.create({
      data: {
        promptId: created.id,
        versionNumber: 2,
        title: "written by someone else",
        body: "written by someone else",
        model: "gpt",
        searchText: "written by someone else",
      },
    });

    await expect(
      updatePrompt(created.id, { body: "my competing edit" })
    ).rejects.toThrow(ConflictError);

    // The competing version is intact — nothing was overwritten or renumbered.
    expect((await getVersion(created.id, 2)).title).toBe("written by someone else");
  });
});
