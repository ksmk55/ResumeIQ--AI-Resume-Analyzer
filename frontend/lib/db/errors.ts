import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/db/ownership";
import type { ApiResponse } from "@/types";

interface MongoServerLikeError {
  code?: number;
  keyPattern?: Record<string, unknown>;
}

function formatZodIssues(error: ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    details[key] ??= [];
    details[key].push(issue.message);
  }
  return details;
}

function formatMongooseValidationErrors(
  error: mongoose.Error.ValidationError
): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const [field, fieldError] of Object.entries(error.errors)) {
    details[field] = [fieldError.message];
  }
  return details;
}

/**
 * Translate domain, validation, and Mongoose errors into safe, consistent JSON responses.
 * Internal stack traces and connection strings are never leaked to clients.
 */
export function handleApiError(
  error: unknown
): NextResponse<ApiResponse<never>> {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed.",
          details: formatZodIssues(error),
        },
      },
      { status: 400 }
    );
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DATABASE_VALIDATION_ERROR",
          message: "Data validation failed.",
          details: formatMongooseValidationErrors(error),
        },
      },
      { status: 400 }
    );
  }

  if (error instanceof mongoose.Error.CastError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INVALID_IDENTIFIER",
          message: `Invalid identifier format for "${error.path}".`,
        },
      },
      { status: 400 }
    );
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as MongoServerLikeError).code === 11000
  ) {
    const serverErr = error as MongoServerLikeError;
    const duplicateFields = serverErr.keyPattern
      ? Object.keys(serverErr.keyPattern).join(", ")
      : "resource";
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "DUPLICATE_RESOURCE",
          message: `A record with this ${duplicateFields} already exists.`,
        },
      },
      { status: 409 }
    );
  }

  console.error("[ResumeIQ API Error]", error);

  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected server error occurred.",
      },
    },
    { status: 500 }
  );
}
