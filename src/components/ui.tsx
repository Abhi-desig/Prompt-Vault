import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { getModelMeta } from "@/lib/models";

/** Shared visual primitives, so surfaces and buttons stay consistent. */

export const cn = clsx;

export const surface =
  "rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900";

export const btnBase =
  "inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 px-3 py-1.5";

export const btnPrimary = cn(
  btnBase,
  "bg-indigo-600 text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
);

export const btnSecondary = cn(
  btnBase,
  "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50",
  "dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
);

export const btnGhost = cn(
  btnBase,
  "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
  "dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
);

export const btnDanger = cn(
  btnBase,
  "border border-red-300 bg-white text-red-700 hover:bg-red-50",
  "dark:border-red-900 dark:bg-neutral-900 dark:text-red-400 dark:hover:bg-red-950"
);

/**
 * Width is deliberately NOT set here. Tailwind emits `w-full` and `w-auto` in a
 * fixed order regardless of class-string order, so baking `w-full` in would win
 * over a `w-auto` override at the call site. Callers set their own width.
 */
export const inputClass = cn(
  "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900",
  "placeholder:text-neutral-400 focus:border-indigo-500 focus:outline-none",
  "dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
);

export const labelClass =
  "block text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400";

export function Badge({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        className
      )}
    >
      {children}
    </span>
  );
}

/** Model badge, colored from the registry. Unknown models get neutral styling. */
export function ModelBadge({ model }: { model: string }) {
  const meta = getModelMeta(model);
  return (
    <Badge className={meta.badge} title={`${meta.vendor} · ${meta.kind}`}>
      {meta.label}
    </Badge>
  );
}

export function VersionBadge({
  versionNumber,
  className,
}: {
  versionNumber: number;
  className?: string;
}) {
  return (
    <Badge
      title={`Currently on version ${versionNumber}`}
      className={cn(
        "font-mono ring-neutral-300 text-neutral-600 dark:ring-neutral-700 dark:text-neutral-400",
        className
      )}
    >
      v{versionNumber}
    </Badge>
  );
}

export function TagChip({ name, href }: { name: string; href?: string }) {
  const classes = cn(
    "inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600",
    "dark:bg-neutral-800 dark:text-neutral-300",
    href && "hover:bg-neutral-200 dark:hover:bg-neutral-700"
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {name}
      </Link>
    );
  }
  return <span className={classes}>{name}</span>;
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        surface,
        "flex flex-col items-center gap-2 px-6 py-16 text-center"
      )}
    >
      <p className="text-base font-medium text-neutral-900 dark:text-neutral-100">
        {title}
      </p>
      {children ? (
        <div className="max-w-md text-sm text-neutral-500 dark:text-neutral-400">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Monospace block for prompt text, preserving the author's line breaks. */
export function PromptBody({
  body,
  className,
}: {
  body: string;
  className?: string;
}) {
  return (
    <pre
      className={cn(
        "overflow-x-auto whitespace-pre-wrap break-words font-mono text-sm leading-relaxed",
        "text-neutral-800 dark:text-neutral-200",
        className
      )}
    >
      {body}
    </pre>
  );
}
