import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { HistoryWorkspace } from "@/components/history/history-workspace";
import { buttonVariants } from "@/components/ui/button";
import { requirePageAuth } from "@/lib/auth/session";
import { listUserAnalysisSummaries } from "@/services/database";
import type { AnalysisSummary } from "@/types";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const authUser = await requirePageAuth("/history");

  let analyses: AnalysisSummary[] = [];
  try {
    const result = await listUserAnalysisSummaries(
      authUser.id,
      { page: 1, limit: 50, skip: 0 },
      { sort: "date-desc" }
    );
    analyses = result.items;
  } catch {
    analyses = [];
  }

  return (
    <AppShell
      title="Analysis History"
      description="Search, filter, sort, delete, and compare previous resume evaluations"
      actions={
        <Link href="/analysis" className={buttonVariants({ size: "sm" })}>
          <BarChart3 className="h-3.5 w-3.5" />
          New ATS Audit
        </Link>
      }
    >
      <HistoryWorkspace initialAnalyses={analyses} />
    </AppShell>
  );
}
