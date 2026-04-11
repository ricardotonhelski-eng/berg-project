export class AppError extends Error {
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function invariant(condition: unknown, statusCode: number, message: string, details?: unknown): asserts condition {
  if (!condition) {
    throw new AppError(statusCode, message, details);
  }
}

