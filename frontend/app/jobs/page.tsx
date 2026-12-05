import Link from "next/link";
import { Upload } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { JobMatchWorkspace } from "@/components/jobs/job-match-workspace";
import { buttonVariants } from "@/components/ui/button";
import { requirePageAuth } from "@/lib/auth/session";
import {
  listUserAnalysisSummaries,
  listUserResumes,
} from "@/services/database";
import type { AnalysisSummary, ResumeRecord } from "@/types";

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const authUser = await requirePageAuth("/jobs");

  let resumes: ResumeRecord[] = [];
  let latestJobMatch: AnalysisSummary | null = null;

  try {
    const [resumeResult, matchResult] = await Promise.all([
      listUserResumes(authUser.id, { page: 1, limit: 20, skip: 0 }),
      listUserAnalysisSummaries(
        authUser.id,
        { page: 1, limit: 1, skip: 0 },
        { analysisType: "job_match", sort: "date-desc" }
      ),
    ]);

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
    latestJobMatch = matchResult.items[0] ?? null;
  } catch {
    resumes = [];
    latestJobMatch = null;
  }

  return (
    <AppShell
      title="Job Description Matching"
      description="Compare your resume against target roles using TF-IDF cosine similarity, required vs. preferred skills, and gap analysis"
      actions={
        <Link
          href="/resumes/upload"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Upload className="h-3.5 w-3.5" />
          Upload Resume
        </Link>
      }
    >
      <JobMatchWorkspace
        initialResumes={resumes}
        initialAnalysis={latestJobMatch}
      />
    </AppShell>
  );
}
