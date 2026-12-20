"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Briefcase,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FolderGit2,
  Globe,
  GraduationCap,
  Info,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormattedDate } from "@/components/ui/formatted-date";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buildMarkdownReport } from "@/lib/reports";
import type { AnalysisSummary, ApiResponse } from "@/types";

const LazyAtsBreakdownChart = dynamic(
  () =>
    import("@/components/analysis/ats-breakdown-chart").then(
      (mod) => mod.AtsBreakdownChart
    ),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[260px] w-full" />,
  }
);

function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

export function AnalysisReportView({
  analysis: initialAnalysis,
}: {
  analysis: AnalysisSummary;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [enhancedState, setEnhancedState] = useState<{
    id: string;
    value: AnalysisSummary;
    providerLabel?: string;
  } | null>(null);
  const [enhancing, setEnhancing] = useState(false);

  const analysis =
    enhancedState && enhancedState.id === initialAnalysis.id
      ? enhancedState.value
      : initialAnalysis;
  const activeProviderLabel =
    enhancedState && enhancedState.id === initialAnalysis.id
      ? (enhancedState.providerLabel ?? null)
      : null;

  const allowAiEnhance = !analysis.id.startsWith("anl_");
  const { parsedData } = analysis;

  const handleEnhanceWithAi = async () => {
    setEnhancing(true);
    try {
      const response = await fetch("/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId: analysis.id }),
      });

      const json = (await response.json()) as ApiResponse<{
        analysis: AnalysisSummary;
        provider: "openai" | "gemini" | "heuristic";
        model: string;
      }>;

      if (!response.ok || !json.success || !json.data?.analysis) {
        throw new Error(json.error?.message ?? "AI recommendation generation failed.");
      }

      setEnhancedState({
        id: initialAnalysis.id,
        value: json.data.analysis,
        providerLabel: `${json.data.provider} · ${json.data.model}`,
      });
      toast({
        variant: "success",
        title: "AI recommendations generated",
        description: `Refreshed suggestions via ${json.data.provider} (${json.data.model}).`,
      });
      router.refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "AI enhancement failed",
        description:
          err instanceof Error
            ? err.message
            : "Could not generate AI recommendations.",
      });
    } finally {
      setEnhancing(false);
    }
  };

  const handleDownloadReport = () => {
    const markdown = buildMarkdownReport(analysis);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${analysis.id}-resumeiq-report.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    toast({
      variant: "success",
      title: "Report downloaded",
      description: "Saved Markdown analysis report to your downloads folder.",
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-6 p-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={analysis.analysisType === "job_match" ? "default" : "secondary"}
              >
                {analysis.analysisType === "job_match"
                  ? "Job Description Match"
                  : "ATS Heuristic Audit"}
              </Badge>
              {activeProviderLabel ? (
                <Badge variant="success">AI: {activeProviderLabel}</Badge>
              ) : null}
              <span className="text-xs text-[var(--muted-foreground)]">
                {analysis.resumeFileName} · <FormattedDate value={analysis.createdAt} />
              </span>
            </div>
            <h2 className="text-xl font-bold sm:text-2xl">{analysis.title}</h2>
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-xs text-[var(--muted-foreground)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                {analysis.disclaimer ??
                  "Application-specific heuristic score across structure, keywords, and formatting — not a certified employer ATS score or guarantee."}
              </span>
            </div>
            {analysis.securityWarnings && analysis.securityWarnings.length > 0 ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
              >
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div>
                  <span className="font-semibold">Security note: </span>
                  {analysis.securityWarnings.join(" · ")}
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--muted)]/50 px-5 py-3 text-center">
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                Overall Score
              </p>
              <p className="mt-1 text-4xl font-extrabold text-[var(--primary)]">
                {analysis.overallScore}
                <span className="text-base font-normal text-[var(--muted-foreground)]">
                  /100
                </span>
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2">
              {allowAiEnhance ? (
                <Button
                  size="sm"
                  disabled={enhancing}
                  onClick={() => void handleEnhanceWithAi()}
                >
                  {enhancing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {enhancing ? "Generating Insights..." : "Enhance with AI"}
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={handleDownloadReport}>
                <Download className="h-3.5 w-3.5" />
                Download Report (.md)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" />
                Print / PDF
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {analysis.analysisType === "job_match" ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Job Alignment Summary</CardTitle>
                <CardDescription>
                  {[analysis.jobTitle, analysis.companyName].filter(Boolean).join(" · ") ||
                    "Job Description Benchmark"}
                </CardDescription>
              </div>
              {typeof analysis.cosineSimilarity === "number" ? (
                <Badge variant="outline">
                  TF-IDF Cosine: {(analysis.cosineSimilarity * 100).toFixed(1)}%
                </Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Matched Skills ({analysis.matchedSkills.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analysis.matchedSkills.length > 0 ? (
                  analysis.matchedSkills.map((skill, idx) => (
                    <Badge key={`${skill}-${idx}`} variant="success">
                      {skill}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">None</span>
                )}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Partially Matched ({analysis.partiallyMatchedSkills.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analysis.partiallyMatchedSkills.length > 0 ? (
                  analysis.partiallyMatchedSkills.map((skill, idx) => (
                    <Badge key={`${skill}-${idx}`} variant="warning">
                      {skill}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">None</span>
                )}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                Missing Skills ({analysis.missingSkills.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {analysis.missingSkills.length > 0 ? (
                  analysis.missingSkills.map((skill, idx) => (
                    <Badge key={`${skill}-${idx}`} variant="destructive">
                      {skill}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-[var(--muted-foreground)]">None</span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Score Breakdown + Chart */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Transparent Score Breakdown</CardTitle>
            <CardDescription>
              Contribution of each weighted evaluation category
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {analysis.scoreBreakdown.map((item) => (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{item.label}</span>
                  <span className="font-semibold">
                    {item.score}/{item.maxScore}
                  </span>
                </div>
                <Progress value={item.score} max={item.maxScore} />
                <p className="text-xs text-[var(--muted-foreground)]">
                  {item.rationale}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Category Performance Chart</CardTitle>
              <CardDescription>
                Percentage achieved per evaluation dimension
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LazyAtsBreakdownChart items={analysis.scoreBreakdown} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Strengths & Missing Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Identified Strengths
                </h4>
                <ul className="mt-2 space-y-1.5 text-sm text-[var(--muted-foreground)]">
                  {analysis.strengths.map((item, idx) => (
                    <li key={`${item}-${idx}`} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-[var(--border)] pt-3">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                  Missing Information & Gaps
                </h4>
                <ul className="mt-2 space-y-1.5 text-sm text-[var(--muted-foreground)]">
                  {analysis.missingInformation.length === 0 &&
                  analysis.weaknesses.length === 0 ? (
                    <li>No critical missing fields or formatting gaps detected.</li>
                  ) : (
                    [...analysis.missingInformation, ...analysis.weaknesses].map(
                      (item, idx) => (
                        <li key={`${item}-${idx}`} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                          <span>{item}</span>
                        </li>
                      )
                    )
                  )}
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Tabbed Profile + Recommendations + Skill Gaps */}
      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Extracted Profile</TabsTrigger>
          <TabsTrigger value="recommendations">
            AI Recommendations ({analysis.recommendations.length})
          </TabsTrigger>
          <TabsTrigger value="gaps">
            Skill Gaps ({analysis.skillGaps.length})
          </TabsTrigger>
        </TabsList>

        {/* Extracted Profile Tab */}
        <TabsContent value="profile" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <User className="h-4 w-4 text-[var(--primary)]" />
                  Personal Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm">
                <p className="font-semibold">
                  {parsedData.fullName ?? "Not detected"}
                </p>
                <p className="flex items-center gap-2 text-[var(--muted-foreground)]">
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>{parsedData.email ?? "Not provided"}</span>
                </p>
                <p className="flex items-center gap-2 text-[var(--muted-foreground)]">
                  <Phone className="h-3.5 w-3.5 shrink-0" />
                  <span>{parsedData.phone ?? "Not provided"}</span>
                </p>
                <p className="flex items-center gap-2 text-[var(--muted-foreground)]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{parsedData.location ?? "Not provided"}</span>
                </p>
                {isSafeHttpUrl(parsedData.linkedinUrl) ? (
                  <a
                    href={parsedData.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-[var(--primary)] hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{parsedData.linkedinUrl}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : null}
                {isSafeHttpUrl(parsedData.githubUrl) ? (
                  <a
                    href={parsedData.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-[var(--primary)] hover:underline"
                  >
                    <Code2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{parsedData.githubUrl}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : null}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Professional Summary & Skills</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Summary
                  </h4>
                  <p className="mt-1.5 text-sm leading-relaxed">
                    {parsedData.summary ?? "No professional summary detected."}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Technical Skills ({parsedData.technicalSkills.length})
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {parsedData.technicalSkills.length > 0 ? (
                      parsedData.technicalSkills.map((skill, idx) => (
                        <Badge key={`${skill}-${idx}`} variant="default">
                          {skill}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--muted-foreground)]">
                        None detected
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Soft Skills ({parsedData.softSkills.length})
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {parsedData.softSkills.length > 0 ? (
                      parsedData.softSkills.map((skill, idx) => (
                        <Badge key={`${skill}-${idx}`} variant="secondary">
                          {skill}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--muted-foreground)]">
                        None detected
                      </span>
                    )}
                  </div>
                </div>

                {analysis.extractedKeywords.length > 0 ? (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Top Extracted Keywords ({analysis.extractedKeywords.length})
                    </h4>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {analysis.extractedKeywords.slice(0, 14).map((kw, idx) => (
                        <Badge key={`${kw}-${idx}`} variant="outline">
                          {kw}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {/* Work Experience */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Briefcase className="h-4 w-4 text-[var(--primary)]" />
                Work Experience
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {parsedData.experience.length === 0 ? (
                <p className="text-sm text-[var(--muted-foreground)]">
                  No structured work experience entries detected.
                </p>
              ) : (
                parsedData.experience.map((exp, idx) => (
                  <div
                    key={`${exp.company}-${idx}`}
                    className="rounded-xl border border-[var(--border)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold">{exp.title}</h4>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {exp.company}
                        </p>
                      </div>
                      <Badge variant="outline">
                        {exp.startDate ?? ""} — {exp.endDate ?? ""}
                      </Badge>
                    </div>
                    <ul className="mt-3 space-y-1.5 text-sm text-[var(--muted-foreground)]">
                      {exp.highlights.map((bullet, bIdx) => (
                        <li key={`${bullet}-${bIdx}`} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Projects, Education & Certifications */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FolderGit2 className="h-4 w-4 text-[var(--primary)]" />
                  Projects
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {parsedData.projects.length === 0 ? (
                  <p className="text-sm text-[var(--muted-foreground)]">
                    No dedicated projects section detected.
                  </p>
                ) : (
                  parsedData.projects.map((proj, pIdx) => (
                    <div
                      key={`${proj.name}-${pIdx}`}
                      className="rounded-xl border border-[var(--border)] p-3.5"
                    >
                      <h4 className="text-sm font-semibold">{proj.name}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
                        {proj.description}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {proj.technologies.map((tech, tIdx) => (
                          <Badge key={`${tech}-${tIdx}`} variant="secondary">
                            {tech}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <GraduationCap className="h-4 w-4 text-[var(--primary)]" />
                    Education
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {parsedData.education.length === 0 ? (
                    <p className="text-sm text-[var(--muted-foreground)]">
                      No structured education history detected.
                    </p>
                  ) : (
                    parsedData.education.map((edu, idx) => (
                      <div
                        key={`${edu.institution}-${idx}`}
                        className="rounded-xl border border-[var(--border)] p-3.5"
                      >
                        <h4 className="text-sm font-semibold">
                          {edu.degree}
                          {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ""}
                        </h4>
                        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                          {edu.institution} · {edu.startDate} – {edu.endDate}
                        </p>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Award className="h-4 w-4 text-[var(--primary)]" />
                    Certifications
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {parsedData.certifications.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {parsedData.certifications.map((cert, cIdx) => (
                        <Badge key={`${cert}-${cIdx}`} variant="success">
                          {cert}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--muted-foreground)]">
                      No certifications listed.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* AI Side-by-Side Improvements Tab */}
        <TabsContent value="recommendations" className="space-y-4">
          {analysis.recommendations.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-[var(--muted-foreground)]">
                No immediate rewrite recommendations were flagged for this report.
              </CardContent>
            </Card>
          ) : (
            analysis.recommendations.map((rec, rIdx) => (
            <Card key={`${rec.id}-${rIdx}`}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                    {rec.section}
                  </CardTitle>
                  <Badge variant={rec.priority === "high" ? "warning" : "secondary"}>
                    {rec.priority} priority
                  </Badge>
                </div>
                <CardDescription>{rec.reason}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
                    Original Content
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
                    {rec.original}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    Improved Content
                  </p>
                  <p className="mt-2 text-sm leading-relaxed">{rec.improved}</p>
                </div>
              </CardContent>
            </Card>
            ))
          )}
        </TabsContent>

        {/* Skill Gaps Tab */}
        <TabsContent value="gaps" className="space-y-4">
          {analysis.skillGaps.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-[var(--muted-foreground)]">
                No missing job-specific skill gaps were flagged in this audit.
              </CardContent>
            </Card>
          ) : (
            analysis.skillGaps.map((gap, gIdx) => (
              <Card key={`${gap.skill}-${gIdx}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{gap.skill}</CardTitle>
                    <Badge
                      variant={gap.priority === "required" ? "destructive" : "warning"}
                    >
                      {gap.priority} skill
                    </Badge>
                  </div>
                  {gap.transferableFrom ? (
                    <CardDescription>
                      Transferable foundation: {gap.transferableFrom}
                    </CardDescription>
                  ) : null}
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Recommended Learning Topics
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {gap.learningTopics.map((topic, lIdx) => (
                        <li key={`${topic}-${lIdx}`} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]" />
                          <span>{topic}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/40 p-3.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Practical Portfolio Project
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed">
                      {gap.practicalProject}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
