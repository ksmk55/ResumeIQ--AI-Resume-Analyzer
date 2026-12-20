import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { connectToDatabase, getDatabaseStatus } from "@/lib/mongodb";
import type { ApiResponse, HealthStatus } from "@/types";

export const dynamic = "force-dynamic";

interface CachedAiProbe {
  reachable: boolean;
  status: string;
  expiresAt: number;
}

let aiProbeCache: CachedAiProbe | null = null;

async function probeAiService(baseUrl: string): Promise<{
  reachable: boolean;
  status: string;
}> {
  const now = Date.now();
  if (
    process.env.NODE_ENV !== "test" &&
    aiProbeCache &&
    aiProbeCache.expiresAt > now
  ) {
    return { reachable: aiProbeCache.reachable, status: aiProbeCache.status };
  }

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });

    if (!response.ok) {
      const result = { reachable: false, status: `http_${response.status}` };
      aiProbeCache = { ...result, expiresAt: now + 3000 };
      return result;
    }

    const body = (await response.json()) as { status?: string };
    const result = {
      reachable: true,
      status: body.status ?? "ok",
    };
    aiProbeCache = { ...result, expiresAt: now + 3000 };
    return result;
  } catch {
    const result = { reachable: false, status: "unreachable" };
    aiProbeCache = { ...result, expiresAt: now + 3000 };
    return result;
  }
}

export async function GET(): Promise<NextResponse<ApiResponse<HealthStatus>>> {
  const env = getServerEnv();
  const initialDb = getDatabaseStatus();

  const shouldAttemptDbConnect =
    initialDb.configured && !initialDb.connected && process.env.NODE_ENV !== "test";

  const [aiProbe] = await Promise.all([
    probeAiService(env.AI_SERVICE_URL),
    shouldAttemptDbConnect
      ? Promise.race([
          connectToDatabase().catch(() => undefined),
          new Promise<void>((resolve) => setTimeout(resolve, 2000)),
        ])
      : Promise.resolve(),
  ]);

  const databaseStatus = getDatabaseStatus();

  const isHealthy =
    aiProbe.reachable && (!databaseStatus.configured || databaseStatus.connected);

  const payload: HealthStatus = {
    status: isHealthy ? "ok" : "degraded",
    service: "resumeiq-frontend",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
    dependencies: {
      aiService: {
        configured: Boolean(env.AI_SERVICE_URL),
        reachable: aiProbe.reachable,
        status: aiProbe.status,
      },
      database: databaseStatus,
      auth: {
        configured: Boolean(env.AUTH_SECRET || process.env.NEXTAUTH_SECRET),
      },
    },
  };

  return NextResponse.json({
    success: true,
    data: payload,
  });
}
