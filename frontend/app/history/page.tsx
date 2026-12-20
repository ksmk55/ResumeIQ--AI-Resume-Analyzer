import Link from "next/link";
import { AlertTriangle, BarChart3 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { HistoryWorkspace } from "@/components/history/history-workspace";
import { buttonVariants } from "@/components/ui/button";
import { requirePageAuth } from "@/lib/auth/session";
import type { PaginationMeta } from "@/lib/db/pagination";
import { listUserAnalysisSummaries } from "@/services/database";
import type { AnalysisSummary } from "@/types";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const authUser = await requirePageAuth("/history");

  let analyses: AnalysisSummary[] = [];
  let pagination: PaginationMeta | undefined;
  let dbError = false;

  try {
    const result = await listUserAnalysisSummaries(
      authUser.id,
      { page: 1, limit: 20, skip: 0 },
      { sort: "date-desc" },
      { includeParsedData: false, compact: true }
    );
    analyses = result.items;
    pagination = result.pagination;
  } catch {
    dbError = true;
    analyses = [];
    pagination = undefined;
  }

  return (
    <AppShell
      title="Analysis History"
      description="Search, filter, sort, delete, and compare previous resume evaluations"
      user={{
        name: authUser.name,
        email: authUser.email,
        provider: authUser.provider,
      }}
      actions={
        <Link href="/analysis" className={buttonVariants({ size: "sm" })}>
          <BarChart3 className="h-3.5 w-3.5" />
          New ATS Audit
        </Link>
      }
    >
      {dbError ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Unable to load your saved analysis history because the database is temporarily unavailable.
          </span>
        </div>
      ) : null}
      <HistoryWorkspace
        initialAnalyses={analyses}
        initialPagination={pagination}
        dbError={dbError}
      />
    </AppShell>
  );
}
