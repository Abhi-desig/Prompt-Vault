import type { Prisma, Tag } from "@prisma/client";

export const MAX_TAGS_PER_PROMPT = 12;
export const MAX_TAG_LENGTH = 40;

/**
 * Normalized lookup key for a tag. Uniqueness lives on the slug, not the
 * display name, so "Video", "video", and " VIDEO " all resolve to one row while
 * the user still sees the capitalization they first typed.
 */
export function slugifyTag(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface NormalizedTag {
  name: string;
  slug: string;
}

/**
 * Clean a raw list of tag names: trim, drop blanks and anything that slugifies
 * to nothing (e.g. "!!!"), truncate over-long names, and de-duplicate by slug
 * while keeping the first display form and the caller's ordering.
 */
export function normalizeTagNames(names: readonly string[]): NormalizedTag[] {
  const seen = new Map<string, NormalizedTag>();

  for (const raw of names) {
    const name = raw.trim().slice(0, MAX_TAG_LENGTH);
    if (!name) continue;
    const slug = slugifyTag(name);
    if (!slug) continue;
    if (!seen.has(slug)) seen.set(slug, { name, slug });
  }

  return [...seen.values()].slice(0, MAX_TAGS_PER_PROMPT);
}

/**
 * Resolve tag names to Tag rows inside a transaction, creating any that do not
 * exist yet. Returns rows in the same order as the input.
 */
export async function upsertTags(
  tx: Prisma.TransactionClient,
  names: readonly NormalizedTag[]
): Promise<Tag[]> {
  const rows: Tag[] = [];
  for (const { name, slug } of names) {
    rows.push(
      await tx.tag.upsert({
        where: { slug },
        update: {},
        create: { name, slug },
      })
    );
  }
  return rows;
}

/** Sort tag names for display and for stable comparison between versions. */
export function sortTagNames(names: readonly string[]): string[] {
  return [...names].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" })
  );
}

/** True when two tag sets are equivalent, ignoring order and capitalization. */
export function sameTagSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const left = new Set(a.map(slugifyTag));
  for (const name of b) {
    if (!left.has(slugifyTag(name))) return false;
  }
  return true;
}
