import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { restorePrompt } from "@/lib/prompts";

type Context = { params: Promise<{ id: string }> };

/** POST /api/prompts/:id/restore — bring a prompt back out of the trash. */
export async function POST(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    return NextResponse.json(await restorePrompt(id));
  } catch (error) {
    return apiError(error);
  }
}
