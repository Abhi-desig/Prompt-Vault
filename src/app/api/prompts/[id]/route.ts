import { NextResponse } from "next/server";
import { apiError, readJsonBody } from "@/lib/api";
import { getPromptDetail, softDeletePrompt, updatePrompt } from "@/lib/prompts";
import { updatePromptSchema } from "@/lib/validation";

// Next 16 hands route params to the handler as a Promise.
type Context = { params: Promise<{ id: string }> };

/** GET /api/prompts/:id — current version plus the full version timeline. */
export async function GET(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    return NextResponse.json(await getPromptDetail(id));
  } catch (error) {
    return apiError(error);
  }
}

/**
 * PATCH /api/prompts/:id — edit by appending a new version.
 *
 * Omitted fields inherit from the current version. The response reports
 * `createdVersion: false` when the submitted content matched what was already
 * there, so the client can say "no changes to save" instead of implying a write.
 */
export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const input = updatePromptSchema.parse(await readJsonBody(request));
    return NextResponse.json(await updatePrompt(id, input));
  } catch (error) {
    return apiError(error);
  }
}

/** DELETE /api/prompts/:id — move to trash. Reversible; history is untouched. */
export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    await softDeletePrompt(id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return apiError(error);
  }
}
