import { formatDateTime } from "@/lib/utils";
import type { AnalysisSummary } from "@/types";

export function buildMarkdownReport(analysis: AnalysisSummary): string {
  const lines: string[] = [
    `# ResumeIQ Analysis Report — ${analysis.title}`,
    "",
    `- **Resume File:** ${analysis.resumeFileName}`,
    `- **Analysis Type:** ${
      analysis.analysisType === "job_match"
        ? "Job Description Match"
        : "Heuristic ATS Audit"
    }`,
    ...(analysis.jobTitle && analysis.companyName
      ? [`- **Target Role:** ${analysis.jobTitle} at ${analysis.companyName}`]
      : []),
    `- **Overall Score:** ${analysis.overallScore}/100 _(Application-specific heuristic score — not a certified ATS guarantee)_`,
    ...(typeof analysis.cosineSimilarity === "number"
      ? [`- **TF-IDF Cosine Similarity:** ${Math.round(analysis.cosineSimilarity * 100)}%`]
      : []),
    `- **Generated:** ${formatDateTime(analysis.createdAt)} UTC`,
    "",
    "## Score Breakdown",
    ...analysis.scoreBreakdown.map(
      (item) => `- **${item.label}:** ${item.score}/${item.maxScore} — ${item.rationale}`
    ),
    "",
    "## Skills Coverage",
    `- **Matched Skills:** ${analysis.matchedSkills.length ? analysis.matchedSkills.join(", ") : "None recorded"}`,
    ...(analysis.partiallyMatchedSkills.length > 0
      ? [
          `- **Partially Matched / Adjacent Skills:** ${analysis.partiallyMatchedSkills.join(", ")}`,
        ]
      : []),
    `- **Missing Skills:** ${analysis.missingSkills.length ? analysis.missingSkills.join(", ") : "None"}`,
    "",
  ];

  if (analysis.extractedKeywords.length > 0 || analysis.missingKeywords.length > 0) {
    lines.push("## Keyword Analysis");
    lines.push(
      `- **Matched Keywords:** ${analysis.extractedKeywords.length ? analysis.extractedKeywords.join(", ") : "None recorded"}`
    );
    if (analysis.missingKeywords.length > 0) {
      lines.push(`- **Missing Keywords:** ${analysis.missingKeywords.join(", ")}`);
    }
    lines.push("");
  }

  if (analysis.experienceAlignment || analysis.educationAlignment) {
    lines.push("## Role & Academic Alignment");
    if (analysis.experienceAlignment) {
      lines.push(
        `- **Experience Alignment:** ${analysis.experienceAlignment.score}% — ${analysis.experienceAlignment.summary}`
      );
    }
    if (analysis.educationAlignment) {
      lines.push(
        `- **Education Alignment:** ${analysis.educationAlignment.score}% — ${analysis.educationAlignment.summary}`
      );
    }
    lines.push("");
  }

  lines.push("## Strengths");
  if (analysis.strengths.length > 0) {
    lines.push(...analysis.strengths.map((s) => `- ${s}`));
  } else {
    lines.push("- No specific strengths highlighted.");
  }
  lines.push("");

  const gapsAndWeaknesses = [
    ...analysis.missingInformation,
    ...analysis.weaknesses,
  ];
  if (gapsAndWeaknesses.length > 0) {
    lines.push("## Missing Information & Weaknesses");
    lines.push(...gapsAndWeaknesses.map((item) => `- ${item}`));
    lines.push("");
  }

  if (analysis.recommendations.length > 0) {
    lines.push("## Recommendations (Original -> Improved)");
    lines.push(
      ...analysis.recommendations.flatMap((rec) => [
        `### ${rec.section} (${rec.priority.toUpperCase()} priority)`,
        `- **Original:** ${rec.original}`,
        `- **Improved:** ${rec.improved}`,
        `- **Why:** ${rec.reason}`,
        "",
      ])
    );
  }

  if (analysis.skillGaps.length > 0) {
    lines.push("## Skill Gaps & Practice Plan");
    lines.push(
      ...analysis.skillGaps.flatMap((gap) => [
        `### ${gap.skill} (${gap.priority.toUpperCase()})`,
        ...(gap.transferableFrom
          ? [`- **Transferable Foundation:** ${gap.transferableFrom}`]
          : []),
        `- **Learning Topics:** ${gap.learningTopics.join("; ")}`,
        `- **Practical Project:** ${gap.practicalProject}`,
        "",
      ])
    );
  }

  return lines.join("\n");
}
