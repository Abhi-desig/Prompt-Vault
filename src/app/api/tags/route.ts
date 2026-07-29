import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { listTags } from "@/lib/prompts";

/** GET /api/tags — tag vocabulary with usage counts, for the filter bar. */
export async function GET() {
  try {
    return NextResponse.json({ tags: await listTags() });
  } catch (error) {
    return apiError(error);
  }
}
