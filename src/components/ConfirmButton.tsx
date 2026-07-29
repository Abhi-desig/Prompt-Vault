"use client";

import { useState } from "react";
import { btnBase, btnSecondary, cn } from "./ui";

/**
 * Two-step confirmation for actions that are hard or impossible to undo.
 *
 * An inline panel is used rather than `window.confirm` so the consequence can be
 * spelled out in the app's own words — "this creates a new version", "this
 * deletes every version" — which is the part that actually prevents mistakes.
 */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  onConfirm,
  className,
  tone = "neutral",
  disabled,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
  className?: string;
  tone?: "neutral" | "danger";
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!armed) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setArmed(true)}
        className={cn(
          btnBase,
          tone === "danger"
            ? "border border-red-300 bg-white text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-neutral-900 dark:text-red-400 dark:hover:bg-red-950"
            : btnSecondary,
          className
        )}
      >
        {label}
      </button>
    );
  }

  return (
    <span
      role="group"
      aria-label={question}
      className={cn(
        "inline-flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm",
        tone === "danger"
          ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/50"
          : "border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800"
      )}
    >
      <span
        className={
          tone === "danger"
            ? "text-red-800 dark:text-red-300"
            : "text-neutral-700 dark:text-neutral-200"
        }
      >
        {question}
      </span>

      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setArmed(false);
          }
        }}
        className={cn(
          "rounded-md px-2 py-1 text-xs font-semibold text-white disabled:opacity-50",
          tone === "danger"
            ? "bg-red-600 hover:bg-red-500"
            : "bg-indigo-600 hover:bg-indigo-500"
        )}
      >
        {busy ? "Working…" : confirmLabel}
      </button>

      <button
        type="button"
        onClick={() => setArmed(false)}
        className="rounded-md px-2 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700"
      >
        Cancel
      </button>
    </span>
  );
}
