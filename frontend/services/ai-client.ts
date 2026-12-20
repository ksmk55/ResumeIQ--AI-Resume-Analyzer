import { z } from "zod";
import { AppError, ConfigurationError } from "@/lib/db/ownership";
import { getServerEnv, isPlaceholderSecret } from "@/lib/env";
import type {
  ImprovementRecommendation,
  ParsedResumeData,
  ScoreBreakdownItem,
  SkillGapRecommendation,
} from "@/types";

const snakeParsedResumeSchema = z.object({
  full_name: z.string().nullable().default(null),
  email: z.string().nullable().default(null),
  phone: z.string().nullable().default(null),
  location: z.string().nullable().default(null),
  linkedin_url: z.string().nullable().default(null),
  github_url: z.string().nullable().default(null),
  summary: z.string().nullable().default(null),
  technical_skills: z.array(z.string()).default([]),
  soft_skills: z.array(z.string()).default([]),
  education: z
    .array(
      z.object({
        institution: z.string(),
        degree: z.string(),
        field_of_study: z.string().nullable().optional(),
        start_date: z.string().nullable().optional(),
        end_date: z.string().nullable().optional(),
      })
    )
    .default([]),
  experience: z
    .array(
      z.object({
        company: z.string(),
        title: z.string(),
        start_date: z.string().nullable().optional(),
        end_date: z.string().nullable().optional(),
        highlights: z.array(z.string()).default([]),
      })
    )
    .default([]),
  projects: z
    .array(
      z.object({
        name: z.string(),
        description: z.string(),
        technologies: z.array(z.string()).default([]),
      })
    )
    .default([]),
  certifications: z.array(z.string()).default([]),
});

const documentParseResponseSchema = z.object({
  file_name: z.string(),
  file_type: z.enum(["pdf", "docx"]),
  file_size_bytes: z.number(),
  page_count: z.number(),
  char_count: z.number(),
  word_count: z.number(),
  extracted_text: z.string(),
  parsed_data: snakeParsedResumeSchema,
  keywords: z.array(z.string()).default([]),
  security_warnings: z.array(z.string()).default([]),
});

const parseTextResponseSchema = z.object({
  parsed_data: snakeParsedResumeSchema,
  keywords: z.array(z.string()).default([]),
  security_warnings: z.array(z.string()).default([]),
});

const extractSkillsResponseSchema = z.object({
  technical_skills: z.array(z.string()).default([]),
  soft_skills: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
});

const atsScoreBreakdownItemSchema = z.object({
  category: z.enum([
    "structure",
    "completeness",
    "keywords",
    "skills",
    "experience",
    "education",
    "formatting",
    "readability",
  ]),
  label: z.string(),
  score: z.number().min(0),
  max_score: z.number().min(1),
  rationale: z.string(),
});

const atsRecommendationItemSchema = z.object({
  section: z.enum([
    "Summary",
    "Technical Skills",
    "Work Experience",
    "Projects",
    "Achievement Statements",
    "Keywords",
    "Grammar & Clarity",
  ]),
  priority: z.enum(["high", "medium", "low"]),
  original: z.string(),
  improved: z.string(),
  reason: z.string(),
});

const atsAnalyzeResponseSchema = z.object({
  overall_score: z.number().min(0).max(100),
  disclaimer: z.string(),
  score_breakdown: z.array(atsScoreBreakdownItemSchema),
  parsed_data: snakeParsedResumeSchema,
  matched_skills: z.array(z.string()).default([]),
  extracted_keywords: z.array(z.string()).default([]),
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  missing_information: z.array(z.string()).default([]),
  security_warnings: z.array(z.string()).default([]),
  recommendations: z.array(atsRecommendationItemSchema).default([]),
});

export interface AtsAnalysisAiResult {
  overallScore: number;
  disclaimer: string;
  scoreBreakdown: ScoreBreakdownItem[];
  parsedData: ParsedResumeData;
  matchedSkills: string[];
  extractedKeywords: string[];
  strengths: string[];
  weaknesses: string[];
  missingInformation: string[];
  securityWarnings?: string[];
  recommendations: ImprovementRecommendation[];
}

const alignmentSchema = z.object({
  score: z.number().min(0).max(100),
  summary: z.string(),
});

const skillGapSchema = z.object({
  skill: z.string(),
  priority: z.enum(["required", "preferred"]),
  transferable_from: z.string().nullable().optional(),
  learning_topics: z.array(z.string()).default([]),
  practical_project: z.string(),
});

const jobMatchResponseSchema = z.object({
  overall_score: z.number().min(0).max(100),
  cosine_similarity: z.number().min(0).max(1),
  disclaimer: z.string(),
  score_breakdown: z.array(atsScoreBreakdownItemSchema),
  parsed_data: snakeParsedResumeSchema,
  matched_skills: z.array(z.string()).default([]),
  partially_matched_skills: z.array(z.string()).default([]),
  missing_skills: z.array(z.string()).default([]),
  extracted_keywords: z.array(z.string()).default([]),
  missing_keywords: z.array(z.string()).default([]),
  experience_alignment: alignmentSchema,
  education_alignment: alignmentSchema,
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  missing_information: z.array(z.string()).default([]),
  security_warnings: z.array(z.string()).default([]),
  skill_gaps: z.array(skillGapSchema).default([]),
  recommendations: z.array(atsRecommendationItemSchema).default([]),
});

export interface JobMatchAiResult extends AtsAnalysisAiResult {
  cosineSimilarity: number;
  partiallyMatchedSkills: string[];
  missingSkills: string[];
  missingKeywords: string[];
  experienceAlignment: { score: number; summary: string };
  educationAlignment: { score: number; summary: string };
  skillGaps: SkillGapRecommendation[];
}

function mapBreakdownItems(
  items: z.infer<typeof atsScoreBreakdownItemSchema>[]
): ScoreBreakdownItem[] {
  return items.map((item) => ({
    category: item.category,
    label: item.label,
    score: item.score,
    maxScore: item.max_score,
    rationale: item.rationale,
  }));
}

function mapRecommendationItems(
  items: z.infer<typeof atsRecommendationItemSchema>[]
): ImprovementRecommendation[] {
  return items.map((rec, index) => ({
    id: `rec_${index + 1}`,
    section: rec.section,
    priority: rec.priority,
    original: rec.original,
    improved: rec.improved,
    reason: rec.reason,
  }));
}

function mapSkillGapItems(
  items: z.infer<typeof skillGapSchema>[]
): SkillGapRecommendation[] {
  return items.map((gap) => ({
    skill: gap.skill,
    priority: gap.priority,
    ...(gap.transferable_from ? { transferableFrom: gap.transferable_from } : {}),
    learningTopics: gap.learning_topics,
    practicalProject: gap.practical_project,
  }));
}

const recommendationsResponseSchema = z.object({
  provider: z.enum(["openai", "gemini", "heuristic"]),
  model: z.string(),
  recommendations: z.array(atsRecommendationItemSchema).default([]),
  skill_gaps: z.array(skillGapSchema).default([]),
  strengths: z.array(z.string()).default([]),
  security_warnings: z.array(z.string()).default([]),
});

export interface AiRecommendationsResult {
  provider: "openai" | "gemini" | "heuristic";
  model: string;
  recommendations: ImprovementRecommendation[];
  skillGaps: SkillGapRecommendation[];
  strengths: string[];
  securityWarnings: string[];
}

export interface ParsedDocumentResult {
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeBytes: number;
  pageCount: number;
  charCount: number;
  wordCount: number;
  extractedText: string;
  parsedData: ParsedResumeData;
  keywords: string[];
  securityWarnings: string[];
}

export class AiServiceError extends AppError {
  constructor(message: string, statusCode = 502) {
    super(message, statusCode, "AI_SERVICE_ERROR");
  }
}

export function mapSnakeParsedResume(
  raw: z.infer<typeof snakeParsedResumeSchema>
): ParsedResumeData {
  return {
    fullName: raw.full_name,
    email: raw.email,
    phone: raw.phone,
    location: raw.location,
    linkedinUrl: raw.linkedin_url,
    githubUrl: raw.github_url,
    summary: raw.summary,
    technicalSkills: raw.technical_skills,
    softSkills: raw.soft_skills,
    education: raw.education.map((edu) => ({
      institution: edu.institution,
      degree: edu.degree,
      fieldOfStudy: edu.field_of_study ?? undefined,
      startDate: edu.start_date ?? undefined,
      endDate: edu.end_date ?? undefined,
    })),
    experience: raw.experience.map((exp) => ({
      company: exp.company,
      title: exp.title,
      startDate: exp.start_date ?? undefined,
      endDate: exp.end_date ?? undefined,
      highlights: exp.highlights,
    })),
    projects: raw.projects.map((proj) => ({
      name: proj.name,
      description: proj.description,
      technologies: proj.technologies,
    })),
    certifications: raw.certifications,
  };
}

export function toSnakeParsedResume(data: ParsedResumeData) {
  return {
    full_name: data.fullName,
    email: data.email,
    phone: data.phone,
    location: data.location,
    linkedin_url: data.linkedinUrl,
    github_url: data.githubUrl,
    summary: data.summary,
    technical_skills: data.technicalSkills,
    soft_skills: data.softSkills,
    education: data.education.map((edu) => ({
      institution: edu.institution,
      degree: edu.degree,
      field_of_study: edu.fieldOfStudy ?? null,
      start_date: edu.startDate ?? null,
      end_date: edu.endDate ?? null,
    })),
    experience: data.experience.map((exp) => ({
      company: exp.company,
      title: exp.title,
      start_date: exp.startDate ?? null,
      end_date: exp.endDate ?? null,
      highlights: exp.highlights,
    })),
    projects: data.projects.map((proj) => ({
      name: proj.name,
      description: proj.description,
      technologies: proj.technologies,
    })),
    certifications: data.certifications,
  };
}

function buildAiHeaders(extra?: Record<string, string>): Record<string, string> {
  const env = getServerEnv();
  if (env.NODE_ENV === "production" && isPlaceholderSecret(env.AI_SERVICE_API_KEY)) {
    throw new ConfigurationError(
      "AI_SERVICE_API_KEY must be configured with a non-placeholder secret in production."
    );
  }
  return {
    ...(extra ?? {}),
    ...(env.AI_SERVICE_API_KEY ? { "X-API-Key": env.AI_SERVICE_API_KEY } : {}),
  };
}

function extractFastApiErrorDetail(rawDetail: unknown): string | null {
  if (typeof rawDetail === "string" && rawDetail.trim()) {
    return rawDetail.trim();
  }
  if (Array.isArray(rawDetail)) {
    const messages = rawDetail
      .map((item) => {
        if (typeof item === "string") return item;
        if (typeof item === "object" && item !== null && "msg" in item) {
          const typed = item as { loc?: unknown[]; msg?: string };
          const field = Array.isArray(typed.loc)
            ? String(typed.loc[typed.loc.length - 1] ?? "")
            : "";
          return field && typed.msg ? `${field}: ${typed.msg}` : typed.msg ?? "";
        }
        return "";
      })
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.slice(0, 3).join("; ");
    }
  }
  return null;
}

async function callAiService(
  path: string,
  init: RequestInit,
  timeoutMs = 25000
): Promise<Response> {
  const env = getServerEnv();
  const baseUrl = env.AI_SERVICE_URL.replace(/\/$/, "");

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      throw new AiServiceError(
        "AI NLP microservice timed out while processing the request.",
        504
      );
    }
    throw new AiServiceError(
      "AI NLP microservice is unreachable. Ensure FastAPI is running.",
      503
    );
  }

  if (!response.ok) {
    let detail = "AI service request failed.";
    try {
      const errorBody = (await response.json()) as { detail?: unknown };
      const parsedDetail = extractFastApiErrorDetail(errorBody.detail);
      if (parsedDetail) detail = parsedDetail;
    } catch {
      // preserve default error detail
    }
    throw new AiServiceError(
      detail,
      response.status >= 400 && response.status < 500 ? response.status : 502
    );
  }

  return response;
}

async function parseAiJsonResponse<TSchema extends z.ZodTypeAny>(
  response: Response,
  schema: TSchema,
  invalidMessage: string
): Promise<z.infer<TSchema>> {
  let rawJson: unknown;
  try {
    rawJson = await response.json();
  } catch {
    throw new AiServiceError(invalidMessage, 502);
  }

  const validated = schema.safeParse(rawJson);
  if (!validated.success) {
    throw new AiServiceError(invalidMessage, 502);
  }
  return validated.data;
}

/**
 * Send validated PDF/DOCX bytes to Python FastAPI for extraction + NLP parsing.
 */
export async function parseResumeDocumentViaAiService(options: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<ParsedDocumentResult> {
  const formData = new FormData();
  formData.append(
    "file",
    new Blob([new Uint8Array(options.buffer)], { type: options.mimeType }),
    options.fileName
  );

  const response = await callAiService("/parse-resume", {
    method: "POST",
    headers: buildAiHeaders(),
    body: formData,
  });

  const data = await parseAiJsonResponse(
    response,
    documentParseResponseSchema,
    "AI service returned an invalid parse response."
  );

  return {
    fileName: data.file_name,
    fileType: data.file_type,
    fileSizeBytes: data.file_size_bytes,
    pageCount: data.page_count,
    charCount: data.char_count,
    wordCount: data.word_count,
    extractedText: data.extracted_text,
    parsedData: mapSnakeParsedResume(data.parsed_data),
    keywords: data.keywords,
    securityWarnings: data.security_warnings,
  };
}

/**
 * Parse cleaned resume text into structured ParsedResumeData via FastAPI NLP.
 */
export async function parseResumeTextViaAiService(text: string): Promise<{
  parsedData: ParsedResumeData;
  keywords: string[];
  securityWarnings: string[];
}> {
  const response = await callAiService("/parse-resume-text", {
    method: "POST",
    headers: buildAiHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ text }),
  });

  const data = await parseAiJsonResponse(
    response,
    parseTextResponseSchema,
    "AI service returned an invalid NLP parse response."
  );

  return {
    parsedData: mapSnakeParsedResume(data.parsed_data),
    keywords: data.keywords,
    securityWarnings: data.security_warnings,
  };
}

/**
 * Extract normalized technical skills, soft skills, and TF-IDF keywords from text.
 */
export async function extractSkillsViaAiService(
  text: string,
  topK = 20
): Promise<{
  technicalSkills: string[];
  softSkills: string[];
  keywords: string[];
}> {
  const response = await callAiService("/extract-skills", {
    method: "POST",
    headers: buildAiHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ text, top_k: topK }),
  });

  const data = await parseAiJsonResponse(
    response,
    extractSkillsResponseSchema,
    "AI service returned an invalid skill extraction payload."
  );

  return {
    technicalSkills: data.technical_skills,
    softSkills: data.soft_skills,
    keywords: data.keywords,
  };
}

/**
 * Compute transparent 8-category heuristic ATS compatibility score via FastAPI.
 */
export async function analyzeResumeAtsViaAiService(options: {
  extractedText: string;
  fileType?: "pdf" | "docx";
  pageCount?: number;
  targetRole?: string;
  parsedData?: ParsedResumeData;
}): Promise<AtsAnalysisAiResult> {
  const response = await callAiService("/analyze-ats", {
    method: "POST",
    headers: buildAiHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      extracted_text: options.extractedText,
      file_type: options.fileType ?? "pdf",
      page_count: Math.max(1, options.pageCount ?? 1),
      ...(options.targetRole ? { target_role: options.targetRole } : {}),
      ...(options.parsedData
        ? { parsed_data: toSnakeParsedResume(options.parsedData) }
        : {}),
    }),
  });

  const data = await parseAiJsonResponse(
    response,
    atsAnalyzeResponseSchema,
    "AI service returned an invalid ATS analysis payload."
  );

  return {
    overallScore: data.overall_score,
    disclaimer: data.disclaimer,
    scoreBreakdown: mapBreakdownItems(data.score_breakdown),
    parsedData: mapSnakeParsedResume(data.parsed_data),
    matchedSkills: data.matched_skills,
    extractedKeywords: data.extracted_keywords,
    strengths: data.strengths,
    weaknesses: data.weaknesses,
    missingInformation: data.missing_information,
    securityWarnings: data.security_warnings,
    recommendations: mapRecommendationItems(data.recommendations),
  };
}

/**
 * Compare resume against a job description via Python TF-IDF cosine similarity & NLP.
 */
export async function matchResumeToJobViaAiService(options: {
  extractedText: string;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  requiredSkills: string[];
  preferredSkills: string[];
  parsedData?: ParsedResumeData;
}): Promise<JobMatchAiResult> {
  const response = await callAiService("/match-job", {
    method: "POST",
    headers: buildAiHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      extracted_text: options.extractedText,
      job_title: options.jobTitle,
      company_name: options.companyName,
      job_description: options.jobDescription,
      required_skills: options.requiredSkills,
      preferred_skills: options.preferredSkills,
      ...(options.parsedData
        ? { parsed_data: toSnakeParsedResume(options.parsedData) }
        : {}),
    }),
  });

  const data = await parseAiJsonResponse(
    response,
    jobMatchResponseSchema,
    "AI service returned an invalid job match payload."
  );

  return {
    overallScore: data.overall_score,
    cosineSimilarity: data.cosine_similarity,
    disclaimer: data.disclaimer,
    scoreBreakdown: mapBreakdownItems(data.score_breakdown),
    parsedData: mapSnakeParsedResume(data.parsed_data),
    matchedSkills: data.matched_skills,
    partiallyMatchedSkills: data.partially_matched_skills,
    missingSkills: data.missing_skills,
    extractedKeywords: data.extracted_keywords,
    missingKeywords: data.missing_keywords,
    experienceAlignment: data.experience_alignment,
    educationAlignment: data.education_alignment,
    strengths: data.strengths,
    weaknesses: data.weaknesses,
    missingInformation: data.missing_information,
    securityWarnings: data.security_warnings,
    skillGaps: mapSkillGapItems(data.skill_gaps),
    recommendations: mapRecommendationItems(data.recommendations),
  };
}

/**
 * Generate structured LLM (Gemini / OpenAI) improvement recommendations and skill gap projects.
 */
export async function generateAiRecommendationsViaAiService(options: {
  extractedText: string;
  analysisType: "ats" | "job_match";
  jobTitle?: string;
  companyName?: string;
  jobDescription?: string;
  missingSkills?: string[];
  missingKeywords?: string[];
  weaknesses?: string[];
  parsedData?: ParsedResumeData;
}): Promise<AiRecommendationsResult> {
  const response = await callAiService(
    "/generate-recommendations",
    {
      method: "POST",
      headers: buildAiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        extracted_text: options.extractedText,
        analysis_type: options.analysisType,
        ...(options.jobTitle ? { job_title: options.jobTitle } : {}),
        ...(options.companyName ? { company_name: options.companyName } : {}),
        ...(options.jobDescription ? { job_description: options.jobDescription } : {}),
        missing_skills: options.missingSkills ?? [],
        missing_keywords: options.missingKeywords ?? [],
        weaknesses: options.weaknesses ?? [],
        ...(options.parsedData
          ? { parsed_data: toSnakeParsedResume(options.parsedData) }
          : {}),
      }),
    },
    32000
  );

  const data = await parseAiJsonResponse(
    response,
    recommendationsResponseSchema,
    "AI service returned an invalid recommendations payload."
  );

  return {
    provider: data.provider,
    model: data.model,
    recommendations: mapRecommendationItems(data.recommendations),
    skillGaps: mapSkillGapItems(data.skill_gaps),
    strengths: data.strengths,
    securityWarnings: data.security_warnings,
  };
}
