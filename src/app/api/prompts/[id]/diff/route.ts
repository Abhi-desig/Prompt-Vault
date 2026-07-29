import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { diffVersions, getPromptDetail } from "@/lib/prompts";
import { versionNumberSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

/**
 * GET /api/prompts/:id/diff?from=1&to=3
 *
 * Defaults to comparing the previous version against the current one, which is
 * the "what did my last edit change?" question people actually ask.
 */
export async function GET(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const search = new URL(request.url).searchParams;

    const detail = await getPromptDetail(id);
    const current = detail.current.versionNumber;

    const to = search.get("to")
      ? versionNumberSchema.parse(search.get("to"))
      : current;
    const from = search.get("from")
      ? versionNumberSchema.parse(search.get("from"))
      : Math.max(1, to - 1);

    return NextResponse.json(await diffVersions(id, from, to));
  } catch (error) {
    return apiError(error);
  }
}
