"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  Search,
  Sparkles,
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
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormattedDate } from "@/components/ui/formatted-date";
import { Input } from "@/components/ui/input";
import type { PaginationMeta } from "@/lib/db/pagination";
import { formatFileSize } from "@/lib/validations/resume";
import type {
  AnalysisSummary,
  ApiResponse,
  ParsedResumeData,
  ResumeRecord,
} from "@/types";

export function ResumeLibrary({
  initialResumes,
  initialPagination,
  dbError = false,
}: {
  initialResumes: ResumeRecord[];
  initialPagination?: PaginationMeta;
  dbError?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [fetchedState, setFetchedState] = useState<{
    baseResumes: ResumeRecord[];
    items: ResumeRecord[];
    pagination?: PaginationMeta;
  } | null>(null);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingPage, setLoadingPage] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ResumeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [parsingId, setParsingId] = useState<string | null>(null);
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [inspectTarget, setInspectTarget] = useState<ResumeRecord | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [loadingRawText, setLoadingRawText] = useState(false);
  const isFirstRenderRef = useRef(true);

  const activeItems =
    fetchedState && fetchedState.baseResumes === initialResumes
      ? fetchedState.items
      : initialResumes;
  const resumes = activeItems.filter((item) => !deletedIds.includes(item.id));
  const pagination =
    fetchedState && fetchedState.baseResumes === initialResumes
      ? fetchedState.pagination
      : initialPagination;

  const setResumes = (updater: (prev: ResumeRecord[]) => ResumeRecord[]) => {
    const nextItems = updater(activeItems);
    const removedIds = activeItems
      .filter((item) => !nextItems.some((kept) => kept.id === item.id))
      .map((item) => item.id);
    if (removedIds.length > 0) {
      setDeletedIds((prev) => Array.from(new Set([...prev, ...removedIds])));
    }
    setFetchedState({
      baseResumes: initialResumes,
      items: nextItems,
      pagination,
    });
  };

  const fetchResumesPage = async (page: number, query: string) => {
    setLoadingPage(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(pagination?.limit ?? 12),
        ...(query.trim() ? { search: query.trim() } : {}),
      });
      const response = await fetch(`/api/resumes?${qs.toString()}`);
      const json = (await response.json()) as ApiResponse<{
        items: ResumeRecord[];
        pagination: PaginationMeta;
      }>;
      if (!response.ok || !json.success || !json.data) {
        throw new Error(json.error?.message ?? "Failed to load resumes.");
      }
      setFetchedState({
        baseResumes: initialResumes,
        items: json.data.items,
        pagination: json.data.pagination,
      });
      setDeletedIds([]);
    } catch (err) {
      toast({
        variant: "error",
        title: "Failed to load resumes",
        description:
          err instanceof Error ? err.message : "Could not fetch resumes.",
      });
    } finally {
      setLoadingPage(false);
    }
  };

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (!initialPagination) return;
    const handle = setTimeout(() => {
      void fetchResumesPage(1, searchQuery);
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const handleLoadRawText = async (resumeId: string) => {
    setLoadingRawText(true);
    try {
      const response = await fetch(`/api/resumes/${resumeId}?includeText=true`);
      const json = (await response.json()) as ApiResponse<{
        resume: ResumeRecord & { extractedText?: string };
      }>;
      if (!response.ok || !json.success || !json.data) {
        throw new Error(json.error?.message ?? "Could not load extracted text.");
      }
      setRawText(json.data.resume.extractedText ?? "No text available.");
    } catch (err) {
      toast({
        variant: "error",
        title: "Failed to load text",
        description:
          err instanceof Error ? err.message : "Could not fetch raw resume text.",
      });
    } finally {
      setLoadingRawText(false);
    }
  };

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
        securityWarnings?: string[];
      }>;

      if (!response.ok || !json.success || !json.data) {
        throw new Error(json.error?.message ?? "NLP parsing failed");
      }

      const updated: ResumeRecord = {
        ...resume,
        parsedData: json.data.parsedData,
        ...(json.data.securityWarnings
          ? { securityWarnings: json.data.securityWarnings }
          : {}),
      };
      setResumes((prev) =>
        prev.map((item) => (item.id === resume.id ? updated : item))
      );
      setRawText(null);
      setInspectTarget(updated);

      toast({
        variant: "success",
        title: "NLP profile extracted",
        description: `Detected ${json.data.parsedData.technicalSkills.length} technical skills.`,
      });
      router.refresh();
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
      router.refresh();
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

  return (
    <div className="space-y-5">
      {dbError ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Unable to reach the database to load resumes. Refresh to retry.</span>
        </div>
      ) : null}

      {(initialResumes.length > 0 || searchQuery.trim().length > 0) &&
      initialPagination ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[var(--muted-foreground)]" />
            <Input
              aria-label="Search uploaded resumes"
              placeholder="Search by resume title or filename..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          {pagination ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              Showing {resumes.length} of {pagination.total} resume
              {pagination.total === 1 ? "" : "s"}
            </p>
          ) : null}
        </div>
      ) : null}

      {resumes.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={
            searchQuery.trim() ? "No matching resumes" : "No resumes uploaded yet"
          }
          description={
            searchQuery.trim()
              ? "Try clearing your search query to see all uploaded resumes."
              : "Upload a PDF or DOCX resume to extract your profile and run ATS compatibility and job description analyses."
          }
          action={
            searchQuery.trim() ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSearchQuery("")}
              >
                Clear Search
              </Button>
            ) : (
              <Link href="/resumes/upload" className={buttonVariants()}>
                <Upload className="h-4 w-4" />
                Upload Your First Resume
              </Link>
            )
          }
        />
      ) : (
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
                    {resume.parsedData.technicalSkills
                      .slice(0, 6)
                      .map((skill, idx) => (
                        <Badge key={`${skill}-${idx}`} variant="outline">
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
                    <FormattedDate value={resume.createdAt} />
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
                      onClick={() => {
                        setRawText(null);
                        setInspectTarget(resume);
                      }}
                    >
                      Inspect
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
          <p className="text-xs text-[var(--muted-foreground)]">
            Page {pagination.page} of {pagination.totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!pagination.hasPrevPage || loadingPage}
              onClick={() =>
                void fetchResumesPage(pagination.page - 1, searchQuery)
              }
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!pagination.hasNextPage || loadingPage}
              onClick={() =>
                void fetchResumesPage(pagination.page + 1, searchQuery)
              }
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : null}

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
        busy={deleting}
      />

      {/* Parsed Profile Dialog */}
      <Dialog
        open={Boolean(inspectTarget)}
        onClose={() => {
          setInspectTarget(null);
          setRawText(null);
        }}
        title={inspectTarget ? inspectTarget.title : "Parsed Profile"}
        description="Structured profile extracted by spaCy & Scikit-learn NLP"
        maxWidthClass="max-w-2xl"
      >
        {inspectTarget ? (
          <div className="space-y-4 text-sm">
            {inspectTarget.securityWarnings &&
            inspectTarget.securityWarnings.length > 0 ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Security warning tags: {inspectTarget.securityWarnings.join(", ")}
                </span>
              </div>
            ) : null}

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
                <span className="text-xs text-[var(--muted-foreground)]">
                  Document Size
                </span>
                <p>
                  {formatFileSize(inspectTarget.fileSizeBytes)} ·{" "}
                  {inspectTarget.pageCount ?? 1} page(s)
                </p>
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
                  inspectTarget.parsedData.technicalSkills.map((skill, idx) => (
                    <Badge key={`${skill}-${idx}`} variant="default">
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

            <div className="border-t border-[var(--border)] pt-3">
              {rawText === null ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingRawText}
                  onClick={() => void handleLoadRawText(inspectTarget.id)}
                >
                  {loadingRawText ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  {loadingRawText ? "Loading..." : "View Extracted Raw Text"}
                </Button>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Extracted Text Preview
                  </p>
                  <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-3 text-xs">
                    {rawText}
                  </pre>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
