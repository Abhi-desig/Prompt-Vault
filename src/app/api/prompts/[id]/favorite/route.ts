import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { toggleFavorite } from "@/lib/prompts";

type Context = { params: Promise<{ id: string }> };

const bodySchema = z.object({ isFavorite: z.boolean().optional() });

/**
 * POST /api/prompts/:id/favorite — star or unstar.
 *
 * Sending `{ isFavorite: true|false }` sets an explicit state; an empty body
 * toggles. The explicit form keeps repeated clicks idempotent.
 */
export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const raw = await request.json().catch(() => ({}));
    const { isFavorite } = bodySchema.parse(raw ?? {});
    return NextResponse.json(await toggleFavorite(id, isFavorite));
  } catch (error) {
    return apiError(error);
  }
}
