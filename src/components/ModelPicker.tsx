"use client";

import { useState } from "react";
import { KNOWN_MODELS, getModelMeta, normalizeModel } from "@/lib/models";
import { cn, inputClass } from "./ui";

const CUSTOM = "__custom__";

/**
 * Model selector over the known registry, with an escape hatch.
 *
 * The stored column is free-form on purpose — new models ship constantly — so
 * "Other" reveals a text field rather than blocking the save. A value that is not
 * in the registry (e.g. loaded from an existing prompt) opens in custom mode.
 */
export function ModelPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (model: string) => void;
}) {
  const isKnown = KNOWN_MODELS.some((m) => m.id === normalizeModel(value));
  const [custom, setCustom] = useState(!isKnown && value !== "");

  return (
    <div className="flex flex-col gap-2">
      <select
        value={custom ? CUSTOM : normalizeModel(value)}
        onChange={(event) => {
          if (event.target.value === CUSTOM) {
            setCustom(true);
            onChange("");
            return;
          }
          setCustom(false);
          onChange(event.target.value);
        }}
        aria-label="AI model this prompt was written for"
        className={cn(inputClass, "w-full")}
      >
        {KNOWN_MODELS.map((model) => (
          <option key={model.id} value={model.id}>
            {model.label} — {model.vendor} ({model.kind})
          </option>
        ))}
        <option value={CUSTOM}>Other…</option>
      </select>

      {custom ? (
        <input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Model name, e.g. flux-pro"
          aria-label="Custom model name"
          autoFocus
          className={cn(inputClass, "w-full")}
        />
      ) : null}

      {value ? (
        <p className="text-xs text-neutral-500 dark:text-neutral-500">
          Saved as <code className="font-mono">{normalizeModel(value)}</code>
          {custom ? " — shown with neutral styling since it is not a known model." : ` · ${getModelMeta(value).vendor}`}
        </p>
      ) : null}
    </div>
  );
}
