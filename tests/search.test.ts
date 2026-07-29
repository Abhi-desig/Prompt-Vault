import { beforeEach, describe, expect, it } from "vitest";
import {
  hardDeletePrompt,
  listModelsInUse,
  listPrompts,
  listTags,
  restorePrompt,
  softDeletePrompt,
  toggleFavorite,
  updatePrompt,
} from "@/lib/prompts";
import { listPromptsSchema } from "@/lib/validation";
import { makePrompt, resetDatabase } from "./helpers";

/** Build filter objects without repeating every default in each test. */
const filters = (overrides: Record<string, unknown> = {}) =>
  listPromptsSchema.parse(overrides);

const titles = async (overrides: Record<string, unknown> = {}) =>
  (await listPrompts(filters(overrides))).items.map((p) => p.title);

beforeEach(resetDatabase);

describe("search", () => {
  it("matches case-insensitively across title, body, and tag name", async () => {
    await makePrompt({
      title: "Cinematic Drone Shot",
      body: "A slow aerial push over a fog-covered forest.",
      tags: ["Videography"],
    });
    await makePrompt({ title: "Unit test writer", body: "Write Vitest specs.", tags: ["Coding"] });

    expect(await titles({ q: "DRONE" })).toEqual(["Cinematic Drone Shot"]);
    expect(await titles({ q: "fog-covered" })).toEqual(["Cinematic Drone Shot"]);
    expect(await titles({ q: "videography" })).toEqual(["Cinematic Drone Shot"]);
    expect(await titles({ q: "vitest" })).toEqual(["Unit test writer"]);
    expect(await titles({ q: "nothing here" })).toEqual([]);
  });

  it("searches the current version, not older ones", async () => {
    const created = await makePrompt({ title: "Original", body: "aardvark" });
    await updatePrompt(created.id, { body: "buffalo" });

    expect(await titles({ q: "buffalo" })).toEqual(["Original"]);
    // "aardvark" only exists in v1, which is history — not the searchable state.
    expect(await titles({ q: "aardvark" })).toEqual([]);
  });

  it("ignores a blank or whitespace-only query", async () => {
    await makePrompt({ title: "Only prompt" });

    expect(await titles({ q: "" })).toEqual(["Only prompt"]);
    expect(await titles({ q: "   " })).toEqual(["Only prompt"]);
  });
});

describe("filters", () => {
  it("ANDs multiple tags together", async () => {
    await makePrompt({ title: "Both", tags: ["video", "coding"] });
    await makePrompt({ title: "Video only", tags: ["video"] });
    await makePrompt({ title: "Coding only", tags: ["coding"] });

    expect(await titles({ tags: ["video"] })).toEqual(
      expect.arrayContaining(["Both", "Video only"])
    );
    expect((await titles({ tags: ["video"] })).length).toBe(2);

    // Both tags required — not either.
    expect(await titles({ tags: ["video", "coding"] })).toEqual(["Both"]);
    expect(await titles({ tags: ["video", "coding", "audio"] })).toEqual([]);
  });

  it("filters by model, accepting unnormalized input", async () => {
    await makePrompt({ title: "Veo prompt", model: "veo" });
    await makePrompt({ title: "SD prompt", model: "stable-diffusion" });

    expect(await titles({ model: "veo" })).toEqual(["Veo prompt"]);
    expect(await titles({ model: "Stable Diffusion" })).toEqual(["SD prompt"]);
  });

  it("filters by favorite", async () => {
    const starred = await makePrompt({ title: "Starred" });
    await makePrompt({ title: "Plain" });
    await toggleFavorite(starred.id);

    expect(await titles({ favoritesOnly: true })).toEqual(["Starred"]);
    expect((await titles()).length).toBe(2);
  });

  it("combines search, tag, and model filters", async () => {
    await makePrompt({
      title: "Aerial forest",
      body: "drone footage",
      model: "veo",
      tags: ["video", "nature"],
    });
    await makePrompt({
      title: "Aerial city",
      body: "drone footage",
      model: "sora",
      tags: ["video"],
    });

    expect(await titles({ q: "drone", tags: ["video"], model: "veo" })).toEqual([
      "Aerial forest",
    ]);
  });
});

describe("sorting and pagination", () => {
  it("sorts by title, and by version count", async () => {
    const beta = await makePrompt({ title: "Beta" });
    await makePrompt({ title: "Alpha" });
    await updatePrompt(beta.id, { body: "second" });
    await updatePrompt(beta.id, { body: "third" });

    expect(await titles({ sort: "title" })).toEqual(["Alpha", "Beta"]);
    expect(await titles({ sort: "versions" })).toEqual(["Beta", "Alpha"]);
  });

  it("reports totals and paginates", async () => {
    for (const n of [1, 2, 3, 4, 5]) {
      await makePrompt({ title: `Prompt ${n}` });
    }

    const firstPage = await listPrompts(filters({ limit: 2, sort: "title" }));
    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.total).toBe(5);
    expect(firstPage.hasMore).toBe(true);

    const lastPage = await listPrompts(filters({ limit: 2, offset: 4, sort: "title" }));
    expect(lastPage.items).toHaveLength(1);
    expect(lastPage.hasMore).toBe(false);
  });

  it("reports the newest version number and total count per prompt", async () => {
    const created = await makePrompt({ title: "Iterated" });
    await updatePrompt(created.id, { body: "second" });
    await updatePrompt(created.id, { body: "third" });

    const [item] = (await listPrompts(filters())).items;
    expect(item.versionNumber).toBe(3);
    expect(item.versionCount).toBe(3);
  });
});

describe("soft delete", () => {
  it("hides deleted prompts from the list but keeps them restorable", async () => {
    const doomed = await makePrompt({ title: "Doomed" });
    await makePrompt({ title: "Kept" });

    await softDeletePrompt(doomed.id);

    expect(await titles()).toEqual(["Kept"]);
    expect(await titles({ deleted: true })).toEqual(["Doomed"]);

    const restored = await restorePrompt(doomed.id);
    expect(restored.deletedAt).toBeNull();
    expect((await titles()).sort()).toEqual(["Doomed", "Kept"]);
  });

  it("keeps full history through a delete and restore cycle", async () => {
    const created = await makePrompt({ body: "first" });
    await updatePrompt(created.id, { body: "second" });

    await softDeletePrompt(created.id);
    const restored = await restorePrompt(created.id);

    expect(restored.versionCount).toBe(2);
    expect(restored.current.body).toBe("second");
  });

  it("removes every version on permanent delete", async () => {
    const created = await makePrompt();
    await updatePrompt(created.id, { body: "second" });

    await hardDeletePrompt(created.id);

    expect(await titles()).toEqual([]);
    expect(await titles({ deleted: true })).toEqual([]);
  });
});

describe("facets", () => {
  it("counts tags across current versions of live prompts only", async () => {
    const a = await makePrompt({ tags: ["video"] });
    await makePrompt({ tags: ["video", "coding"] });

    expect(await listTags()).toEqual([
      expect.objectContaining({ slug: "coding", count: 1 }),
      expect.objectContaining({ slug: "video", count: 2 }),
    ]);

    // Retagging drops the old tag out of the facet even though history keeps it.
    await updatePrompt(a.id, { tags: ["audio"] });
    expect((await listTags()).map((t) => `${t.slug}:${t.count}`)).toEqual([
      "audio:1",
      "coding:1",
      "video:1",
    ]);

    // Deleted prompts stop contributing.
    await softDeletePrompt(a.id);
    expect((await listTags()).map((t) => t.slug)).toEqual(["coding", "video"]);
  });

  it("lists models in use, most common first", async () => {
    await makePrompt({ model: "claude" });
    await makePrompt({ model: "claude" });
    await makePrompt({ model: "veo" });

    expect(await listModelsInUse()).toEqual([
      { model: "claude", count: 2 },
      { model: "veo", count: 1 },
    ]);
  });
});
