import { z } from "zod";
import { MAX_TAGS_PER_PROMPT, MAX_TAG_LENGTH } from "./tags";

/**
 * Request validation. Every route handler parses its input through one of these
 * schemas before touching the service layer, so services can trust their
 * arguments and there is a single place to read the wire contract.
 */

export const MAX_TITLE_LENGTH = 200;
export const MAX_BODY_LENGTH = 50_000;
export const MAX_NOTE_LENGTH = 280;
export const MAX_MODEL_LENGTH = 60;

const title = z
  .string()
  .trim()
  .min(1, "Title is required")
  .max(MAX_TITLE_LENGTH, `Title must be ${MAX_TITLE_LENGTH} characters or fewer`);

const body = z
  .string()
  .min(1, "Prompt text is required")
  .max(MAX_BODY_LENGTH, `Prompt text must be ${MAX_BODY_LENGTH} characters or fewer`);

const model = z
  .string()
  .trim()
  .min(1, "Model is required")
  .max(MAX_MODEL_LENGTH, `Model must be ${MAX_MODEL_LENGTH} characters or fewer`);

const note = z
  .string()
  .trim()
  .max(MAX_NOTE_LENGTH, `Note must be ${MAX_NOTE_LENGTH} characters or fewer`)
  .optional()
  .nullable();

const tags = z
  .array(z.string().trim().max(MAX_TAG_LENGTH))
  .max(MAX_TAGS_PER_PROMPT, `Use at most ${MAX_TAGS_PER_PROMPT} tags`);

export const createPromptSchema = z.object({
  title,
  body,
  model,
  tags: tags.default([]),
  note: note,
});

/**
 * PATCH semantics: any omitted field inherits the current version's value. At
 * least one field must be present, otherwise the request is meaningless.
 */
export const updatePromptSchema = z
  .object({
    title: title.optional(),
    body: body.optional(),
    model: model.optional(),
    tags: tags.optional(),
    note: note,
  })
  .refine(
    (value) =>
      value.title !== undefined ||
      value.body !== undefined ||
      value.model !== undefined ||
      value.tags !== undefined,
    { message: "Provide at least one of title, body, model, or tags" }
  );

/** A version number from a URL segment or query string. */
export const versionNumberSchema = z.coerce.number().int().positive();

export const SORT_OPTIONS = [
  "recent",
  "oldest",
  "title",
  "versions",
] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const listPromptsSchema = z.object({
  q: z.string().optional().nullable(),
  /** Tag slugs, ANDed together: a prompt must carry all of them. */
  tags: z.array(z.string()).default([]),
  model: z.string().optional().nullable(),
  favoritesOnly: z.boolean().default(false),
  /** When true, returns ONLY soft-deleted prompts (the trash view). */
  deleted: z.boolean().default(false),
  sort: z.enum(SORT_OPTIONS).default("recent"),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  offset: z.coerce.number().int().min(0).default(0),
});

export type CreatePromptRequest = z.infer<typeof createPromptSchema>;
export type UpdatePromptRequest = z.infer<typeof updatePromptSchema>;
export type ListPromptsRequest = z.infer<typeof listPromptsSchema>;

/**
 * Collapse a ZodError into `{ field: [messages] }`. Zod 4 keeps `.issues`
 * stable, so this avoids depending on the deprecated `.flatten()`.
 */
export function fieldErrors(error: z.ZodError): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_";
    (result[key] ??= []).push(issue.message);
  }
  return result;
}

/** Parse list filters out of a URL's query string. */
export function parseListParams(params: URLSearchParams): ListPromptsRequest {
  return listPromptsSchema.parse({
    q: params.get("q"),
    tags: params.getAll("tag").filter(Boolean),
    model: params.get("model"),
    favoritesOnly: params.get("favorites") === "1",
    deleted: params.get("deleted") === "1",
    sort: params.get("sort") ?? undefined,
    limit: params.get("limit") ?? undefined,
    offset: params.get("offset") ?? undefined,
  });
}
