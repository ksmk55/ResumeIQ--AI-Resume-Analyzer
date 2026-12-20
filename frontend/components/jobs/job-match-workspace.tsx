"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  Upload,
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
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormattedDate } from "@/components/ui/formatted-date";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  jobMatchSchema,
  parseSkillTags,
  type JobMatchInput,
} from "@/lib/validations/job";
import type {
  AnalysisSummary,
  ApiResponse,
  ResumeRecord,
  SavedJobRecord,
} from "@/types";

interface MatchJobResponsePayload {
  analysis: AnalysisSummary;
  cosineSimilarity: number;
  jobDescriptionId: string;
}

const MAX_DESCRIPTION_CHARS = 15000;

export function JobMatchWorkspace({
  initialResumes = [],
  initialJobs = [],
  defaultResumeId,
  initialAnalysis = null,
  dbError = false,
}: {
  initialResumes?: Array<Pick<ResumeRecord, "id" | "title" | "fileName" | "fileType">>;
  initialJobs?: SavedJobRecord[];
  defaultResumeId?: string;
  initialAnalysis?: AnalysisSummary | null;
  dbError?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [analysis, setAnalysis] = useState<AnalysisSummary | null>(initialAnalysis);
  const [cosineSimilarity, setCosineSimilarity] = useState<number | null>(
    initialAnalysis?.cosineSimilarity ?? null
  );
  const [addedJobs, setAddedJobs] = useState<SavedJobRecord[]>([]);
  const [deletedJobIds, setDeletedJobIds] = useState<string[]>([]);
  const [deleteJobTarget, setDeleteJobTarget] = useState<SavedJobRecord | null>(null);
  const [deletingJob, setDeletingJob] = useState(false);

  const savedJobs = [
    ...addedJobs,
    ...initialJobs.filter((item) => !addedJobs.some((added) => added.id === item.id)),
  ].filter((item) => !deletedJobIds.includes(item.id));

  const preferredResumeId =
    defaultResumeId && initialResumes.some((r) => r.id === defaultResumeId)
      ? defaultResumeId
      : (initialResumes[0]?.id ?? "");

  const {
    control,
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<JobMatchInput>({
    resolver: zodResolver(jobMatchSchema),
    defaultValues: {
      resumeId: preferredResumeId,
      jobTitle: "",
      companyName: "",
      requiredSkills: "",
      preferredSkills: "",
      description: "",
    },
  });

  const descriptionValue = useWatch({ control, name: "description" }) ?? "";

  const onSubmit = async (values: JobMatchInput) => {
    try {
      const response = await fetch("/api/ai/match-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const json = (await response.json()) as ApiResponse<MatchJobResponsePayload>;
      if (!response.ok || !json.success || !json.data?.analysis) {
        throw new Error(json.error?.message ?? "Failed to calculate job match.");
      }

      setAnalysis(json.data.analysis);
      setCosineSimilarity(json.data.cosineSimilarity);
      const savedEntry: SavedJobRecord = {
        id: json.data.jobDescriptionId,
        jobTitle: values.jobTitle.trim(),
        companyName: values.companyName.trim(),
        description: values.description.trim(),
        requiredSkills: parseSkillTags(values.requiredSkills),
        preferredSkills: parseSkillTags(values.preferredSkills ?? ""),
        createdAt: new Date().toISOString(),
      };
      setAddedJobs((prev) => [
        savedEntry,
        ...prev.filter((item) => item.id !== savedEntry.id),
      ]);
      setDeletedJobIds((prev) => prev.filter((id) => id !== savedEntry.id));
      toast({
        variant: "success",
        title: "Job match computed & saved",
        description: `${json.data.analysis.title}: ${json.data.analysis.overallScore}/100.`,
      });
      router.refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Job matching failed",
        description:
          err instanceof Error ? err.message : "Could not match resume against job.",
      });
    }
  };

  const handleLoadSavedJob = (job: SavedJobRecord) => {
    const currentResumeId = getValues("resumeId") || preferredResumeId;
    reset({
      resumeId: currentResumeId,
      companyName: job.companyName,
      jobTitle: job.jobTitle,
      requiredSkills: job.requiredSkills.join(", "),
      preferredSkills: job.preferredSkills.join(", "),
      description: job.description,
    });
    toast({
      variant: "info",
      title: "Loaded saved job description",
      description: `${job.jobTitle} at ${job.companyName} filled into the form.`,
    });
  };

  const handleClearForm = () => {
    const currentResumeId = getValues("resumeId") || preferredResumeId;
    reset({
      resumeId: currentResumeId,
      jobTitle: "",
      companyName: "",
      requiredSkills: "",
      preferredSkills: "",
      description: "",
    });
  };

  const handleDeleteSavedJob = async () => {
    if (!deleteJobTarget) return;
    setDeletingJob(true);
    try {
      const response = await fetch(`/api/jobs/${deleteJobTarget.id}`, {
        method: "DELETE",
      });
      const json = (await response.json()) as ApiResponse<{ deleted: boolean }>;
      if (!response.ok || !json.success) {
        throw new Error(json.error?.message ?? "Failed to delete saved job.");
      }

      const deletedId = deleteJobTarget.id;
      setDeletedJobIds((prev) =>
        prev.includes(deletedId) ? prev : [...prev, deletedId]
      );
      setAddedJobs((prev) => prev.filter((item) => item.id !== deletedId));
      toast({
        variant: "info",
        title: "Saved job removed",
        description: `Deleted "${deleteJobTarget.jobTitle}" (${deleteJobTarget.companyName}).`,
      });
      setDeleteJobTarget(null);
      router.refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Delete failed",
        description:
          err instanceof Error ? err.message : "Could not delete saved job.",
      });
    } finally {
      setDeletingJob(false);
    }
  };

  const hasResumes = initialResumes.length > 0;

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      {/* Left Form + Saved Jobs */}
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle>Target Job Details</CardTitle>
                <CardDescription>
                  Compare an uploaded resume against a specific role via TF-IDF & skill matching
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearForm}
                title="Clear form fields"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {dbError ? (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>Database connection interrupted. Saved records may be incomplete.</span>
              </div>
            ) : null}

            {!hasResumes ? (
              <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
                <p className="font-semibold text-[var(--foreground)]">
                  No uploaded resumes found
                </p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  Upload a PDF or DOCX resume before running job description comparisons.
                </p>
                <Link
                  href="/resumes/upload"
                  className={buttonVariants({ size: "sm", className: "mt-2.5" })}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Resume
                </Link>
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="jm-resume">Select Resume</Label>
                <select
                  id="jm-resume"
                  disabled={!hasResumes}
                  aria-invalid={Boolean(errors.resumeId)}
                  aria-describedby={errors.resumeId ? "jm-resume-error" : undefined}
                  className="flex h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60"
                  {...register("resumeId")}
                >
                  {hasResumes ? (
                    initialResumes.map((resume) => (
                      <option key={resume.id} value={resume.id}>
                        {resume.title} ({resume.fileType.toUpperCase()})
                      </option>
                    ))
                  ) : (
                    <option value="">No resumes uploaded yet</option>
                  )}
                </select>
                {errors.resumeId ? (
                  <p id="jm-resume-error" className="text-xs text-red-600 dark:text-red-400">
                    {errors.resumeId.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jm-company">Company Name</Label>
                <Input
                  id="jm-company"
                  maxLength={120}
                  aria-invalid={Boolean(errors.companyName)}
                  aria-describedby={errors.companyName ? "jm-company-error" : undefined}
                  placeholder="e.g., Northstar Cloud"
                  {...register("companyName")}
                />
                {errors.companyName ? (
                  <p id="jm-company-error" className="text-xs text-red-600 dark:text-red-400">
                    {errors.companyName.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jm-title">Job Title</Label>
                <Input
                  id="jm-title"
                  maxLength={120}
                  aria-invalid={Boolean(errors.jobTitle)}
                  aria-describedby={errors.jobTitle ? "jm-title-error" : undefined}
                  placeholder="e.g., Full-Stack Software Engineer"
                  {...register("jobTitle")}
                />
                {errors.jobTitle ? (
                  <p id="jm-title-error" className="text-xs text-red-600 dark:text-red-400">
                    {errors.jobTitle.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jm-req">Required Skills (comma-separated)</Label>
                <Input
                  id="jm-req"
                  maxLength={1500}
                  aria-invalid={Boolean(errors.requiredSkills)}
                  aria-describedby={errors.requiredSkills ? "jm-req-error" : undefined}
                  placeholder="TypeScript, Next.js, Python, MongoDB"
                  {...register("requiredSkills")}
                />
                {errors.requiredSkills ? (
                  <p id="jm-req-error" className="text-xs text-red-600 dark:text-red-400">
                    {errors.requiredSkills.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="jm-pref">Preferred Skills (optional)</Label>
                <Input
                  id="jm-pref"
                  maxLength={1500}
                  placeholder="Docker, Redis, Kubernetes"
                  {...register("preferredSkills")}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="jm-desc">Job Description</Label>
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {descriptionValue.length.toLocaleString()}/{MAX_DESCRIPTION_CHARS.toLocaleString()}
                  </span>
                </div>
                <Textarea
                  id="jm-desc"
                  rows={6}
                  maxLength={MAX_DESCRIPTION_CHARS}
                  aria-invalid={Boolean(errors.description)}
                  aria-describedby={errors.description ? "jm-desc-error" : undefined}
                  placeholder="Paste the full job description..."
                  {...register("description")}
                />
                {errors.description ? (
                  <p id="jm-desc-error" className="text-xs text-red-600 dark:text-red-400">
                    {errors.description.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={!hasResumes || isSubmitting}
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Target className="h-4 w-4" />
                )}
                {isSubmitting ? "Analyzing Match..." : "Calculate Job Match"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {savedJobs.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bookmark className="h-4 w-4 text-[var(--primary)]" />
                Saved Job Descriptions ({savedJobs.length})
              </CardTitle>
              <CardDescription>
                Reload any previously evaluated role into the form or remove it.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {savedJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-[var(--border)] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{job.jobTitle}</p>
                      <p className="truncate text-xs text-[var(--muted-foreground)]">
                        {job.companyName} · <FormattedDate value={job.createdAt} />
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleLoadSavedJob(job)}
                      >
                        Load
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete saved job ${job.jobTitle}`}
                        onClick={() => setDeleteJobTarget(job)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {/* Right Results */}
      <div className="space-y-6 lg:col-span-3">
        {!analysis ? (
          <EmptyState
            icon={Target}
            title="No job comparison run yet"
            description="Select one of your uploaded resumes, enter the role details, and paste the job description to compute TF-IDF cosine similarity, skill coverage, and alignment feedback."
          />
        ) : (
          <>
            <Card>
              <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default">Saved Job Match</Badge>
                    {cosineSimilarity !== null ? (
                      <Badge variant="secondary">
                        {`TF-IDF Cosine: ${Math.round(cosineSimilarity * 100)}%`}
                      </Badge>
                    ) : null}
                    <span className="text-xs text-[var(--muted-foreground)]">
                      <FormattedDate value={analysis.createdAt} />
                    </span>
                  </div>
                  <h2 className="text-xl font-bold">
                    {analysis.jobTitle ?? analysis.title}
                  </h2>
                  <p className="text-sm text-[var(--muted-foreground)]">
                    {analysis.companyName
                      ? `${analysis.companyName} · ${analysis.resumeFileName}`
                      : analysis.resumeFileName}
                  </p>
                  <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-xs text-[var(--muted-foreground)]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span>
                      {analysis.disclaimer ??
                        "Heuristic job compatibility estimate — not a certified ATS guarantee."}
                    </span>
                  </div>
                  {analysis.securityWarnings && analysis.securityWarnings.length > 0 ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
                    >
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>Security note:</strong> {analysis.securityWarnings.join(" · ")}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="flex shrink-0 flex-col items-start gap-2.5 sm:items-end">
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 px-5 py-3 text-center">
                    <p className="text-xs font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                      Match Score
                    </p>
                    <p className="mt-1 text-4xl font-extrabold text-[var(--primary)]">
                      {analysis.overallScore}
                      <span className="text-base font-normal text-[var(--muted-foreground)]">
                        %
                      </span>
                    </p>
                  </div>
                  <Link
                    href={`/analysis/${analysis.id}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Full Breakdown Report
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardContent>
            </Card>

            {/* Skills Breakdown */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Matched ({analysis.matchedSkills.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-1.5">
                  {analysis.matchedSkills.length > 0 ? (
                    analysis.matchedSkills.map((skill, idx) => (
                      <Badge key={`${skill}-${idx}`} variant="success">
                        {skill}
                      </Badge>
                    ))
                  ) : (
                    <p className="text-xs text-[var(--muted-foreground)]">
                      None matched
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm text-[var(--primary)]">
                    <HelpCircle className="h-4 w-4" />
                    Partial ({analysis.partiallyMatchedSkills.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-1.5">
                  {analysis.partiallyMatchedSkills.length > 0 ? (
                    analysis.partiallyMatchedSkills.map((skill, idx) => (
                      <Badge key={`${skill}-${idx}`} variant="default">
                        {skill}
                      </Badge>
                    ))
                  ) : (
                    <p className="text-xs text-[var(--muted-foreground)]">None</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm text-amber-600 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4" />
                    Missing ({analysis.missingSkills.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-1.5">
                  {analysis.missingSkills.length > 0 ? (
                    analysis.missingSkills.map((skill, idx) => (
                      <Badge key={`${skill}-${idx}`} variant="warning">
                        {skill}
                      </Badge>
                    ))
                  ) : (
                    <p className="text-xs text-[var(--muted-foreground)]">
                      All target skills covered
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Keyword Analysis */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Keyword Analysis</CardTitle>
                <CardDescription>
                  High-signal terms extracted from the job posting vs your resume text
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Matched Keywords ({analysis.extractedKeywords.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {analysis.extractedKeywords.length > 0 ? (
                      analysis.extractedKeywords.map((kw, idx) => (
                        <Badge key={`${kw}-${idx}`} variant="secondary">
                          {kw}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--muted-foreground)]">
                        No matching keywords detected
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Missing Keywords ({analysis.missingKeywords.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {analysis.missingKeywords.length > 0 ? (
                      analysis.missingKeywords.map((kw, idx) => (
                        <Badge key={`${kw}-${idx}`} variant="outline">
                          {kw}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--muted-foreground)]">
                        Strong keyword coverage
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Experience & Education Alignment */}
            {analysis.experienceAlignment || analysis.educationAlignment ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {analysis.experienceAlignment ? (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <Briefcase className="h-4 w-4 text-[var(--primary)]" />
                          Experience Alignment
                        </span>
                        <span>{analysis.experienceAlignment.score}%</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <Progress value={analysis.experienceAlignment.score} />
                      <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                        {analysis.experienceAlignment.summary}
                      </p>
                    </CardContent>
                  </Card>
                ) : null}

                {analysis.educationAlignment ? (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <GraduationCap className="h-4 w-4 text-[var(--primary)]" />
                          Education Alignment
                        </span>
                        <span>{analysis.educationAlignment.score}%</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <Progress value={analysis.educationAlignment.score} />
                      <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                        {analysis.educationAlignment.summary}
                      </p>
                    </CardContent>
                  </Card>
                ) : null}
              </div>
            ) : null}

            {/* Recommendations */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                  Tailoring Recommendations
                </CardTitle>
              </CardHeader>
              <CardContent>
                {analysis.recommendations.length === 0 ? (
                  <p className="text-sm text-[var(--muted-foreground)]">
                    No immediate tailoring adjustments flagged.
                  </p>
                ) : (
                  <ul className="space-y-3 text-sm text-[var(--muted-foreground)]">
                    {analysis.recommendations.map((rec, idx) => (
                      <li
                        key={`${rec.id}-${idx}`}
                        className="rounded-xl border border-[var(--border)] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--foreground)]">
                            {rec.section}
                          </span>
                          <Badge variant={rec.priority === "high" ? "warning" : "secondary"}>
                            {rec.priority} priority
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed">{rec.improved}</p>
                        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                          Why: {rec.reason}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {analysis.skillGaps.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Skill Gap Roadmap ({analysis.skillGaps.length})
                  </CardTitle>
                  <CardDescription>
                    Targeted study topics and portfolio projects for missing skills
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {analysis.skillGaps.map((gap, idx) => (
                    <div
                      key={`${gap.skill}-${idx}`}
                      className="rounded-xl border border-[var(--border)] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{gap.skill}</span>
                        <Badge
                          variant={gap.priority === "required" ? "destructive" : "warning"}
                        >
                          {gap.priority}
                        </Badge>
                      </div>
                      {gap.transferableFrom ? (
                        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                          Transferable foundation: {gap.transferableFrom}
                        </p>
                      ) : null}
                      {gap.learningTopics.length > 0 ? (
                        <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                          Topics: {gap.learningTopics.join(", ")}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-[var(--foreground)]">
                        Project idea: {gap.practicalProject}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteJobTarget)}
        onClose={() => setDeleteJobTarget(null)}
        onConfirm={() => void handleDeleteSavedJob()}
        title="Delete saved job description?"
        description={
          deleteJobTarget
            ? `Remove "${deleteJobTarget.jobTitle}" (${deleteJobTarget.companyName}) from your saved jobs list?`
            : ""
        }
        confirmLabel={deletingJob ? "Deleting..." : "Delete Job"}
        destructive
        busy={deletingJob}
      />
    </div>
  );
}
