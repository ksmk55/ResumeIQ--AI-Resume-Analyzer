import { NextRequest } from "next/server";
import { AppError, ForbiddenError } from "@/lib/db/ownership";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

declare global {
  var __resumeiqRateLimitStore: Map<string, RateLimitEntry> | undefined;
}

const MAX_STORE_ENTRIES = 5000;
const PRUNE_THRESHOLD = 500;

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

function pruneExpiredEntries(now: number): void {
  if (store.size < PRUNE_THRESHOLD) {
    return;
  }
  for (const [entryKey, entry] of store.entries()) {
    if (entry.resetAt <= now) {
      store.delete(entryKey);
    }
  }
  while (store.size >= MAX_STORE_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

export function getClientIp(request: NextRequest | Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.trim();
  if (vercelIp) {
    return vercelIp.split(",")[0]?.trim().slice(0, 64) || "127.0.0.1";
  }

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp.slice(0, 64);
  }

  // Use the rightmost entry in X-Forwarded-For appended by the trusted reverse proxy
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const rightmost = hops[hops.length - 1];
    if (rightmost) {
      return rightmost.slice(0, 64);
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : "127.0.0.1";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  pruneExpiredEntries(now);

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
  windowMs: number,
  identifier?: string
): void {
  const keySubject = identifier?.trim() || getClientIp(request);
  const result = checkRateLimit(`${bucket}:${keySubject}`, maxRequests, windowMs);
  if (!result.allowed) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((result.resetAt - Date.now()) / 1000)
    );
    throw new RateLimitError(retryAfterSeconds);
  }
}

/**
 * Guard state-changing custom auth POST endpoints against cross-site Login/Logout CSRF.
 */
export function assertSameOriginRequest(request: NextRequest | Request): void {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    throw new ForbiddenError("Cross-site request rejected.");
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return;
  }

  let originHost = "";
  try {
    originHost = new URL(originHeader).host.toLowerCase();
  } catch {
    throw new ForbiddenError("Invalid request Origin header.");
  }

  const allowedHosts = new Set<string>();
  const requestHost =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (requestHost) {
    allowedHosts.add(requestHost.split(",")[0].trim().toLowerCase());
  }

  const configuredUrls = [
    process.env.AUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    request.url,
  ];
  for (const candidate of configuredUrls) {
    if (!candidate) continue;
    try {
      allowedHosts.add(new URL(candidate).host.toLowerCase());
    } catch {
      // ignore invalid URL values
    }
  }

  if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
    throw new ForbiddenError("Cross-origin request rejected.");
  }
}

export function clearRateLimitStore(): void {
  store.clear();
}
