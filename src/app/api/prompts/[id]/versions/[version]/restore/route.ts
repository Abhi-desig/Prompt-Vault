import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { restoreVersion } from "@/lib/prompts";
import { versionNumberSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string; version: string }> };

/**
 * POST /api/prompts/:id/versions/:version/restore
 *
 * Restores by APPENDING a copy of the target version as a new one. Versions
 * between the target and the current head are left exactly as they are, and the
 * response's `versionNumber` is the newly created version, not the target.
 */
export async function POST(_request: Request, { params }: Context) {
  try {
    const { id, version } = await params;
    const versionNumber = versionNumberSchema.parse(version);
    return NextResponse.json(await restoreVersion(id, versionNumber));
  } catch (error) {
    return apiError(error);
  }
}
