"use client";

import { useEffect, useState } from "react";
import { Activity, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import type { ApiResponse, HealthStatus } from "@/types";

async function fetchHealthStatus(signal?: AbortSignal): Promise<HealthStatus> {
  const response = await fetch("/api/health", {
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health endpoint returned HTTP ${response.status}`);
  }

  const json = (await response.json()) as ApiResponse<HealthStatus>;
  if (!json.success || !json.data) {
    throw new Error(json.error?.message ?? "Unexpected health payload");
  }

  return json.data;
}

export function SystemStatusCard() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    fetchHealthStatus(controller.signal)
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to reach health API");
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealthStatus();
      setHealth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach health API");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Live service status"
      className="rounded-2xl border border-(--border) bg-(--card) p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-(--border) pb-4">
        <div className="flex items-center gap-2.5">
          <Activity className="h-5 w-5 text-(--primary)" />
          <div>
            <h2 className="text-base font-semibold">System Health Check</h2>
            <p className="text-xs text-(--muted-foreground)">
              Live status from <code className="font-mono">/api/health</code>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-(--border) bg-(--muted) px-3 py-1.5 text-xs font-medium transition hover:opacity-85 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : loading && !health ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-xl bg-(--muted)"
            />
          ))}
        </div>
      ) : health ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-(--border) bg-(--muted)/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-(--muted-foreground)">
                Next.js API
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-sm font-semibold uppercase tracking-wide">
              {health.status}
            </p>
            <p className="mt-0.5 text-xs text-(--muted-foreground)">
              v{health.version}
            </p>
          </div>

          <div className="rounded-xl border border-(--border) bg-(--muted)/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-(--muted-foreground)">
                FastAPI AI Service
              </span>
              {health.dependencies.aiService.reachable ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-500" />
              )}
            </div>
            <p className="mt-2 text-sm font-semibold">
              {health.dependencies.aiService.reachable ? "Connected" : "Standby"}
            </p>
            <p className="mt-0.5 text-xs text-(--muted-foreground)">
              status: {health.dependencies.aiService.status}
            </p>
          </div>

          <div className="rounded-xl border border-(--border) bg-(--muted)/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-(--muted-foreground)">
                Data & Auth Config
              </span>
              <span className="rounded-full bg-(--muted) px-2 py-0.5 text-[10px] font-medium text-(--muted-foreground)">
                Phases 3–4
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold">
              DB: {health.dependencies.database.configured ? "Set" : "Pending"} · Auth:{" "}
              {health.dependencies.auth.configured ? "Set" : "Pending"}
            </p>
            <p className="mt-0.5 text-xs text-(--muted-foreground)">
              Checked {new Date(health.timestamp).toLocaleTimeString()}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
