import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "@/lib/validations/auth";
import { jobMatchSchema, parseSkillTags } from "@/lib/validations/job";
import { formatFileSize, validateResumeFile } from "@/lib/validations/resume";

describe("Phase 2 Validation Schemas", () => {
  it("validates login and registration rules", () => {
    expect(
      loginSchema.safeParse({ email: "user@example.com", password: "Password1" })
        .success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "bad-email", password: "123" }).success
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        name: "Aarav",
        email: "aarav@example.com",
        password: "Password1",
        confirmPassword: "Password2",
      }).success
    ).toBe(false);
  });

  it("validates resume files by extension, MIME type, and 5 MB limit", () => {
    const validPdf = new File(["%PDF-1.4 content"], "resume.pdf", {
      type: "application/pdf",
    });
    expect(validateResumeFile(validPdf)).toEqual({
      valid: true,
      fileType: "pdf",
    });

    const invalidTxt = new File(["plain text"], "notes.txt", {
      type: "text/plain",
    });
    expect(validateResumeFile(invalidTxt).valid).toBe(false);

    const oversized = new File([new Uint8Array(6 * 1024 * 1024)], "big.pdf", {
      type: "application/pdf",
    });
    expect(validateResumeFile(oversized).valid).toBe(false);
    expect(formatFileSize(1536)).toBe("1.5 KB");
  });

  it("parses deduplicated skill tags and validates job matching inputs", () => {
    expect(parseSkillTags("TypeScript, Next.js, typescript, Python")).toEqual([
      "TypeScript",
      "Next.js",
      "Python",
    ]);

    expect(
      jobMatchSchema.safeParse({
        resumeId: "res_01",
        jobTitle: "Frontend Engineer",
        companyName: "Acme",
        requiredSkills: "React, TypeScript",
        description: "Short",
      }).success
    ).toBe(false);
  });
});
