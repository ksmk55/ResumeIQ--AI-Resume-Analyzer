import Link from "next/link";
import { FileSearch } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { AnalysisReportView } from "@/components/analysis/analysis-report-view";
import { AtsAnalysisLauncher } from "@/components/analysis/ats-analysis-launcher";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePageAuth } from "@/lib/auth/session";
import {
  getLatestUserAnalysisSummary,
  listUserResumes,
} from "@/services/database";
import type { AnalysisSummary, ResumeRecord } from "@/types";

export const dynamic = "force-dynamic";

export default async function AnalysisOverviewPage() {
  const authUser = await requirePageAuth("/analysis");

  let latestAnalysis: AnalysisSummary | null = null;
  let resumes: ResumeRecord[] = [];

  try {
    const [latest, resumeResult] = await Promise.all([
      getLatestUserAnalysisSummary(authUser.id),
      listUserResumes(authUser.id, { page: 1, limit: 20, skip: 0 }),
    ]);
    latestAnalysis = latest;
    resumes = resumeResult.items.map((doc) => ({
      id: doc._id,
      title: doc.title,
      fileName: doc.fileName,
      fileType: doc.fileType,
      fileSizeBytes: doc.fileSizeBytes,
      parsedData: doc.parsedData,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    }));
  } catch {
    latestAnalysis = null;
    resumes = [];
  }

  return (
    <AppShell
      title="Resume Analysis"
      description="Extracted profile structure, transparent 8-category ATS score breakdown, and improvement suggestions"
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
        <AtsAnalysisLauncher
          resumes={resumes}
          defaultResumeId={latestAnalysis?.resumeId}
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
