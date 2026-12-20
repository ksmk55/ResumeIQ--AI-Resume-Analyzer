"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  FileText,
  History,
  Sparkles,
  TrendingUp,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormattedDate } from "@/components/ui/formatted-date";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { DashboardAnalyticsData } from "@/types";

const LazyScoreTrendChart = dynamic(
  () =>
    import("@/components/dashboard/score-trend-chart").then(
      (mod) => mod.ScoreTrendChart
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[260px] w-full" />,
  }
);

export function DashboardOverview({
  analytics,
  userName,
  dbError = false,
}: {
  analytics: DashboardAnalyticsData;
  userName?: string;
  dbError?: boolean;
}) {
  const { data: session } = useSession();
  const displayName = session?.user?.name ?? userName ?? "there";

  return (
    <div className="space-y-6">
      {dbError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Unable to load workspace metrics from the database right now. Refresh in a moment.
          </span>
        </div>
      ) : null}

      {/* Welcome Banner + Upload Shortcut */}
      <Card className="border-[var(--primary)]/25 bg-gradient-to-r from-[var(--primary)]/8 via-[var(--card)] to-[var(--card)]">
        <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Badge variant="default">Workspace Analytics</Badge>
              <span className="text-xs text-[var(--muted-foreground)]">
                {analytics.totalResumes} uploaded resume
                {analytics.totalResumes === 1 ? "" : "s"}
              </span>
            </div>
            <h2 className="text-xl font-bold sm:text-2xl">
              Welcome back, {displayName}
            </h2>
            <p className="text-sm text-[var(--muted-foreground)]">
              Upload an updated PDF or DOCX resume, benchmark it against a new
              role, or review your saved ATS & AI recommendations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/resumes/upload"
              className={buttonVariants({ size: "md" })}
            >
              <Upload className="h-4 w-4" />
              Upload Resume
            </Link>
            <Link
              href="/jobs"
              className={buttonVariants({ variant: "outline", size: "md" })}
            >
              <Briefcase className="h-4 w-4" />
              Match a Job
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* KPI Metrics */}
      <section aria-label="Dashboard statistics" className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Analyses Run</CardDescription>
            <FileText className="h-4 w-4 text-[var(--primary)]" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{analytics.totalAnalyses}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Across {analytics.totalResumes} stored resume file
              {analytics.totalResumes === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Average Heuristic Score</CardDescription>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">
              {analytics.averageAtsScore !== null ? (
                <>
                  {analytics.averageAtsScore}
                  <span className="text-base font-normal text-[var(--muted-foreground)]">
                    /100
                  </span>
                </>
              ) : (
                <span className="text-lg font-semibold text-[var(--muted-foreground)]">
                  No scores yet
                </span>
              )}
            </p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {analytics.scoreDelta !== null
                ? `${analytics.scoreDelta >= 0 ? "+" : ""}${analytics.scoreDelta} pts since initial ATS audit`
                : "Run 2+ ATS audits to track progression"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Job Matches</CardDescription>
            <Briefcase className="h-4 w-4 text-[var(--primary)]" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{analytics.totalJobMatches}</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {analytics.highestMatchScore !== null
                ? `Highest match: ${analytics.highestMatchScore}/100`
                : "No job description matches saved yet"}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Chart + Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Analysis History Trend</CardTitle>
            <CardDescription>
              Heuristic ATS and job compatibility scores across saved evaluations
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LazyScoreTrendChart data={analytics.scoreHistory} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Jump directly to core workflows</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Link
              href="/resumes/upload"
              className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5 text-sm font-medium transition hover:border-[var(--primary)]/50 hover:bg-[var(--muted)]/50"
            >
              <span className="flex items-center gap-2.5">
                <Upload className="h-4 w-4 text-[var(--primary)]" />
                Upload New PDF / DOCX
              </span>
              <ArrowUpRight className="h-4 w-4 text-[var(--muted-foreground)]" />
            </Link>

            <Link
              href="/jobs"
              className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5 text-sm font-medium transition hover:border-[var(--primary)]/50 hover:bg-[var(--muted)]/50"
            >
              <span className="flex items-center gap-2.5">
                <Briefcase className="h-4 w-4 text-[var(--primary)]" />
                Run Job Description Match
              </span>
              <ArrowUpRight className="h-4 w-4 text-[var(--muted-foreground)]" />
            </Link>

            <Link
              href="/analysis"
              className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5 text-sm font-medium transition hover:border-[var(--primary)]/50 hover:bg-[var(--muted)]/50"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                Review AI Recommendations
              </span>
              <ArrowUpRight className="h-4 w-4 text-[var(--muted-foreground)]" />
            </Link>

            <Link
              href="/history"
              className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5 text-sm font-medium transition hover:border-[var(--primary)]/50 hover:bg-[var(--muted)]/50"
            >
              <span className="flex items-center gap-2.5">
                <History className="h-4 w-4 text-[var(--primary)]" />
                Compare Past Analyses
              </span>
              <ArrowUpRight className="h-4 w-4 text-[var(--muted-foreground)]" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Recent Analyses */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Recent Analyses</CardTitle>
            <CardDescription>
              Latest heuristic evaluations and job compatibility checks
            </CardDescription>
          </div>
          <Link
            href="/history"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            View All
          </Link>
        </CardHeader>
        <CardContent>
          {analytics.recentAnalyses.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No analyses recorded yet"
              description="Upload a resume and run an ATS score or job match to populate your dashboard metrics."
              action={
                <Link href="/resumes/upload" className={buttonVariants({ size: "sm" })}>
                  Upload First Resume
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {analytics.recentAnalyses.map((analysis) => (
                <div
                  key={analysis.id}
                  className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/analysis/${analysis.id}`}
                        className="truncate text-sm font-semibold hover:text-[var(--primary)] hover:underline"
                      >
                        {analysis.title}
                      </Link>
                      <Badge
                        variant={
                          analysis.analysisType === "job_match"
                            ? "default"
                            : "secondary"
                        }
                      >
                        {analysis.analysisType === "job_match"
                          ? "Job Match"
                          : "ATS Audit"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                      {analysis.resumeFileName} ·{" "}
                      <FormattedDate value={analysis.createdAt} />
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Badge
                      variant={
                        analysis.overallScore >= 80
                          ? "success"
                          : analysis.overallScore >= 70
                            ? "warning"
                            : "destructive"
                      }
                    >
                      Score: {analysis.overallScore}/100
                    </Badge>
                    <Link
                      href={`/analysis/${analysis.id}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      Details
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
