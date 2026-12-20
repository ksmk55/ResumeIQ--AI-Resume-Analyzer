"use client";

import { useId, useState } from "react";
import { ArrowRight, CheckCircle2, ChevronDown, Sparkles, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PREVIEW_ANALYSES } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import type { AnalysisSummary } from "@/types";

export function AnalysisPreviewShowcase({
  analysis,
}: {
  analysis?: AnalysisSummary;
}) {
  const sampleAnalysis = analysis ?? PREVIEW_ANALYSES[0];

  return (
    <Card className="overflow-hidden border-[var(--border)] shadow-lg">
      <CardHeader className="border-b border-[var(--border)] bg-[var(--muted)]/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="default">Interactive Preview</Badge>
              <span className="text-xs text-[var(--muted-foreground)]">
                Sample Output · {sampleAnalysis.resumeFileName}
              </span>
            </div>
            <CardTitle className="mt-2 text-lg">
              {sampleAnalysis.jobTitle} — {sampleAnalysis.companyName}
            </CardTitle>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2.5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                Heuristic Score
              </p>
              <p className="text-2xl font-bold text-[var(--primary)]">
                {sampleAnalysis.overallScore}
                <span className="text-sm font-normal text-[var(--muted-foreground)]">
                  /100
                </span>
              </p>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        <Tabs defaultValue="breakdown">
          <TabsList>
            <TabsTrigger value="breakdown">Score Breakdown</TabsTrigger>
            <TabsTrigger value="skills">Skill Match & Gaps</TabsTrigger>
            <TabsTrigger value="rewrites">AI Side-by-Side Diff</TabsTrigger>
          </TabsList>

          <TabsContent value="breakdown" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {sampleAnalysis.scoreBreakdown.slice(0, 6).map((item) => (
                <div
                  key={item.category}
                  className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/30 p-3.5"
                >
                  <div className="flex items-center justify-between text-sm font-medium">
                    <span>{item.label}</span>
                    <span>
                      {item.score}/{item.maxScore}
                    </span>
                  </div>
                  <Progress
                    value={item.score}
                    max={item.maxScore}
                    className="mt-2 h-2"
                  />
                  <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                    {item.rationale}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              Transparent heuristic score weighted across structure, completeness,
              keywords, skills, experience, education, formatting, and readability.
            </p>
          </TabsContent>

          <TabsContent value="skills" className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border)] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Matched Skills ({sampleAnalysis.matchedSkills.length})
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {sampleAnalysis.matchedSkills.map((skill, idx) => (
                  <Badge key={`${skill}-${idx}`} variant="success">
                    {skill}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-400">
                <XCircle className="h-4 w-4" />
                Missing Skills ({sampleAnalysis.missingSkills.length})
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {sampleAnalysis.missingSkills.map((skill, idx) => (
                  <Badge key={`${skill}-${idx}`} variant="warning">
                    {skill}
                  </Badge>
                ))}
              </div>
              <p className="mt-3 text-xs text-[var(--muted-foreground)]">
                Each missing skill includes tailored learning topics and a practical
                portfolio project recommendation.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="rewrites" className="space-y-4">
            {sampleAnalysis.recommendations.slice(0, 2).map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-[var(--border)] p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                    {rec.section}
                  </span>
                  <Badge variant={rec.priority === "high" ? "warning" : "secondary"}>
                    {rec.priority} priority
                  </Badge>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
                      Original
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
                      {rec.original}
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                      AI-Improved (Fact-Preserving)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed">
                      {rec.improved}
                    </p>
                  </div>
                </div>
                <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                  <ArrowRight className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                  {rec.reason}
                </p>
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

const faqItems = [
  {
    q: "Is the ResumeIQ compatibility score an official employer ATS guarantee?",
    a: "No. ResumeIQ computes a transparent, application-specific heuristic score across structure, completeness, keyword coverage, TF-IDF similarity, and readability so you can spot clear gaps before applying.",
  },
  {
    q: "Will the AI invent skills, employers, or metrics I don't have?",
    a: "Never. ResumeIQ enforces strict fact-preserving prompt constraints: recommendations rewrite and sharpen phrasing using only information present in your uploaded resume.",
  },
  {
    q: "Which resume file formats and sizes are supported?",
    a: "You can upload PDF (.pdf) and Microsoft Word (.docx) documents up to 5 MB. Files are validated by both extension and MIME signature before text extraction.",
  },
  {
    q: "How is my resume data stored and protected?",
    a: "Uploaded documents are stored privately and scoped strictly to your authenticated user ID. Resume content is treated as untrusted input to defend against prompt-injection attempts.",
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const baseId = useId();

  return (
    <div className="space-y-3">
      {faqItems.map((item, index) => {
        const isOpen = openIndex === index;
        const panelId = `${baseId}-faq-${index}`;
        return (
          <div
            key={item.q}
            className="rounded-2xl border border-[var(--border)] bg-[var(--card)] transition-colors"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : index)}
              aria-expanded={isOpen}
              aria-controls={panelId}
              className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:text-base"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-[var(--muted-foreground)] transition-transform duration-200",
                  isOpen && "rotate-180"
                )}
              />
            </button>
            {isOpen ? (
              <div
                id={panelId}
                className="border-t border-[var(--border)] px-5 py-4 text-sm leading-relaxed text-[var(--muted-foreground)]"
              >
                {item.a}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
