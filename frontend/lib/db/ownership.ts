import { Types } from "mongoose";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request", details?: Record<string, string[]>) {
    super(message, 400, "BAD_REQUEST", details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to access this resource") {
    super(message, 403, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists") {
    super(message, 409, "CONFLICT");
  }
}

export class ConfigurationError extends AppError {
  constructor(message = "Service dependency is not configured") {
    super(message, 503, "SERVICE_UNAVAILABLE");
  }
}

/**
 * Strict ObjectId check ensuring both valid length/hex and canonical roundtrip.
 */
export function isValidObjectId(value: string): boolean {
  if (!Types.ObjectId.isValid(value)) {
    return false;
  }
  return new Types.ObjectId(value).toString() === value;
}

/**
 * Parse a string into a Mongoose ObjectId or throw a 400 BadRequestError.
 */
export function assertValidObjectId(
  value: string,
  resourceLabel = "resource"
): Types.ObjectId {
  if (!isValidObjectId(value)) {
    throw new BadRequestError(`Invalid ${resourceLabel} identifier.`);
  }
  return new Types.ObjectId(value);
}

/**
 * Enforce strict resource ownership so users can never access another user's records.
 */
export function assertResourceOwnership(
  ownerId: Types.ObjectId | string,
  requesterId: string,
  resourceLabel = "resource"
): void {
  if (!requesterId) {
    throw new UnauthorizedError();
  }
  const normalizedOwner =
    typeof ownerId === "string" ? ownerId : ownerId.toString();
  if (normalizedOwner !== requesterId) {
    throw new ForbiddenError(
      `You do not have access to this ${resourceLabel}.`
    );
  }
}
