import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { KNOWN_MODELS } from "@/lib/models";
import { listModelsInUse } from "@/lib/prompts";

/**
 * GET /api/models — the suggestion list plus what is actually in use.
 *
 * `known` drives the picker; `inUse` drives the filter dropdown, and can include
 * models absent from `known` because the column accepts free-form values.
 */
export async function GET() {
  try {
    return NextResponse.json({
      known: KNOWN_MODELS,
      inUse: await listModelsInUse(),
    });
  } catch (error) {
    return apiError(error);
  }
}
