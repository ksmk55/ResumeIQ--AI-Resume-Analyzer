import Link from "next/link";
import { AlertTriangle, FileSearch } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { AnalysisReportView } from "@/components/analysis/analysis-report-view";
import { AtsAnalysisLauncher } from "@/components/analysis/ats-analysis-launcher";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePageAuth } from "@/lib/auth/session";
import {
  getLatestUserAnalysisSummary,
  listUserResumeOptions,
} from "@/services/database";
import type { AnalysisSummary, ResumeOption } from "@/types";

export const dynamic = "force-dynamic";

export default async function AnalysisOverviewPage({
  searchParams,
}: {
  searchParams?: Promise<{ resumeId?: string }>;
}) {
  const authUser = await requirePageAuth("/analysis");
  const resolvedParams = searchParams ? await searchParams : {};

  let latestAnalysis: AnalysisSummary | null = null;
  let resumes: ResumeOption[] = [];
  let dbError = false;

  try {
    const [latest, resumeOptions] = await Promise.all([
      getLatestUserAnalysisSummary(authUser.id),
      listUserResumeOptions(authUser.id, 100),
    ]);
    latestAnalysis = latest;
    resumes = resumeOptions;
  } catch {
    dbError = true;
    latestAnalysis = null;
    resumes = [];
  }

  const defaultResumeId =
    resolvedParams.resumeId && resumes.some((r) => r.id === resolvedParams.resumeId)
      ? resolvedParams.resumeId
      : latestAnalysis?.resumeId;

  return (
    <AppShell
      title="Resume Analysis"
      description="Extracted profile structure, transparent 8-category ATS score breakdown, and improvement suggestions"
      user={{
        name: authUser.name,
        email: authUser.email,
        provider: authUser.provider,
      }}
      actions={
        <Link
          href="/history"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Analysis History
        </Link>
      }
    >
      <div className="space-y-6">
        {dbError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Could not load your saved resumes or latest analysis because the database is temporarily unavailable.
            </span>
          </div>
        ) : null}

        <AtsAnalysisLauncher
          resumes={resumes}
          defaultResumeId={defaultResumeId}
        />

        {latestAnalysis ? (
          <AnalysisReportView analysis={latestAnalysis} />
        ) : (
          <EmptyState
            icon={FileSearch}
            title="No ATS analysis generated yet"
            description={
              resumes.length > 0
                ? "Select one of your uploaded resumes above and click Run ATS Score to generate your first transparent compatibility breakdown."
                : "Upload a PDF or DOCX resume first, then run an ATS compatibility evaluation to inspect your score and feedback."
            }
            action={
              <Link
                href={resumes.length > 0 ? "/resumes" : "/resumes/upload"}
                className={buttonVariants()}
              >
                {resumes.length > 0 ? "View My Resumes" : "Upload Resume"}
              </Link>
            }
          />
        )}
      </div>
    </AppShell>
  );
}
