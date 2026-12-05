import { NextRequest } from "next/server";
import { AppError } from "@/lib/db/ownership";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

declare global {
  var __resumeiqRateLimitStore: Map<string, RateLimitEntry> | undefined;
}

const store: Map<string, RateLimitEntry> =
  globalThis.__resumeiqRateLimitStore ?? new Map<string, RateLimitEntry>();

if (!globalThis.__resumeiqRateLimitStore) {
  globalThis.__resumeiqRateLimitStore = store;
}

export class RateLimitError extends AppError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(
      "Too many requests. Please wait before trying again.",
      429,
      "RATE_LIMIT_EXCEEDED"
    );
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function getClientIp(request: NextRequest | Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "127.0.0.1";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: maxRequests - 1, resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  store.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}

export function enforceRateLimit(
  request: NextRequest | Request,
  bucket: string,
  maxRequests: number,
  windowMs: number
): void {
  const ip = getClientIp(request);
  const result = checkRateLimit(`${bucket}:${ip}`, maxRequests, windowMs);
  if (!result.allowed) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((result.resetAt - Date.now()) / 1000)
    );
    throw new RateLimitError(retryAfterSeconds);
  }
}

export function clearRateLimitStore(): void {
  store.clear();
}
