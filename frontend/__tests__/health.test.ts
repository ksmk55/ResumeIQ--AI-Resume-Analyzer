import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reports reachable AI service when upstream /health returns 200", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const response = await GET();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.status).toBe("ok");
    expect(json.data.service).toBe("resumeiq-frontend");
    expect(json.data.dependencies.aiService.reachable).toBe(true);
    expect(json.data.dependencies.aiService.status).toBe("ok");
  });

  it("handles unreachable AI service gracefully without failing health check", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const response = await GET();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.status).toBe("degraded");
    expect(json.data.dependencies.aiService.reachable).toBe(false);
    expect(json.data.dependencies.aiService.status).toBe("unreachable");
  });
});
