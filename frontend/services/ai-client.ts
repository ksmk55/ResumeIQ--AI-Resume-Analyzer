import { z } from "zod";
import { AppError } from "@/lib/db/ownership";
import { getServerEnv } from "@/lib/env";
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

function buildAiHeaders(extra?: Record<string, string>): Record<string, string> {
  const env = getServerEnv();
  return {
    ...(extra ?? {}),
    ...(env.AI_SERVICE_API_KEY ? { "X-API-Key": env.AI_SERVICE_API_KEY } : {}),
  };
}

async function callAiService(
  path: string,
  init: RequestInit
): Promise<Response> {
  const env = getServerEnv();
  const baseUrl = env.AI_SERVICE_URL.replace(/\/$/, "");

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new AiServiceError(
      "AI NLP microservice is unreachable. Ensure FastAPI is running.",
      503
    );
  }

  if (!response.ok) {
    let detail = "AI service request failed.";
    try {
      const errorBody = (await response.json()) as { detail?: string };
      if (errorBody.detail) detail = errorBody.detail;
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

  const rawJson: unknown = await response.json();
  const validated = documentParseResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new AiServiceError("AI service returned an invalid parse response.", 502);
  }

  return {
    fileName: validated.data.file_name,
    fileType: validated.data.file_type,
    fileSizeBytes: validated.data.file_size_bytes,
    pageCount: validated.data.page_count,
    charCount: validated.data.char_count,
    wordCount: validated.data.word_count,
    extractedText: validated.data.extracted_text,
    parsedData: mapSnakeParsedResume(validated.data.parsed_data),
    keywords: validated.data.keywords,
    securityWarnings: validated.data.security_warnings,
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

  const rawJson: unknown = await response.json();
  const validated = parseTextResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new AiServiceError("AI service returned an invalid NLP parse response.", 502);
  }

  return {
    parsedData: mapSnakeParsedResume(validated.data.parsed_data),
    keywords: validated.data.keywords,
    securityWarnings: validated.data.security_warnings,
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

  const rawJson: unknown = await response.json();
  const validated = extractSkillsResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new AiServiceError(
      "AI service returned an invalid skill extraction payload.",
      502
    );
  }

  return {
    technicalSkills: validated.data.technical_skills,
    softSkills: validated.data.soft_skills,
    keywords: validated.data.keywords,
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
}): Promise<AtsAnalysisAiResult> {
  const response = await callAiService("/analyze-ats", {
    method: "POST",
    headers: buildAiHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      extracted_text: options.extractedText,
      file_type: options.fileType ?? "pdf",
      page_count: options.pageCount ?? 1,
      ...(options.targetRole ? { target_role: options.targetRole } : {}),
    }),
  });

  const rawJson: unknown = await response.json();
  const validated = atsAnalyzeResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new AiServiceError(
      "AI service returned an invalid ATS analysis payload.",
      502
    );
  }

  return {
    overallScore: validated.data.overall_score,
    disclaimer: validated.data.disclaimer,
    scoreBreakdown: mapBreakdownItems(validated.data.score_breakdown),
    parsedData: mapSnakeParsedResume(validated.data.parsed_data),
    matchedSkills: validated.data.matched_skills,
    extractedKeywords: validated.data.extracted_keywords,
    strengths: validated.data.strengths,
    weaknesses: validated.data.weaknesses,
    missingInformation: validated.data.missing_information,
    recommendations: mapRecommendationItems(validated.data.recommendations),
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
    }),
  });

  const rawJson: unknown = await response.json();
  const validated = jobMatchResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new AiServiceError(
      "AI service returned an invalid job match payload.",
      502
    );
  }

  return {
    overallScore: validated.data.overall_score,
    cosineSimilarity: validated.data.cosine_similarity,
    disclaimer: validated.data.disclaimer,
    scoreBreakdown: mapBreakdownItems(validated.data.score_breakdown),
    parsedData: mapSnakeParsedResume(validated.data.parsed_data),
    matchedSkills: validated.data.matched_skills,
    partiallyMatchedSkills: validated.data.partially_matched_skills,
    missingSkills: validated.data.missing_skills,
    extractedKeywords: validated.data.extracted_keywords,
    missingKeywords: validated.data.missing_keywords,
    experienceAlignment: validated.data.experience_alignment,
    educationAlignment: validated.data.education_alignment,
    strengths: validated.data.strengths,
    weaknesses: validated.data.weaknesses,
    missingInformation: validated.data.missing_information,
    skillGaps: mapSkillGapItems(validated.data.skill_gaps),
    recommendations: mapRecommendationItems(validated.data.recommendations),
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
}): Promise<AiRecommendationsResult> {
  const response = await callAiService("/generate-recommendations", {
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
    }),
  });

  const rawJson: unknown = await response.json();
  const validated = recommendationsResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new AiServiceError(
      "AI service returned an invalid recommendations payload.",
      502
    );
  }

  return {
    provider: validated.data.provider,
    model: validated.data.model,
    recommendations: mapRecommendationItems(validated.data.recommendations),
    skillGaps: mapSkillGapItems(validated.data.skill_gaps),
    strengths: validated.data.strengths,
    securityWarnings: validated.data.security_warnings,
  };
}
