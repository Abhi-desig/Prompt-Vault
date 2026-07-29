import Link from "next/link";
import { PromptEditor } from "@/components/PromptEditor";
import { cn, surface } from "@/components/ui";
import { listTags } from "@/lib/prompts";

export const dynamic = "force-dynamic";
export const metadata = { title: "New prompt · PromptVault" };

export default async function NewPromptPage() {
  const tags = await listTags();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <div className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
        <Link href="/" className="hover:text-indigo-600 dark:hover:text-indigo-400">
          Vault
        </Link>
        <span aria-hidden>/</span>
        <span className="text-neutral-700 dark:text-neutral-300">New prompt</span>
      </div>

      <header>
        <h1 className="text-xl font-semibold tracking-tight">New prompt</h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          This becomes version 1. Every later edit is saved as a new version, so
          you can always compare drafts or go back to one.
        </p>
      </header>

      <section className={cn(surface, "p-5")}>
        <PromptEditor tagSuggestions={tags.map((tag) => tag.name)} />
      </section>
    </div>
  );
}
