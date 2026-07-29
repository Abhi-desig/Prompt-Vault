import { NextResponse } from "next/server";
import { apiError, readJsonBody } from "@/lib/api";
import { createPrompt, listPrompts } from "@/lib/prompts";
import { createPromptSchema, parseListParams } from "@/lib/validation";

/** GET /api/prompts — search, filter, sort, and paginate the vault. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const result = await listPrompts(parseListParams(url.searchParams));
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}

/** POST /api/prompts — create a prompt, which starts its history at version 1. */
export async function POST(request: Request) {
  try {
    const input = createPromptSchema.parse(await readJsonBody(request));
    const detail = await createPrompt(input);
    return NextResponse.json(detail, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
