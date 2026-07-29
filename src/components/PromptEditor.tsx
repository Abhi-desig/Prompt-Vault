"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PromptDetailDTO } from "@/lib/dto";
import { MAX_BODY_LENGTH, MAX_NOTE_LENGTH, MAX_TITLE_LENGTH } from "@/lib/validation";
import { ModelPicker } from "./ModelPicker";
import { TagInput } from "./TagInput";
import { btnPrimary, btnSecondary, cn, inputClass, labelClass } from "./ui";

/**
 * Create/edit form.
 *
 * Used for both a brand-new prompt and an edit of an existing one, because the
 * fields are identical — the only difference is the endpoint and the wording of
 * the save confirmation. On an edit, the confirmation names the version that was
 * created and points out that the previous one is still in history: the app's
 * defining behavior should be stated, not left for the user to discover.
 */

export interface EditorSubmitResult {
  createdVersion: boolean;
  versionNumber: number;
}

export function PromptEditor({
  prompt,
  tagSuggestions,
  onCancel,
}: {
  /** Existing prompt to edit; omit to create a new one. */
  prompt?: PromptDetailDTO;
  tagSuggestions?: string[];
  onCancel?: () => void;
}) {
  const router = useRouter();
  const editing = prompt !== undefined;

  const [title, setTitle] = useState(prompt?.current.title ?? "");
  const [body, setBody] = useState(prompt?.current.body ?? "");
  const [model, setModel] = useState(prompt?.current.model ?? "claude");
  const [tags, setTags] = useState<string[]>(prompt?.current.tags ?? []);
  const [note, setNote] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [status, setStatus] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    setStatus(null);

    try {
      const response = await fetch(
        editing ? `/api/prompts/${prompt.id}` : "/api/prompts",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, body, model, tags, note }),
        }
      );

      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Something went wrong");
        setFieldErrors(payload.fields ?? {});
        return;
      }

      if (!editing) {
        router.push(`/prompts/${payload.id}`);
        return;
      }

      const result = payload as EditorSubmitResult;
      if (result.createdVersion) {
        setStatus(
          `Saved as v${result.versionNumber}. v${result.versionNumber - 1} is kept in history.`
        );
        setNote("");
        // Refresh so the version timeline and metadata reflect the new version.
        router.refresh();
      } else {
        setStatus("No changes to save — this matches the current version.");
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <Field label="Title" errors={fieldErrors.title}>
        <input
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={MAX_TITLE_LENGTH}
          required
          placeholder="What does this prompt do?"
          className={cn(inputClass, "w-full")}
        />
      </Field>

      <Field
        label="Prompt text"
        errors={fieldErrors.body}
        hint={`${body.length.toLocaleString()} / ${MAX_BODY_LENGTH.toLocaleString()} characters`}
      >
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={MAX_BODY_LENGTH}
          required
          rows={14}
          spellCheck={false}
          placeholder="Paste or write the prompt exactly as you send it to the model…"
          className={cn(inputClass, "w-full resize-y font-mono leading-relaxed")}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Model" errors={fieldErrors.model}>
          <ModelPicker value={model} onChange={setModel} />
        </Field>

        <Field label="Tags" errors={fieldErrors.tags}>
          <TagInput
            value={tags}
            onChange={setTags}
            suggestions={tagSuggestions}
          />
        </Field>
      </div>

      {editing ? (
        <Field
          label="What changed? (optional)"
          errors={fieldErrors.note}
          hint="Shown next to this version in the history."
        >
          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={MAX_NOTE_LENGTH}
            placeholder="e.g. tightened the wording, added an output format"
            className={cn(inputClass, "w-full")}
          />
        </Field>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      ) : null}

      {status ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
        >
          {status}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <button type="submit" disabled={saving} className={btnPrimary}>
          {saving
            ? "Saving…"
            : editing
              ? `Save as v${prompt.current.versionNumber + 1}`
              : "Save prompt"}
        </button>

        {onCancel ? (
          <button type="button" onClick={onCancel} className={btnSecondary}>
            Cancel
          </button>
        ) : null}

        {editing ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-500">
            Editing never overwrites v{prompt.current.versionNumber}.
          </p>
        ) : null}
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  errors,
  children,
}: {
  label: string;
  hint?: string;
  errors?: string[];
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className={labelClass}>{label}</span>
        {hint ? (
          <span className="text-xs text-neutral-400 dark:text-neutral-500">
            {hint}
          </span>
        ) : null}
      </span>
      {children}
      {errors?.length ? (
        <span className="text-xs text-red-600 dark:text-red-400">
          {errors.join(". ")}
        </span>
      ) : null}
    </label>
  );
}
