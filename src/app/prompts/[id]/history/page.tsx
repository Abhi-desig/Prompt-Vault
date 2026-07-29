import Link from "next/link";
import { notFound } from "next/navigation";
import { DiffView } from "@/components/DiffView";
import { VersionTimeline } from "@/components/VersionTimeline";
import { btnSecondary, cn } from "@/components/ui";
import { serializePromptDetail } from "@/lib/dto";
import { NotFoundError } from "@/lib/errors";
import { diffVersions, getPromptDetail } from "@/lib/prompts";
import { pluralize } from "@/lib/format";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  try {
    const detail = await getPromptDetail(id);
    return { title: `History — ${detail.current.title} · PromptVault` };
  } catch {
    return { title: "History · PromptVault" };
  }
}

export default async function HistoryPage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;

  let detail;
  try {
    detail = await getPromptDetail(id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const current = detail.current.versionNumber;
  const available = detail.versions.map((v) => v.versionNumber);

  // Default to "what did my last edit change?", and fall back to a valid version
  // whenever the URL asks for one that does not exist.
  const to = clampToAvailable(query.to, current, available);
  const from = clampToAvailable(
    query.from,
    available.find((n) => n < to) ?? to,
    available
  );

  const diff = detail.versionCount > 1 ? await diffVersions(id, from, to) : null;
  const serialized = serializePromptDetail(detail);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
        <Link href="/" className="hover:text-indigo-600 dark:hover:text-indigo-400">
          Vault
        </Link>
        <span aria-hidden>/</span>
        <Link
          href={`/prompts/${id}`}
          className="truncate hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          {detail.current.title}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-neutral-700 dark:text-neutral-300">History</span>
      </div>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {detail.current.title}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {pluralize(detail.versionCount, "version")} · currently on v{current}
          </p>
        </div>
        <Link href={`/prompts/${id}`} className={cn(btnSecondary)}>
          Back to prompt
        </Link>
      </header>

      <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <VersionTimeline prompt={serialized} from={from} to={to} />

        {diff ? (
          <DiffView diff={diff} />
        ) : (
          <p className="rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
            There is only one version so far. Edit the prompt and this page will
            show you exactly what changed.
          </p>
        )}
      </div>
    </div>
  );
}

function clampToAvailable(
  raw: string | undefined,
  fallback: number,
  available: number[]
): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || !available.includes(parsed)) return fallback;
  return parsed;
}
