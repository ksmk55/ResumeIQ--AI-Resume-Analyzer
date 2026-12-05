import { z } from "zod";

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 50;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
});

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

function parseBoundedInt(
  raw: string | null | undefined,
  fallback: number,
  min: number,
  max?: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) {
    return fallback;
  }
  const lowerBounded = Math.max(min, parsed);
  return max !== undefined ? Math.min(max, lowerBounded) : lowerBounded;
}

/**
 * Parse and clamp page/limit query parameters for safe MongoDB pagination.
 */
export function parsePaginationParams(
  input: URLSearchParams | { page?: string | null; limit?: string | null }
): PaginationParams {
  const rawPage =
    input instanceof URLSearchParams ? input.get("page") : input.page;
  const rawLimit =
    input instanceof URLSearchParams ? input.get("limit") : input.limit;

  const page = parseBoundedInt(rawPage, DEFAULT_PAGE, 1);
  const limit = parseBoundedInt(rawLimit, DEFAULT_LIMIT, 1, MAX_LIMIT);
  const skip = (page - 1) * limit;

  return { page, limit, skip };
}

/**
 * Compute consistent pagination metadata from a total document count.
 */
export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number
): PaginationMeta {
  const safeTotal = Math.max(0, total);
  const totalPages = Math.max(1, Math.ceil(safeTotal / limit));

  return {
    page,
    limit,
    total: safeTotal,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}
