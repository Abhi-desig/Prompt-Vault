"use client";

import { useState } from "react";
import { MAX_TAGS_PER_PROMPT, slugifyTag } from "@/lib/tags";
import { cn, inputClass } from "./ui";

/**
 * Free-text tag entry with suggestions. Enter or comma commits a tag; Backspace
 * on an empty field removes the last one — the interaction people already know
 * from every other tag field.
 */
export function TagInput({
  value,
  onChange,
  suggestions = [],
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
}) {
  const [draft, setDraft] = useState("");

  const taken = new Set(value.map(slugifyTag));
  const available = suggestions.filter((name) => !taken.has(slugifyTag(name)));
  const atLimit = value.length >= MAX_TAGS_PER_PROMPT;

  function add(name: string) {
    const trimmed = name.trim();
    if (!trimmed || !slugifyTag(trimmed) || atLimit) return;
    // De-duplicate on the slug, matching what the server will do on save.
    if (taken.has(slugifyTag(trimmed))) {
      setDraft("");
      return;
    }
    onChange([...value, trimmed]);
    setDraft("");
  }

  function remove(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          inputClass,
          "w-full",
          "flex min-h-10 flex-wrap items-center gap-1.5 py-1.5"
        )}
      >
        {value.map((tag, index) => (
          <span
            key={`${tag}-${index}`}
            className="inline-flex items-center gap-1 rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
          >
            {tag}
            <button
              type="button"
              onClick={() => remove(index)}
              aria-label={`Remove tag ${tag}`}
              className="text-indigo-500 hover:text-indigo-900 dark:hover:text-indigo-100"
            >
              ×
            </button>
          </span>
        ))}

        <input
          type="text"
          value={draft}
          disabled={atLimit}
          onChange={(event) => {
            // Typing a comma commits the tag, so pasting "a, b, c" works.
            if (event.target.value.includes(",")) {
              const parts = event.target.value.split(",");
              const last = parts.pop() ?? "";
              parts.forEach(add);
              setDraft(last);
              return;
            }
            setDraft(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
            } else if (event.key === "Backspace" && draft === "" && value.length) {
              remove(value.length - 1);
            }
          }}
          onBlur={() => add(draft)}
          placeholder={
            atLimit
              ? `Tag limit reached (${MAX_TAGS_PER_PROMPT})`
              : value.length
                ? "Add another…"
                : "video, coding, cinematic…"
          }
          aria-label="Add a tag"
          className="min-w-32 flex-1 bg-transparent text-sm outline-none placeholder:text-neutral-400 disabled:cursor-not-allowed dark:placeholder:text-neutral-500"
        />
      </div>

      {available.length > 0 && !atLimit ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-neutral-500 dark:text-neutral-500">
            Existing:
          </span>
          {available.slice(0, 12).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => add(name)}
              className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
            >
              + {name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
