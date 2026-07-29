"use client";

import { useEffect, useState } from "react";
import { btnSecondary, cn } from "./ui";

/**
 * Copy prompt text to the clipboard — the single most common thing a user does
 * with a saved prompt, so it is one click from every surface that shows one.
 */
export function CopyButton({
  text,
  label = "Copy",
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1800);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      // Clipboard access can be denied, or unavailable over plain HTTP on a
      // non-localhost origin. Say so rather than silently doing nothing.
      setState("failed");
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(btnSecondary, className)}
      aria-live="polite"
    >
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
    </button>
  );
}
