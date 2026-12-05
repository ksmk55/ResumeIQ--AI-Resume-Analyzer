"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, FileText, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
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
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { formatFileSize } from "@/lib/validations/resume";
import { formatDateTime } from "@/lib/utils";
import type { AnalysisSummary, ApiResponse, ParsedResumeData, ResumeRecord } from "@/types";

export function ResumeLibrary({
  initialResumes,
}: {
  initialResumes: ResumeRecord[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [resumes, setResumes] = useState<ResumeRecord[]>(initialResumes);
  const [deleteTarget, setDeleteTarget] = useState<ResumeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [parsingId, setParsingId] = useState<string | null>(null);
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [inspectTarget, setInspectTarget] = useState<ResumeRecord | null>(null);

  const handleRunAtsAudit = async (resume: ResumeRecord) => {
    setScoringId(resume.id);
    try {
      const response = await fetch("/api/ai/analyze-ats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resume.id }),
      });

      const json = (await response.json()) as ApiResponse<{
        analysis: AnalysisSummary;
      }>;

      if (!response.ok || !json.success || !json.data?.analysis) {
        throw new Error(json.error?.message ?? "ATS analysis failed");
      }

      toast({
        variant: "success",
        title: "ATS score generated",
        description: `Heuristic score: ${json.data.analysis.overallScore}/100.`,
      });
      router.push(`/analysis/${json.data.analysis.id}`);
    } catch (err) {
      toast({
        variant: "error",
        title: "ATS analysis error",
        description:
          err instanceof Error ? err.message : "Could not score resume.",
      });
    } finally {
      setScoringId(null);
    }
  };

  const handleParseResume = async (resume: ResumeRecord) => {
    setParsingId(resume.id);
    try {
      const response = await fetch("/api/ai/parse-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resume.id }),
      });

      const json = (await response.json()) as ApiResponse<{
        resumeId: string;
        parsedData: ParsedResumeData;
        keywords: string[];
      }>;

      if (!response.ok || !json.success || !json.data) {
        throw new Error(json.error?.message ?? "NLP parsing failed");
      }

      const updated: ResumeRecord = {
        ...resume,
        parsedData: json.data.parsedData,
      };
      setResumes((prev) =>
        prev.map((item) => (item.id === resume.id ? updated : item))
      );
      setInspectTarget(updated);

      toast({
        variant: "success",
        title: "NLP profile extracted",
        description: `Detected ${json.data.parsedData.technicalSkills.length} technical skills.`,
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Parsing error",
        description:
          err instanceof Error ? err.message : "Could not parse resume.",
      });
    } finally {
      setParsingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/resumes/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await response.json()) as ApiResponse<{ deleted: boolean }>;
      if (!response.ok || !json.success) {
        throw new Error(json.error?.message ?? "Failed to delete resume");
      }

      setResumes((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast({
        variant: "info",
        title: "Resume deleted",
        description: `Removed "${deleteTarget.title}" and its stored file.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      toast({
        variant: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete resume.",
      });
    } finally {
      setDeleting(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No resumes uploaded yet"
        description="Upload a PDF or DOCX resume to extract your profile and run ATS compatibility and job description analyses."
        action={
          <Link href="/resumes/upload" className={buttonVariants()}>
            <Upload className="h-4 w-4" />
            Upload Your First Resume
          </Link>
        }
      />
    );
  }

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {resumes.map((resume) => (
          <Card key={resume.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base">
                      {resume.title}
                    </CardTitle>
                    <CardDescription className="truncate">
                      {resume.fileName}
                    </CardDescription>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="secondary">
                    {resume.fileType.toUpperCase()}
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${resume.title}`}
                    onClick={() => setDeleteTarget(resume)}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {resume.parsedData.technicalSkills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {resume.parsedData.technicalSkills.slice(0, 6).map((skill) => (
                    <Badge key={skill} variant="outline">
                      {skill}
                    </Badge>
                  ))}
                  {resume.parsedData.technicalSkills.length > 6 ? (
                    <Badge variant="secondary">
                      +{resume.parsedData.technicalSkills.length - 6} more
                    </Badge>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-[var(--muted-foreground)]">
                  {resume.parsedData.email
                    ? `Detected contact: ${resume.parsedData.email}`
                    : "Uploaded · Click Extract Profile to parse skills & sections"}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]">
                <span>
                  {formatFileSize(resume.fileSizeBytes)} ·{" "}
                  {formatDateTime(resume.createdAt)}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={scoringId === resume.id}
                    onClick={() => void handleRunAtsAudit(resume)}
                  >
                    {scoringId === resume.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BarChart3 className="h-3.5 w-3.5" />
                    )}
                    {scoringId === resume.id ? "Scoring..." : "ATS Audit"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={parsingId === resume.id}
                    onClick={() => void handleParseResume(resume)}
                  >
                    {parsingId === resume.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {parsingId === resume.id ? "Parsing..." : "Extract Profile"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setInspectTarget(resume)}
                  >
                    Inspect
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete uploaded resume?"
        description={
          deleteTarget
            ? `This will permanently delete "${deleteTarget.title}", its stored file, and any linked analyses.`
            : ""
        }
        confirmLabel={deleting ? "Deleting..." : "Delete Resume"}
        destructive
        disabled={deleting}
      />

      {/* Parsed Profile Dialog */}
      <Dialog
        open={Boolean(inspectTarget)}
        onClose={() => setInspectTarget(null)}
        title={inspectTarget ? inspectTarget.title : "Parsed Profile"}
        description="Structured profile extracted by spaCy & Scikit-learn NLP"
        maxWidthClass="max-w-2xl"
      >
        {inspectTarget ? (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1 text-sm">
            <div className="grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-3.5 sm:grid-cols-2">
              <div>
                <span className="text-xs text-[var(--muted-foreground)]">Name</span>
                <p className="font-semibold">
                  {inspectTarget.parsedData.fullName ?? "Not detected"}
                </p>
              </div>
              <div>
                <span className="text-xs text-[var(--muted-foreground)]">Email</span>
                <p className="font-semibold">
                  {inspectTarget.parsedData.email ?? "Not detected"}
                </p>
              </div>
              <div>
                <span className="text-xs text-[var(--muted-foreground)]">Location</span>
                <p>{inspectTarget.parsedData.location ?? "Not detected"}</p>
              </div>
              <div>
                <span className="text-xs text-[var(--muted-foreground)]">Phone</span>
                <p>{inspectTarget.parsedData.phone ?? "Not detected"}</p>
              </div>
            </div>

            {inspectTarget.parsedData.summary ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Summary
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  {inspectTarget.parsedData.summary}
                </p>
              </div>
            ) : null}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Technical Skills ({inspectTarget.parsedData.technicalSkills.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {inspectTarget.parsedData.technicalSkills.length > 0 ? (
                  inspectTarget.parsedData.technicalSkills.map((skill) => (
                    <Badge key={skill} variant="default">
                      {skill}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">
                    No technical skills parsed yet.
                  </span>
                )}
              </div>
            </div>

            {inspectTarget.parsedData.experience.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Experience ({inspectTarget.parsedData.experience.length})
                </p>
                <div className="mt-2 space-y-2">
                  {inspectTarget.parsedData.experience.map((exp, i) => (
                    <div
                      key={`${exp.company}-${i}`}
                      className="rounded-lg border border-[var(--border)] p-2.5 text-xs"
                    >
                      <p className="font-semibold">
                        {exp.title} · {exp.company}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
