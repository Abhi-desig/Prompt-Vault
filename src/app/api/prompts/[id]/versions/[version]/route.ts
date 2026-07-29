import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { getVersion } from "@/lib/prompts";
import { versionNumberSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string; version: string }> };

/** GET /api/prompts/:id/versions/:version — one immutable snapshot, in full. */
export async function GET(_request: Request, { params }: Context) {
  try {
    const { id, version } = await params;
    const versionNumber = versionNumberSchema.parse(version);
    return NextResponse.json(await getVersion(id, versionNumber));
  } catch (error) {
    return apiError(error);
  }
}
