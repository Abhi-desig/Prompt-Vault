import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { getPromptDetail } from "@/lib/prompts";

type Context = { params: Promise<{ id: string }> };

/**
 * GET /api/prompts/:id/versions — the full timeline, newest first.
 *
 * Bodies are omitted; fetch a single version to get its text. A prompt edited
 * fifty times would otherwise return fifty copies of a long prompt.
 */
export async function GET(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const detail = await getPromptDetail(id);
    return NextResponse.json({
      promptId: detail.id,
      currentVersionNumber: detail.current.versionNumber,
      versionCount: detail.versionCount,
      versions: detail.versions,
    });
  } catch (error) {
    return apiError(error);
  }
}
