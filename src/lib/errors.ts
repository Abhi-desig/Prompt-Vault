/**
 * Domain errors thrown by the service layer. Route handlers map these to status
 * codes in one place (see `src/lib/api.ts`), so services never import anything
 * HTTP-shaped and stay directly unit-testable.
 */

export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ValidationError extends Error {
  readonly status = 400;
  readonly fields: Record<string, string[]>;
  constructor(message: string, fields: Record<string, string[]> = {}) {
    super(message);
    this.name = "ValidationError";
    this.fields = fields;
  }
}

export class ConflictError extends Error {
  readonly status = 409;
  constructor(message = "Conflicting concurrent write") {
    super(message);
    this.name = "ConflictError";
  }
}

export function isDomainError(
  error: unknown
): error is NotFoundError | ValidationError | ConflictError {
  return (
    error instanceof NotFoundError ||
    error instanceof ValidationError ||
    error instanceof ConflictError
  );
}
