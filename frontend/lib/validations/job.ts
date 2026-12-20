import { z } from "zod";

/**
 * Split a comma- or newline-delimited list of skills into normalized unique tags.
 */
export function parseSkillTags(input: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const part of input.split(/[,\n]/)) {
    const cleaned = part.trim().slice(0, 60);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(cleaned);
      if (tags.length >= 40) break;
    }
  }

  return tags;
}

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
    .min(1, "Enter at least one required skill (comma-separated)")
    .max(1000, "Required skills list is too long")
    .refine(
      (value) => parseSkillTags(value).length > 0,
      "Enter at least one valid required skill (e.g. Python, C, TypeScript)"
    ),
  preferredSkills: z.string().trim().max(1000).optional(),
  description: z
    .string()
    .trim()
    .min(50, "Paste at least 50 characters of the job description")
    .max(15000, "Job description must be under 15,000 characters"),
});

export type JobMatchInput = z.infer<typeof jobMatchSchema>;
