import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PromptVault",
  description:
    "Save, organize, and version your AI prompts. Every edit is kept as a new version, so nothing is ever overwritten.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-neutral-50 font-sans text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
        <header className="sticky top-0 z-20 border-b border-neutral-200 bg-neutral-50/85 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/85">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
            <Link href="/" className="flex items-center gap-2">
              <span
                aria-hidden
                className="grid size-7 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white dark:bg-indigo-500"
              >
                P
              </span>
              <span className="text-base font-semibold tracking-tight">
                PromptVault
              </span>
            </Link>

            <nav className="ml-auto flex items-center gap-1 text-sm">
              <Link
                href="/"
                className="rounded-lg px-3 py-1.5 text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
              >
                Vault
              </Link>
              <Link
                href="/?deleted=1"
                className="rounded-lg px-3 py-1.5 text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
              >
                Trash
              </Link>
              <Link
                href="/prompts/new"
                className="ml-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                New prompt
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>

        <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-neutral-400 dark:text-neutral-600">
          Every edit is saved as a new version. Nothing is overwritten.
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
