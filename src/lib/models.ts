/**
 * The AI models a prompt can be written for.
 *
 * This is a plain registry rather than a database table: the set changes on
 * vendor announcements, not on user action, and keeping it in code means no
 * migration is needed to add one. The `model` column stores a free-form string,
 * so a user can type a model we have never heard of and it still works — it
 * just renders with the neutral fallback styling.
 */

export interface ModelMeta {
  /** Value stored in the database. */
  id: string;
  label: string;
  vendor: string;
  /** What the model is typically used for — shown as a hint in the picker. */
  kind: "text" | "image" | "video" | "audio" | "other";
  /** Tailwind classes for the badge. */
  badge: string;
}

export const KNOWN_MODELS: ModelMeta[] = [
  {
    id: "claude",
    label: "Claude",
    vendor: "Anthropic",
    kind: "text",
    badge:
      "bg-orange-100 text-orange-900 ring-orange-200 dark:bg-orange-950 dark:text-orange-200 dark:ring-orange-900",
  },
  {
    id: "gpt",
    label: "GPT",
    vendor: "OpenAI",
    kind: "text",
    badge:
      "bg-teal-100 text-teal-900 ring-teal-200 dark:bg-teal-950 dark:text-teal-200 dark:ring-teal-900",
  },
  {
    id: "gemini",
    label: "Gemini",
    vendor: "Google",
    kind: "text",
    badge:
      "bg-blue-100 text-blue-900 ring-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:ring-blue-900",
  },
  {
    id: "veo",
    label: "Veo",
    vendor: "Google",
    kind: "video",
    badge:
      "bg-violet-100 text-violet-900 ring-violet-200 dark:bg-violet-950 dark:text-violet-200 dark:ring-violet-900",
  },
  {
    id: "sora",
    label: "Sora",
    vendor: "OpenAI",
    kind: "video",
    badge:
      "bg-fuchsia-100 text-fuchsia-900 ring-fuchsia-200 dark:bg-fuchsia-950 dark:text-fuchsia-200 dark:ring-fuchsia-900",
  },
  {
    id: "midjourney",
    label: "Midjourney",
    vendor: "Midjourney",
    kind: "image",
    badge:
      "bg-indigo-100 text-indigo-900 ring-indigo-200 dark:bg-indigo-950 dark:text-indigo-200 dark:ring-indigo-900",
  },
  {
    id: "dall-e",
    label: "DALL·E",
    vendor: "OpenAI",
    kind: "image",
    badge:
      "bg-emerald-100 text-emerald-900 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900",
  },
  {
    id: "stable-diffusion",
    label: "Stable Diffusion",
    vendor: "Stability AI",
    kind: "image",
    badge:
      "bg-cyan-100 text-cyan-900 ring-cyan-200 dark:bg-cyan-950 dark:text-cyan-200 dark:ring-cyan-900",
  },
  {
    id: "llama",
    label: "Llama",
    vendor: "Meta",
    kind: "text",
    badge:
      "bg-sky-100 text-sky-900 ring-sky-200 dark:bg-sky-950 dark:text-sky-200 dark:ring-sky-900",
  },
  {
    id: "grok",
    label: "Grok",
    vendor: "xAI",
    kind: "text",
    badge:
      "bg-slate-200 text-slate-900 ring-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700",
  },
  {
    id: "mistral",
    label: "Mistral",
    vendor: "Mistral AI",
    kind: "text",
    badge:
      "bg-amber-100 text-amber-900 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900",
  },
  {
    id: "suno",
    label: "Suno",
    vendor: "Suno",
    kind: "audio",
    badge:
      "bg-rose-100 text-rose-900 ring-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:ring-rose-900",
  },
];

const FALLBACK_BADGE =
  "bg-neutral-200 text-neutral-800 ring-neutral-300 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-neutral-700";

const BY_ID = new Map(KNOWN_MODELS.map((m) => [m.id, m]));

/** Normalize free-form model input to a stable storage key. */
export function normalizeModel(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, "-");
}

/**
 * Metadata for rendering a model. Unknown models get a title-cased label and
 * neutral styling rather than an error — the column is intentionally open.
 */
export function getModelMeta(model: string): ModelMeta {
  const known = BY_ID.get(normalizeModel(model));
  if (known) return known;
  return {
    id: model,
    label: titleCase(model),
    vendor: "Custom",
    kind: "other",
    badge: FALLBACK_BADGE,
  };
}

export function isKnownModel(model: string): boolean {
  return BY_ID.has(normalizeModel(model));
}

function titleCase(value: string): string {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
