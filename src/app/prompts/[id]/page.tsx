import { notFound } from "next/navigation";
import { PromptWorkbench } from "@/components/PromptWorkbench";
import { serializePromptDetail } from "@/lib/dto";
import { NotFoundError } from "@/lib/errors";
import { getPromptDetail, listTags } from "@/lib/prompts";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  try {
    const detail = await getPromptDetail(id);
    return { title: `${detail.current.title} · PromptVault` };
  } catch {
    return { title: "Prompt not found · PromptVault" };
  }
}

export default async function PromptDetailPage({ params }: Props) {
  const { id } = await params;

  try {
    const [detail, tags] = await Promise.all([getPromptDetail(id), listTags()]);

    return (
      <PromptWorkbench
        prompt={serializePromptDetail(detail)}
        tagSuggestions={tags.map((tag) => tag.name)}
      />
    );
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
