import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ValidationError, isDomainError } from "./errors";
import { fieldErrors } from "./validation";

/**
 * The one place domain errors become HTTP responses. Route handlers wrap their
 * body in try/catch and hand anything thrown to `apiError`, so status-code
 * mapping is consistent and the service layer never imports anything from Next.
 */

export interface ApiErrorBody {
  error: string;
  fields?: Record<string, string[]>;
}

export function apiError(error: unknown): NextResponse<ApiErrorBody> {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed", fields: fieldErrors(error) },
      { status: 400 }
    );
  }

  if (isDomainError(error)) {
    const body: ApiErrorBody = { error: error.message };
    if (error instanceof ValidationError && Object.keys(error.fields).length > 0) {
      body.fields = error.fields;
    }
    return NextResponse.json(body, { status: error.status });
  }

  // Anything reaching here is a bug, not a client mistake. Log the detail and
  // return something generic rather than leaking internals.
  console.error("Unhandled API error:", error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/** Parse a JSON body, turning malformed input into a 400 rather than a 500. */
export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }
}
