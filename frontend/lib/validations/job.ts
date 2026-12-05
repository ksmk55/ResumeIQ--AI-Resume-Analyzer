import { z } from "zod";

export const jobMatchSchema = z.object({
  resumeId: z.string().min(1, "Select a resume to compare"),
  jobTitle: z
    .string()
    .trim()
    .min(2, "Job title must be at least 2 characters")
    .max(120),
  companyName: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters")
    .max(120),
  requiredSkills: z
    .string()
    .trim()
    .min(2, "Enter at least one required skill (comma-separated)"),
  preferredSkills: z.string().trim().optional(),
  description: z
    .string()
    .trim()
    .min(50, "Paste at least 50 characters of the job description")
    .max(15000, "Job description must be under 15,000 characters"),
});

export type JobMatchInput = z.infer<typeof jobMatchSchema>;

/**
 * Split a comma- or newline-delimited list of skills into normalized unique tags.
 */
export function parseSkillTags(input: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const part of input.split(/[,\n]/)) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(cleaned);
    }
  }

  return tags;
}
