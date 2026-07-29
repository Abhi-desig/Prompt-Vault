import type { Prisma } from "@prisma/client";
import { OWNER_ID, prisma } from "./db";
import { computeVersionDiff, type VersionDiff, type VersionSnapshot } from "./diff";
import { ConflictError, NotFoundError } from "./errors";
import { normalizeModel } from "./models";
import { buildSearchText, normalizeSearchQuery } from "./search";
import {
  normalizeTagNames,
  sameTagSet,
  slugifyTag,
  upsertTags,
  type NormalizedTag,
} from "./tags";
import type {
  CreatePromptRequest,
  ListPromptsRequest,
  SortOption,
  UpdatePromptRequest,
} from "./validation";

/**
 * PromptVault service layer — all business logic lives here.
 *
 * Route handlers are thin: validate, call one of these functions, serialize the
 * result. Keeping the rules in plain async functions means the versioning
 * behavior (the part worth getting right) is tested directly, without HTTP.
 *
 * The one invariant every function upholds: a `PromptVersion` row, once written,
 * is never updated. Editing appends. Restoring appends. Only permanent deletion
 * of the parent prompt removes versions, and it removes all of them at once.
 */

const versionInclude = {
  tags: { include: { tag: true }, orderBy: { tag: { name: "asc" } } },
  restoredFrom: { select: { versionNumber: true } },
} satisfies Prisma.PromptVersionInclude;

type VersionWithTags = Prisma.PromptVersionGetPayload<{
  include: typeof versionInclude;
}>;

const versionSummarySelect = {
  id: true,
  versionNumber: true,
  title: true,
  model: true,
  note: true,
  createdAt: true,
  restoredFromVersionId: true,
  restoredFrom: { select: { versionNumber: true } },
} satisfies Prisma.PromptVersionSelect;

// ---------------------------------------------------------------------------
// Returned shapes
// ---------------------------------------------------------------------------

export interface VersionSummary {
  id: string;
  versionNumber: number;
  title: string;
  model: string;
  note: string | null;
  /** Set when this version was created by restoring an earlier one. */
  restoredFromVersionNumber: number | null;
  createdAt: Date;
}

export interface FullVersion extends VersionSummary {
  body: string;
  tags: string[];
}

export interface PromptListItem {
  id: string;
  title: string;
  model: string;
  tags: string[];
  /** Truncated single-line preview for the card. */
  excerpt: string;
  /**
   * Full prompt text. Included so "copy" on a card copies the real prompt rather
   * than the truncated excerpt — the whole point of a card-level copy button.
   */
  body: string;
  /** Version number currently shown, i.e. the newest. */
  versionNumber: number;
  versionCount: number;
  isFavorite: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PromptDetail {
  id: string;
  isFavorite: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  current: FullVersion;
  /** Newest first. Bodies omitted — fetch a single version for that. */
  versions: VersionSummary[];
  versionCount: number;
}

export interface PromptListResult {
  items: PromptListItem[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

/**
 * Result of any content-changing save. `createdVersion` is false when the save
 * was a no-op, which the UI reports differently ("no changes to save") from a
 * real version bump.
 */
export interface SaveResult {
  detail: PromptDetail;
  createdVersion: boolean;
  versionNumber: number;
}

export interface TagWithCount {
  id: string;
  name: string;
  slug: string;
  count: number;
}

export interface ModelWithCount {
  model: string;
  count: number;
}

const EXCERPT_LENGTH = 200;

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listPrompts(
  filters: ListPromptsRequest
): Promise<PromptListResult> {
  const where = buildPromptWhere(filters);

  const [rows, total] = await Promise.all([
    prisma.prompt.findMany({
      where,
      orderBy: orderByFor(filters.sort),
      take: filters.limit,
      skip: filters.offset,
      include: {
        currentVersion: { include: versionInclude },
        _count: { select: { versions: true } },
      },
    }),
    prisma.prompt.count({ where }),
  ]);

  const items: PromptListItem[] = [];
  for (const row of rows) {
    // Defensive: a prompt without a current version cannot happen through the
    // service layer, since creation sets the pointer inside the transaction.
    if (!row.currentVersion) continue;
    const current = row.currentVersion;
    items.push({
      id: row.id,
      title: current.title,
      model: current.model,
      tags: current.tags.map((t) => t.tag.name),
      excerpt: buildExcerpt(current.body),
      body: current.body,
      versionNumber: current.versionNumber,
      versionCount: row._count.versions,
      isFavorite: row.isFavorite,
      deletedAt: row.deletedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  return {
    items,
    total,
    limit: filters.limit,
    offset: filters.offset,
    hasMore: filters.offset + items.length < total,
  };
}

/**
 * Full detail for one prompt. Soft-deleted prompts are returned so the trash
 * view can show them; callers that care check `deletedAt`.
 */
export async function getPromptDetail(id: string): Promise<PromptDetail> {
  const prompt = await prisma.prompt.findFirst({
    where: { id, ownerId: OWNER_ID },
    include: {
      currentVersion: { include: versionInclude },
      versions: {
        orderBy: { versionNumber: "desc" },
        select: versionSummarySelect,
      },
      _count: { select: { versions: true } },
    },
  });

  if (!prompt || !prompt.currentVersion) {
    throw new NotFoundError("Prompt not found");
  }

  return {
    id: prompt.id,
    isFavorite: prompt.isFavorite,
    deletedAt: prompt.deletedAt,
    createdAt: prompt.createdAt,
    updatedAt: prompt.updatedAt,
    current: toFullVersion(prompt.currentVersion),
    versions: prompt.versions.map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
      title: v.title,
      model: v.model,
      note: v.note,
      restoredFromVersionNumber: v.restoredFrom?.versionNumber ?? null,
      createdAt: v.createdAt,
    })),
    versionCount: prompt._count.versions,
  };
}

export async function getVersion(
  promptId: string,
  versionNumber: number
): Promise<FullVersion> {
  const version = await prisma.promptVersion.findUnique({
    where: { promptId_versionNumber: { promptId, versionNumber } },
    include: versionInclude,
  });

  if (!version) {
    throw new NotFoundError(`Version ${versionNumber} not found`);
  }

  return toFullVersion(version);
}

/** Compare two versions of the same prompt. */
export async function diffVersions(
  promptId: string,
  fromVersion: number,
  toVersion: number
): Promise<VersionDiff> {
  const [from, to] = await Promise.all([
    getVersion(promptId, fromVersion),
    getVersion(promptId, toVersion),
  ]);

  return computeVersionDiff(toSnapshot(from), toSnapshot(to));
}

/**
 * Tag vocabulary with usage counts. Counts only versions that are *current* for
 * a live prompt, so the filter bar reflects what a user would actually find
 * rather than every tag that ever existed in history.
 */
export async function listTags(): Promise<TagWithCount[]> {
  const tags = await prisma.tag.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: {
          versions: { where: { version: { currentOf: { deletedAt: null } } } },
        },
      },
    },
  });

  return tags
    .map((tag) => ({
      id: tag.id,
      name: tag.name,
      slug: tag.slug,
      count: tag._count.versions,
    }))
    .filter((tag) => tag.count > 0);
}

/** Models actually in use, most-used first — drives the model filter. */
export async function listModelsInUse(): Promise<ModelWithCount[]> {
  const grouped = await prisma.promptVersion.groupBy({
    by: ["model"],
    where: { currentOf: { deletedAt: null } },
    _count: { model: true },
  });

  return grouped
    .map((row) => ({ model: row.model, count: row._count.model }))
    .sort((a, b) => b.count - a.count || a.model.localeCompare(b.model));
}

export async function countPrompts(): Promise<{
  live: number;
  deleted: number;
  favorites: number;
  versions: number;
}> {
  const [live, deleted, favorites, versions] = await Promise.all([
    prisma.prompt.count({ where: { ownerId: OWNER_ID, deletedAt: null } }),
    prisma.prompt.count({ where: { ownerId: OWNER_ID, deletedAt: { not: null } } }),
    prisma.prompt.count({
      where: { ownerId: OWNER_ID, deletedAt: null, isFavorite: true },
    }),
    prisma.promptVersion.count({ where: { prompt: { deletedAt: null } } }),
  ]);

  return { live, deleted, favorites, versions };
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export async function createPrompt(
  input: CreatePromptRequest
): Promise<PromptDetail> {
  const tagNames = normalizeTagNames(input.tags);
  const model = normalizeModel(input.model);

  const promptId = await prisma.$transaction(async (tx) => {
    const tagRows = await upsertTags(tx, tagNames);
    const prompt = await tx.prompt.create({ data: { ownerId: OWNER_ID } });

    const version = await tx.promptVersion.create({
      data: {
        promptId: prompt.id,
        versionNumber: 1,
        title: input.title,
        body: input.body,
        model,
        note: cleanNote(input.note),
        searchText: buildSearchText({
          title: input.title,
          body: input.body,
          model,
          tagNames: tagNames.map((t) => t.name),
        }),
        tags: { create: tagRows.map((tag) => ({ tagId: tag.id })) },
      },
    });

    await tx.prompt.update({
      where: { id: prompt.id },
      data: { currentVersionId: version.id },
    });

    return prompt.id;
  });

  return getPromptDetail(promptId);
}

/**
 * Edit a prompt by appending a new version.
 *
 * Omitted fields inherit from the current version (PATCH semantics). If the
 * resulting content is identical to the current version, nothing is written —
 * otherwise opening the editor and hitting save would litter the history with
 * meaningless versions. The `note` field is deliberately excluded from that
 * comparison: a note describes a change, so it cannot be the change.
 */
export async function updatePrompt(
  id: string,
  input: UpdatePromptRequest
): Promise<SaveResult> {
  const { current } = await loadCurrentVersion(id);
  const currentTagNames = current.tags.map((t) => t.tag.name);

  const nextTitle = input.title ?? current.title;
  const nextBody = input.body ?? current.body;
  const nextModel =
    input.model !== undefined ? normalizeModel(input.model) : current.model;
  const nextTags = normalizeTagNames(input.tags ?? currentTagNames);

  const unchanged =
    nextTitle === current.title &&
    nextBody === current.body &&
    nextModel === current.model &&
    sameTagSet(
      currentTagNames,
      nextTags.map((t) => t.name)
    );

  if (unchanged) {
    return {
      detail: await getPromptDetail(id),
      createdVersion: false,
      versionNumber: current.versionNumber,
    };
  }

  const version = await appendVersion({
    promptId: id,
    previousVersionNumber: current.versionNumber,
    title: nextTitle,
    body: nextBody,
    model: nextModel,
    note: cleanNote(input.note),
    tags: nextTags,
    restoredFromVersionId: null,
  });

  return {
    detail: await getPromptDetail(id),
    createdVersion: true,
    versionNumber: version.versionNumber,
  };
}

/**
 * Restore an earlier version — by appending a copy of it as a NEW version.
 *
 * Nothing is rewound: versions between the source and the current head stay
 * exactly where they are, and the restore itself becomes a visible entry in the
 * timeline. Restoring a version whose content already matches the head is a
 * no-op rather than a duplicate.
 */
export async function restoreVersion(
  promptId: string,
  versionNumber: number
): Promise<SaveResult> {
  const { current } = await loadCurrentVersion(promptId);
  const source = await prisma.promptVersion.findUnique({
    where: { promptId_versionNumber: { promptId, versionNumber } },
    include: versionInclude,
  });

  if (!source) {
    throw new NotFoundError(`Version ${versionNumber} not found`);
  }

  const sourceTagNames = source.tags.map((t) => t.tag.name);
  const currentTagNames = current.tags.map((t) => t.tag.name);

  const alreadyCurrent =
    source.title === current.title &&
    source.body === current.body &&
    source.model === current.model &&
    sameTagSet(currentTagNames, sourceTagNames);

  if (alreadyCurrent) {
    return {
      detail: await getPromptDetail(promptId),
      createdVersion: false,
      versionNumber: current.versionNumber,
    };
  }

  const version = await appendVersion({
    promptId,
    previousVersionNumber: current.versionNumber,
    title: source.title,
    body: source.body,
    model: source.model,
    note: `Restored from v${source.versionNumber}`,
    tags: normalizeTagNames(sourceTagNames),
    restoredFromVersionId: source.id,
  });

  return {
    detail: await getPromptDetail(promptId),
    createdVersion: true,
    versionNumber: version.versionNumber,
  };
}

export async function toggleFavorite(
  id: string,
  isFavorite?: boolean
): Promise<PromptDetail> {
  const prompt = await prisma.prompt.findFirst({
    where: { id, ownerId: OWNER_ID },
    select: { id: true, isFavorite: true },
  });
  if (!prompt) throw new NotFoundError("Prompt not found");

  await prisma.prompt.update({
    where: { id },
    data: { isFavorite: isFavorite ?? !prompt.isFavorite },
  });

  return getPromptDetail(id);
}

/** Move a prompt to the trash. Reversible, and history is untouched. */
export async function softDeletePrompt(id: string): Promise<void> {
  const prompt = await prisma.prompt.findFirst({
    where: { id, ownerId: OWNER_ID, deletedAt: null },
    select: { id: true },
  });
  if (!prompt) throw new NotFoundError("Prompt not found");

  await prisma.prompt.update({ where: { id }, data: { deletedAt: new Date() } });
}

export async function restorePrompt(id: string): Promise<PromptDetail> {
  const prompt = await prisma.prompt.findFirst({
    where: { id, ownerId: OWNER_ID, deletedAt: { not: null } },
    select: { id: true },
  });
  if (!prompt) throw new NotFoundError("Prompt is not in the trash");

  await prisma.prompt.update({ where: { id }, data: { deletedAt: null } });
  return getPromptDetail(id);
}

/**
 * Permanently delete a prompt and every version of it. This is the only
 * operation in the app that destroys history, which is why it lives behind its
 * own endpoint and its own confirmation.
 */
export async function hardDeletePrompt(id: string): Promise<void> {
  const prompt = await prisma.prompt.findFirst({
    where: { id, ownerId: OWNER_ID },
    select: { id: true },
  });
  if (!prompt) throw new NotFoundError("Prompt not found");

  // Break the Prompt -> current version FK before the cascade, so SQLite does
  // not have to resolve a circular reference during the delete.
  await prisma.prompt.update({ where: { id }, data: { currentVersionId: null } });
  await prisma.prompt.delete({ where: { id } });
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

interface AppendVersionArgs {
  promptId: string;
  /** Version number of the current head; the new version is this plus one. */
  previousVersionNumber: number;
  title: string;
  body: string;
  model: string;
  note: string | null;
  tags: NormalizedTag[];
  restoredFromVersionId: string | null;
}

/**
 * The single place a version row is created after v1. Both editing and
 * restoring funnel through here, so the append-only rule, the search index, and
 * the current-version pointer can only ever be updated together.
 */
async function appendVersion(args: AppendVersionArgs) {
  try {
    return await prisma.$transaction(async (tx) => {
      const tagRows = await upsertTags(tx, args.tags);

      const version = await tx.promptVersion.create({
        data: {
          promptId: args.promptId,
          versionNumber: args.previousVersionNumber + 1,
          title: args.title,
          body: args.body,
          model: args.model,
          note: args.note,
          searchText: buildSearchText({
            title: args.title,
            body: args.body,
            model: args.model,
            tagNames: args.tags.map((t) => t.name),
          }),
          restoredFromVersionId: args.restoredFromVersionId,
          tags: { create: tagRows.map((tag) => ({ tagId: tag.id })) },
        },
      });

      // Also bumps `updatedAt`, which is what "recently edited" sorts on.
      await tx.prompt.update({
        where: { id: args.promptId },
        data: { currentVersionId: version.id },
      });

      return version;
    });
  } catch (error) {
    // @@unique([promptId, versionNumber]) rejected the write, meaning another
    // save landed between our read of the head and this insert. Surfacing a
    // conflict is the honest outcome: silently renumbering would hide the fact
    // that the user is editing a stale copy.
    if (isUniqueConstraintViolation(error)) {
      throw new ConflictError(
        "This prompt was edited somewhere else. Reload to see the latest version, then re-apply your changes."
      );
    }
    throw error;
  }
}

async function loadCurrentVersion(
  id: string
): Promise<{ promptId: string; current: VersionWithTags }> {
  const prompt = await prisma.prompt.findFirst({
    where: { id, ownerId: OWNER_ID, deletedAt: null },
    include: { currentVersion: { include: versionInclude } },
  });

  if (!prompt || !prompt.currentVersion) {
    throw new NotFoundError("Prompt not found");
  }

  return { promptId: prompt.id, current: prompt.currentVersion };
}

function buildPromptWhere(filters: ListPromptsRequest): Prisma.PromptWhereInput {
  const versionFilter: Prisma.PromptVersionWhereInput = {};

  const query = normalizeSearchQuery(filters.q);
  if (query) {
    // `searchText` is already lowercased, so this is a case-insensitive match on
    // every provider. Note that `%` and `_` typed by the user act as LIKE
    // wildcards here — it over-matches rather than failing, and moving to FTS5
    // removes the quirk entirely.
    versionFilter.searchText = { contains: query };
  }

  if (filters.model) {
    versionFilter.model = normalizeModel(filters.model);
  }

  const tagSlugs = filters.tags.map(slugifyTag).filter(Boolean);
  if (tagSlugs.length > 0) {
    // ANDed, not ORed: selecting "video" and "coding" means prompts carrying
    // both, which is what a narrowing filter should do.
    versionFilter.AND = tagSlugs.map((slug) => ({
      tags: { some: { tag: { slug } } },
    }));
  }

  return {
    ownerId: OWNER_ID,
    deletedAt: filters.deleted ? { not: null } : null,
    ...(filters.favoritesOnly ? { isFavorite: true } : {}),
    ...(Object.keys(versionFilter).length > 0
      ? { currentVersion: versionFilter }
      : {}),
  };
}

function orderByFor(sort: SortOption): Prisma.PromptOrderByWithRelationInput {
  switch (sort) {
    case "oldest":
      return { createdAt: "asc" };
    case "title":
      return { currentVersion: { title: "asc" } };
    case "versions":
      return { versions: { _count: "desc" } };
    case "recent":
    default:
      return { updatedAt: "desc" };
  }
}

function toFullVersion(version: VersionWithTags): FullVersion {
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    title: version.title,
    body: version.body,
    model: version.model,
    note: version.note,
    tags: version.tags.map((t) => t.tag.name),
    restoredFromVersionNumber: version.restoredFrom?.versionNumber ?? null,
    createdAt: version.createdAt,
  };
}

export function toSnapshot(version: FullVersion): VersionSnapshot {
  return {
    versionNumber: version.versionNumber,
    title: version.title,
    body: version.body,
    model: version.model,
    tagNames: version.tags,
    note: version.note,
    createdAt: version.createdAt,
  };
}

function buildExcerpt(body: string): string {
  const collapsed = body.replace(/\s+/g, " ").trim();
  return collapsed.length > EXCERPT_LENGTH
    ? `${collapsed.slice(0, EXCERPT_LENGTH).trimEnd()}…`
    : collapsed;
}

function cleanNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim();
  return trimmed ? trimmed : null;
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "P2002"
  );
}
