import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { getDatabaseStatus } from "@/lib/mongodb";
import type { ApiResponse, HealthStatus } from "@/types";

export const dynamic = "force-dynamic";

async function probeAiService(baseUrl: string): Promise<{
  reachable: boolean;
  status: string;
}> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });

    if (!response.ok) {
      return { reachable: false, status: `http_${response.status}` };
    }

    const body = (await response.json()) as { status?: string };
    return {
      reachable: true,
      status: body.status ?? "ok",
    };
  } catch {
    return { reachable: false, status: "unreachable" };
  }
}

export async function GET(): Promise<NextResponse<ApiResponse<HealthStatus>>> {
  const env = getServerEnv();
  const aiProbe = await probeAiService(env.AI_SERVICE_URL);
  const databaseStatus = getDatabaseStatus();

  const payload: HealthStatus = {
    status: "ok",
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
        configured: Boolean(env.AUTH_SECRET),
      },
    },
  };

  return NextResponse.json({
    success: true,
    data: payload,
  });
}
