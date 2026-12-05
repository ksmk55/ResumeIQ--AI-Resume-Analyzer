import { z } from "zod";

export const ATS_HEURISTIC_DISCLAIMER =
  "Application-specific heuristic score across structure, keywords, and formatting — not a certified employer ATS score or guarantee.";

export const runAtsAnalysisSchema = z.object({
  resumeId: z.string().trim().min(1, "Please select a resume to analyze"),
  title: z
    .string()
    .trim()
    .min(2, "Analysis title must be at least 2 characters")
    .max(180, "Analysis title cannot exceed 180 characters")
    .optional(),
  targetRole: z
    .string()
    .trim()
    .max(120, "Target role must be 120 characters or less")
    .optional(),
});

export type RunAtsAnalysisInput = z.infer<typeof runAtsAnalysisSchema>;

export const generateRecommendationsSchema = z.object({
  analysisId: z.string().trim().min(1, "analysisId is required"),
});

export type GenerateRecommendationsInput = z.infer<
  typeof generateRecommendationsSchema
>;
