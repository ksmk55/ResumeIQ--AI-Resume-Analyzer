"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  Columns2,
  Eye,
  History,
  Search,
  Trash2,
} from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { formatDateTime } from "@/lib/utils";
import type { AnalysisSummary, ApiResponse } from "@/types";

type DateFilter = "all" | "7d" | "30d" | "90d";
type TypeFilter = "all" | "ats" | "job_match";
type SortOption = "date-desc" | "date-asc" | "score-desc" | "score-asc";

export function HistoryWorkspace({
  initialAnalyses = [],
}: {
  initialAnalyses?: AnalysisSummary[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [nowMs] = useState(() => Date.now());
  const [analyses, setAnalyses] = useState<AnalysisSummary[]>(initialAnalyses);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [sortOption, setSortOption] = useState<SortOption>("date-desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<AnalysisSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  const filteredAnalyses = useMemo(() => {
    const cutoffDays =
      dateFilter === "7d"
        ? 7
        : dateFilter === "30d"
          ? 30
          : dateFilter === "90d"
            ? 90
            : null;
    const lowered = query.trim().toLowerCase();

    return analyses
      .filter((item) => {
        if (typeFilter !== "all" && item.analysisType !== typeFilter) {
          return false;
        }

        if (lowered) {
          const haystack = [
            item.title,
            item.resumeFileName,
            item.companyName ?? "",
            item.jobTitle ?? "",
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(lowered)) return false;
        }

        if (cutoffDays !== null) {
          const itemTime = new Date(item.createdAt).getTime();
          const diffDays = (nowMs - itemTime) / (1000 * 60 * 60 * 24);
          if (diffDays > cutoffDays) return false;
        }

        return true;
      })
      .toSorted((a, b) => {
        if (sortOption === "score-desc") return b.overallScore - a.overallScore;
        if (sortOption === "score-asc") return a.overallScore - b.overallScore;
        const aTime = new Date(a.createdAt).getTime();
        const bTime = new Date(b.createdAt).getTime();
        return sortOption === "date-asc" ? aTime - bTime : bTime - aTime;
      });
  }, [analyses, dateFilter, nowMs, query, sortOption, typeFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 2) {
        return [prev[1], id];
      }
      return [...prev, id];
    });
  };

  const comparedAnalyses = selectedIds
    .map((id) => analyses.find((a) => a.id === id))
    .filter((item): item is AnalysisSummary => Boolean(item));

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);

    try {
      const response = await fetch(`/api/analyses/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await response.json()) as ApiResponse<{ deleted: boolean }>;

      if (!response.ok || !json.success) {
        throw new Error(json.error?.message ?? "Failed to delete analysis.");
      }

      setAnalyses((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      toast({
        variant: "info",
        title: "Analysis removed",
        description: `Permanently deleted "${deleteTarget.title}".`,
      });
      setDeleteTarget(null);
      router.refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Delete failed",
        description:
          err instanceof Error ? err.message : "Could not delete analysis.",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--muted-foreground)]" />
            <Input
              aria-label="Search analyses"
              placeholder="Search by role, company, or resume file..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by analysis type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <option value="all">All types</option>
              <option value="ats">ATS Audits</option>
              <option value="job_match">Job Matches</option>
            </select>

            <select
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilter)}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <option value="all">All dates</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
            </select>

            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="h-4 w-4 text-[var(--muted-foreground)]" />
              <select
                aria-label="Sort analyses"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className="h-10 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <option value="date-desc">Newest first</option>
                <option value="date-asc">Oldest first</option>
                <option value="score-desc">Highest score</option>
                <option value="score-asc">Lowest score</option>
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={comparedAnalyses.length !== 2}
              onClick={() => setCompareOpen(true)}
            >
              <Columns2 className="h-4 w-4" />
              Compare ({comparedAnalyses.length}/2)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Table / Empty State */}
      {filteredAnalyses.length === 0 ? (
        <EmptyState
          icon={History}
          title={
            analyses.length === 0
              ? "No saved analyses yet"
              : "No matching analyses"
          }
          description={
            analyses.length === 0
              ? "Run an ATS heuristic audit or job description match to track and compare reports over time."
              : "Try clearing your search query, type, or date filter."
          }
          action={
            analyses.length === 0 ? (
              <Link href="/analysis" className={buttonVariants()}>
                Run First Analysis
              </Link>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setTypeFilter("all");
                  setDateFilter("all");
                }}
              >
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Saved Analyses ({filteredAnalyses.length})</CardTitle>
            <CardDescription>
              Select any two rows to compare score breakdowns and skill coverage side
              by side.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase text-[var(--muted-foreground)]">
                  <th className="py-3 pr-3">Compare</th>
                  <th className="py-3 pr-4">Analysis</th>
                  <th className="py-3 pr-4">Type</th>
                  <th className="py-3 pr-4">Score</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredAnalyses.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[var(--muted)]/35"
                    >
                      <td className="py-3.5 pr-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(item.id)}
                          aria-label={`Select ${item.title} for comparison`}
                          className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
                        />
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold">{item.title}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {item.resumeFileName}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <Badge
                          variant={
                            item.analysisType === "job_match"
                              ? "default"
                              : "secondary"
                          }
                        >
                          {item.analysisType === "job_match"
                            ? "Job Match"
                            : "ATS Audit"}
                        </Badge>
                      </td>
                      <td className="py-3.5 pr-4">
                        <Badge
                          variant={
                            item.overallScore >= 80
                              ? "success"
                              : item.overallScore >= 70
                                ? "warning"
                                : "destructive"
                          }
                        >
                          {item.overallScore}/100
                        </Badge>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[var(--muted-foreground)]">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/analysis/${item.id}`}
                            className={buttonVariants({
                              variant: "outline",
                              size: "sm",
                            })}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Link>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${item.title}`}
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete analysis record?"
        description={
          deleteTarget
            ? `This will permanently remove "${deleteTarget.title}" from your analysis history.`
            : ""
        }
        confirmLabel={deleting ? "Deleting..." : "Delete Analysis"}
        destructive
        disabled={deleting}
      />

      {/* Side-by-Side Comparison Dialog */}
      <Dialog
        open={compareOpen && comparedAnalyses.length === 2}
        onClose={() => setCompareOpen(false)}
        title="Compare Analyses Side by Side"
        description="Review score differences, normalized category shifts, and matched skill counts."
        maxWidthClass="max-w-3xl"
      >
        {comparedAnalyses.length === 2 ? (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {comparedAnalyses.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-4"
                >
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                    {item.resumeFileName} · Matched {item.matchedSkills.length} skills · Missing{" "}
                    {item.missingSkills.length}
                  </p>
                  <p className="mt-3 text-3xl font-extrabold text-[var(--primary)]">
                    {item.overallScore}/100
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Category Comparison
              </h4>
              {comparedAnalyses[0].scoreBreakdown.map((leftCat) => {
                const rightCat = comparedAnalyses[1].scoreBreakdown.find(
                  (c) => c.category === leftCat.category
                );
                if (!rightCat) return null;
                const leftPct = Math.round((leftCat.score / leftCat.maxScore) * 100);
                const rightPct = Math.round((rightCat.score / rightCat.maxScore) * 100);
                return (
                  <div
                    key={leftCat.category}
                    className="rounded-xl border border-[var(--border)] p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{leftCat.label}</span>
                      <span>
                        {leftCat.score}/{leftCat.maxScore} ({leftPct}%) vs{" "}
                        {rightCat.score}/{rightCat.maxScore} ({rightPct}%)
                      </span>
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <Progress value={leftPct} max={100} />
                      <Progress
                        value={rightPct}
                        max={100}
                        indicatorClassName="bg-emerald-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
