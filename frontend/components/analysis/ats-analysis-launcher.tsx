"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Loader2, Upload } from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AnalysisSummary, ApiResponse, ResumeOption } from "@/types";

export function AtsAnalysisLauncher({
  resumes,
  defaultResumeId,
}: {
  resumes: ResumeOption[];
  defaultResumeId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [targetRole, setTargetRole] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const effectiveResumeId =
    selectedResumeId && resumes.some((r) => r.id === selectedResumeId)
      ? selectedResumeId
      : defaultResumeId && resumes.some((r) => r.id === defaultResumeId)
        ? defaultResumeId
        : (resumes[0]?.id ?? "");

  const handleRunAudit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!effectiveResumeId) {
      toast({
        variant: "error",
        title: "No resume selected",
        description: "Upload or choose a resume before running an ATS audit.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/ai/analyze-ats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: effectiveResumeId,
          ...(targetRole.trim() ? { targetRole: targetRole.trim() } : {}),
        }),
      });

      const json = (await response.json()) as ApiResponse<{
        analysis: AnalysisSummary;
      }>;

      if (!response.ok || !json.success || !json.data?.analysis) {
        throw new Error(json.error?.message ?? "Failed to run ATS analysis.");
      }

      toast({
        variant: "success",
        title: "ATS compatibility score generated",
        description: `Heuristic score: ${json.data.analysis.overallScore}/100.`,
      });

      router.push(`/analysis/${json.data.analysis.id}`);
      router.refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "ATS analysis error",
        description:
          err instanceof Error ? err.message : "Could not run ATS analysis.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold">No uploaded resumes available</p>
            <p className="text-xs text-[var(--muted-foreground)]">
              Upload a PDF or DOCX resume to compute a transparent 8-dimension ATS score.
            </p>
          </div>
          <Link href="/resumes/upload" className={buttonVariants({ size: "sm" })}>
            <Upload className="h-3.5 w-3.5" />
            Upload Resume
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 className="h-4 w-4 text-[var(--primary)]" />
          Run Heuristic ATS Compatibility Audit
        </CardTitle>
        <CardDescription>
          Evaluate structure, completeness, skills, keywords, quantified impact, formatting, and readability
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => void handleRunAudit(e)}
          className="grid gap-3 md:grid-cols-[1.3fr_1fr_auto] md:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="ats-resume-select">Select Resume</Label>
            <select
              id="ats-resume-select"
              value={effectiveResumeId}
              onChange={(e) => setSelectedResumeId(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.title} ({resume.fileName})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ats-target-role">Target Role (optional)</Label>
            <Input
              id="ats-target-role"
              placeholder="e.g. Full-Stack Engineer"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              maxLength={120}
            />
          </div>

          <Button type="submit" disabled={submitting} className="md:w-auto">
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <BarChart3 className="h-4 w-4" />
            )}
            {submitting ? "Scoring..." : "Run ATS Score"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
