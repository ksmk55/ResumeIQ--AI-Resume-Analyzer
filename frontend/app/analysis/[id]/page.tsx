import Link from "next/link";
import { AlertTriangle, FileSearch } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { AnalysisReportView } from "@/components/analysis/analysis-report-view";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePageAuth } from "@/lib/auth/session";
import { isValidObjectId } from "@/lib/db/ownership";
import { PREVIEW_ANALYSES } from "@/lib/mock-data";
import { getOwnedAnalysisSummary } from "@/services/database";
import type { AnalysisSummary } from "@/types";

export const dynamic = "force-dynamic";

export default async function AnalysisDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const authUser = await requirePageAuth(`/analysis/${id}`);

  let analysis: AnalysisSummary | undefined;
  let isSamplePreview = false;
  let dbError = false;

  if (isValidObjectId(id)) {
    try {
      analysis = await getOwnedAnalysisSummary(id, authUser.id);
    } catch {
      dbError = true;
      analysis = undefined;
    }
  } else {
    const preview = PREVIEW_ANALYSES.find((item) => item.id === id);
    if (preview) {
      analysis = preview;
      isSamplePreview = true;
    }
  }

  return (
    <AppShell
      title={analysis ? analysis.title : "Analysis Not Found"}
      description="Detailed heuristic compatibility report and extracted resume profile"
      user={{
        name: authUser.name,
        email: authUser.email,
        provider: authUser.provider,
      }}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/analysis"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Run New Audit
          </Link>
          <Link
            href="/history"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Back to History
          </Link>
        </div>
      }
    >
      {dbError ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Unable to load this analysis report because the database is temporarily unavailable.
          </span>
        </div>
      ) : null}
      {analysis ? (
        <div className="space-y-4">
          {isSamplePreview ? (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/50 px-4 py-2.5 text-xs text-[var(--muted-foreground)]">
              <Badge variant="secondary">Sample Preview</Badge>
              <span>
                Viewing a demonstration sample report. Upload a resume to generate real saved analyses.
              </span>
            </div>
          ) : null}
          <AnalysisReportView analysis={analysis} />
        </div>
      ) : (
        <EmptyState
          icon={FileSearch}
          title="Analysis report not found"
          description={`No accessible analysis record matched ID "${id}". Run a new audit or choose an existing report from History.`}
          action={
            <Link href="/analysis" className={buttonVariants()}>
              Go to Resume Analysis
            </Link>
          }
        />
      )}
    </AppShell>
  );
}
