import Link from "next/link";
import { AlertTriangle, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { JobMatchWorkspace } from "@/components/jobs/job-match-workspace";
import { buttonVariants } from "@/components/ui/button";
import { requirePageAuth } from "@/lib/auth/session";
import {
  getLatestUserAnalysisSummary,
  listUserJobs,
  listUserResumeOptions,
} from "@/services/database";
import type { AnalysisSummary, ResumeOption, SavedJobRecord } from "@/types";

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams?: Promise<{ resumeId?: string }>;
}) {
  const authUser = await requirePageAuth("/jobs");
  const resolvedParams = searchParams ? await searchParams : {};

  let resumes: ResumeOption[] = [];
  let jobs: SavedJobRecord[] = [];
  let latestJobMatch: AnalysisSummary | null = null;
  let dbError = false;

  try {
    const [resumeOptions, jobResult, latestMatch] = await Promise.all([
      listUserResumeOptions(authUser.id, 100),
      listUserJobs(authUser.id, { page: 1, limit: 20, skip: 0 }),
      getLatestUserAnalysisSummary(authUser.id, "job_match"),
    ]);

    resumes = resumeOptions;
    jobs = jobResult.items.map((doc) => ({
      id: doc._id,
      jobTitle: doc.jobTitle,
      companyName: doc.companyName,
      description: doc.description,
      requiredSkills: doc.requiredSkills,
      preferredSkills: doc.preferredSkills,
      createdAt: doc.createdAt.toISOString(),
    }));
    latestJobMatch = latestMatch;
  } catch {
    dbError = true;
    resumes = [];
    jobs = [];
    latestJobMatch = null;
  }

  const defaultResumeId =
    resolvedParams.resumeId && resumes.some((r) => r.id === resolvedParams.resumeId)
      ? resolvedParams.resumeId
      : resumes[0]?.id;

  return (
    <AppShell
      title="Job Description Matching"
      description="Compare your resume against target roles using TF-IDF cosine similarity, required vs. preferred skills, and gap analysis"
      user={{
        name: authUser.name,
        email: authUser.email,
        provider: authUser.provider,
      }}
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
      {dbError ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Unable to load your saved resumes or job descriptions because the database is temporarily unavailable.
          </span>
        </div>
      ) : null}
      <JobMatchWorkspace
        initialResumes={resumes}
        initialJobs={jobs}
        defaultResumeId={defaultResumeId}
        initialAnalysis={latestJobMatch}
        dbError={dbError}
      />
    </AppShell>
  );
}
