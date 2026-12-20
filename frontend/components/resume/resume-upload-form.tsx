"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  formatFileSize,
  resumeUploadSchema,
  validateResumeFile,
  type ResumeUploadInput,
} from "@/lib/validations/resume";
import { cn } from "@/lib/utils";
import type { AnalysisSummary, ApiResponse, ResumeRecord } from "@/types";

interface SelectedFileMeta {
  file: File;
  fileType: "pdf" | "docx";
}

interface UploadedResumeSummary extends ResumeRecord {
  pageCount?: number;
  wordCount?: number;
  securityWarnings?: string[];
}

export function ResumeUploadForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeXhrRef = useRef<XMLHttpRequest | null>(null);
  const { toast } = useToast();

  const [isDragging, setIsDragging] = useState(false);
  const [selected, setSelected] = useState<SelectedFileMeta | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isScoring, setIsScoring] = useState(false);
  const [uploadedResume, setUploadedResume] =
    useState<UploadedResumeSummary | null>(null);

  useEffect(() => {
    return () => {
      activeXhrRef.current?.abort();
      activeXhrRef.current = null;
    };
  }, []);

  const uploadWithTracking = (
    formData: FormData
  ): Promise<{
    status: number;
    body: ApiResponse<{ resume: UploadedResumeSummary }>;
  }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      activeXhrRef.current = xhr;
      xhr.open("POST", "/api/resumes/upload");
      xhr.timeout = 60000;

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(85, Math.round((event.loaded / event.total) * 85));
          setUploadProgress(pct);
        }
      };

      xhr.onload = () => {
        activeXhrRef.current = null;
        setUploadProgress(100);
        try {
          const parsed = JSON.parse(xhr.responseText) as ApiResponse<{
            resume: UploadedResumeSummary;
          }>;
          resolve({ status: xhr.status, body: parsed });
        } catch {
          reject(new Error("Server returned an unexpected response."));
        }
      };

      xhr.onerror = () => {
        activeXhrRef.current = null;
        reject(new Error("Network error during upload."));
      };
      xhr.ontimeout = () => {
        activeXhrRef.current = null;
        reject(new Error("Upload timed out. Please try again."));
      };
      xhr.onabort = () => {
        activeXhrRef.current = null;
        reject(new Error("Upload canceled."));
      };

      xhr.send(formData);
    });
  };

  const handleRunAtsAudit = async () => {
    if (!uploadedResume) return;
    setIsScoring(true);
    try {
      const response = await fetch("/api/ai/analyze-ats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: uploadedResume.id }),
      });

      const json = (await response.json()) as ApiResponse<{
        analysis: AnalysisSummary;
      }>;

      if (!response.ok || !json.success || !json.data?.analysis) {
        throw new Error(json.error?.message ?? "Failed to run ATS audit.");
      }

      toast({
        variant: "success",
        title: "ATS compatibility score ready",
        description: `Heuristic score: ${json.data.analysis.overallScore}/100.`,
      });
      router.push(`/analysis/${json.data.analysis.id}`);
    } catch (err) {
      toast({
        variant: "error",
        title: "ATS scoring error",
        description:
          err instanceof Error ? err.message : "Could not score uploaded resume.",
      });
    } finally {
      setIsScoring(false);
    }
  };

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<ResumeUploadInput>({
    resolver: zodResolver(resumeUploadSchema),
    defaultValues: { title: "" },
  });

  const handleCandidateFile = (file: File | undefined) => {
    if (isUploading) return;
    setUploadedResume(null);
    setUploadProgress(0);
    if (!file) return;

    const validation = validateResumeFile(file);
    if (!validation.valid || !validation.fileType) {
      setSelected(null);
      setFileError(validation.error ?? "Invalid resume file.");
      toast({
        variant: "error",
        title: "Invalid file",
        description: validation.error ?? "Please choose a valid PDF or DOCX file.",
      });
      return;
    }

    setFileError(null);
    setSelected({ file, fileType: validation.fileType });

    const baseTitle = file.name
      .replace(/\.(pdf|docx)$/i, "")
      .replace(/[_-]+/g, " ")
      .trim()
      .slice(0, 100);
    setValue("title", baseTitle, { shouldValidate: true });
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const file = event.dataTransfer.files?.[0];
    handleCandidateFile(file);
  };

  const onSubmit = async (values: ResumeUploadInput) => {
    if (!selected) {
      setFileError("Please attach a PDF or DOCX resume before uploading.");
      return;
    }

    setIsUploading(true);
    setFileError(null);
    setUploadProgress(12);

    try {
      const formData = new FormData();
      formData.append("file", selected.file);
      formData.append("title", values.title);

      const { status, body } = await uploadWithTracking(formData);

      if (status < 200 || status >= 300 || !body.success || !body.data?.resume) {
        const msg = body.error?.message ?? "Failed to upload and parse resume.";
        setFileError(msg);
        setUploadProgress(0);
        toast({
          variant: "error",
          title: "Upload failed",
          description: msg,
        });
        return;
      }

      setUploadedResume(body.data.resume);
      toast({
        variant: "success",
        title: "Resume uploaded & extracted",
        description: `Processed "${body.data.resume.title}" (${body.data.resume.wordCount ?? 0} words extracted).`,
      });
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Upload failed unexpectedly.";
      setFileError(msg);
      setUploadProgress(0);
      toast({
        variant: "error",
        title: "Upload error",
        description: msg,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const resetSelection = () => {
    if (isUploading) return;
    setSelected(null);
    setFileError(null);
    setUploadProgress(0);
    setUploadedResume(null);
    setValue("title", "");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Upload Resume Document</CardTitle>
          <CardDescription>
            Accepted formats: PDF (.pdf) and Word (.docx) up to 5 MB. Files are
            verified by magic bytes, extracted via PyMuPDF / python-docx, and
            stored privately.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={(event) => {
              void handleSubmit(onSubmit)(event);
            }}
            className="space-y-5"
            noValidate
          >
            {/* Drag and Drop Area */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isUploading) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => {
                if (!isUploading) fileInputRef.current?.click();
              }}
              onKeyDown={(e) => {
                if (!isUploading && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={isUploading ? -1 : 0}
              aria-disabled={isUploading}
              aria-label="Drop resume file or click to browse"
              className={cn(
                "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                isUploading
                  ? "cursor-not-allowed opacity-60 border-[var(--border)] bg-[var(--muted)]/20"
                  : isDragging
                    ? "cursor-pointer border-[var(--primary)] bg-[var(--primary)]/8"
                    : "cursor-pointer border-[var(--border)] bg-[var(--muted)]/35 hover:border-[var(--primary)]/50"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                disabled={isUploading}
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                onChange={(e) => handleCandidateFile(e.target.files?.[0])}
              />
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary)]/12 text-[var(--primary)]">
                <FileUp className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold">
                Drag and drop your resume here, or{" "}
                <span className="text-[var(--primary)]">browse files</span>
              </p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                PDF or DOCX · Maximum size 5 MB
              </p>
            </div>

            {fileError ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{fileError}</span>
              </div>
            ) : null}

            {/* Selected File Preview */}
            {selected ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {selected.file.name}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                      <Badge variant="secondary">
                        {selected.fileType.toUpperCase()}
                      </Badge>
                      <span>{formatFileSize(selected.file.size)}</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Validated
                      </span>
                    </div>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isUploading}
                  onClick={resetSelection}
                  aria-label="Remove selected file"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ) : null}

            {/* Resume Title */}
            <div className="space-y-1.5">
              <Label htmlFor="resume-title">Resume Title</Label>
              <Input
                id="resume-title"
                placeholder="e.g., Full-Stack Software Engineer Resume 2026"
                maxLength={100}
                disabled={isUploading}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "resume-title-error" : undefined}
                {...register("title")}
              />
              {errors.title ? (
                <p
                  id="resume-title-error"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  {errors.title.message}
                </p>
              ) : null}
            </div>

            {/* Progress Bar */}
            {isUploading || uploadProgress > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">
                    {uploadProgress < 100
                      ? "Uploading and extracting text..."
                      : "Extraction complete"}
                  </span>
                  <span>{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} />
              </div>
            ) : null}

            {/* Confirmation Banner */}
            {uploadedResume ? (
              <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Resume saved: {uploadedResume.title}
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Extracted {uploadedResume.wordCount ?? 0} words across{" "}
                  {uploadedResume.pageCount ?? 1} page(s)
                  {uploadedResume.parsedData.email
                    ? ` · Contact: ${uploadedResume.parsedData.email}`
                    : ""}
                  .
                </p>
                {uploadedResume.securityWarnings &&
                uploadedResume.securityWarnings.length > 0 ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Security check flagged suspicious instruction-like patterns (
                      {uploadedResume.securityWarnings.join(", ")}). All document text is
                      treated strictly as untrusted data.
                    </span>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isScoring}
                    onClick={() => void handleRunAtsAudit()}
                  >
                    {isScoring ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <BarChart3 className="h-3.5 w-3.5" />
                    )}
                    {isScoring ? "Scoring..." : "Run ATS Score"}
                  </Button>
                  <Link
                    href="/resumes"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    View My Resumes
                  </Link>
                  <Link
                    href={`/jobs?resumeId=${uploadedResume.id}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Match Against a Job
                  </Link>
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={resetSelection}
                disabled={isUploading}
              >
                Reset
              </Button>
              <Button type="submit" disabled={isUploading}>
                {isUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {isUploading ? "Processing..." : "Upload & Extract"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Guidelines Sidebar */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Document Guidelines</CardTitle>
          <CardDescription>Tips for highest extraction accuracy</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs leading-relaxed text-[var(--muted-foreground)]">
          <p>• Export clean, text-selectable PDF or DOCX resumes (avoid image-only scans).</p>
          <p>• Use clear section headings (Summary, Technical Skills, Experience, Projects, Education).</p>
          <p>• Keep resume length concise (1–2 pages) with quantified impact metrics where verified.</p>
          <p>• Uploaded files are encrypted/stored privately and scoped strictly to your account.</p>
        </CardContent>
      </Card>
    </div>
  );
}
