import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { hardDeletePrompt } from "@/lib/prompts";

type Context = { params: Promise<{ id: string }> };

/**
 * DELETE /api/prompts/:id/permanent — destroy a prompt and every version of it.
 *
 * Deliberately a separate endpoint from the soft delete: this is the only
 * operation in the app that loses history, so it should be impossible to reach
 * by accident.
 */
export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    await hardDeletePrompt(id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return apiError(error);
  }
}
