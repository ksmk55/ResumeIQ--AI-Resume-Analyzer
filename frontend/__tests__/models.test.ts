import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import {
  AnalysisModel,
  JobDescriptionModel,
  ResumeModel,
  UserModel,
} from "@/models";

describe("Phase 3 Mongoose Models", () => {
  it("validates UserModel fields, provider rules, and sanitizes sensitive fields in toJSON", async () => {
    const validCredentialsUser = new UserModel({
      name: "Aarav Sharma",
      email: "AARAV@Example.com",
      passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$salt$hash",
      provider: "credentials",
      resetTokenHash: "secret-reset-hash",
    });

    await expect(validCredentialsUser.validate()).resolves.toBeUndefined();
    expect(validCredentialsUser.email).toBe("aarav@example.com");

    const serialized = validCredentialsUser.toJSON() as unknown as Record<
      string,
      unknown
    >;
    expect(serialized.passwordHash).toBeUndefined();
    expect(serialized.resetTokenHash).toBeUndefined();
    expect(serialized.__v).toBeUndefined();
    expect(UserModel.schema.path("passwordHash").options.select).toBe(false);

    const missingPasswordUser = new UserModel({
      name: "No Password",
      email: "nopass@example.com",
      provider: "credentials",
    });
    await expect(missingPasswordUser.validate()).rejects.toThrow(
      /Password hash is required/i
    );

    const googleUser = new UserModel({
      name: "Google User",
      email: "google@example.com",
      provider: "google",
    });
    await expect(googleUser.validate()).resolves.toBeUndefined();
  });

  it("validates ResumeModel constraints, nested parsedData, select-exclusion, and indexes", async () => {
    const userId = new Types.ObjectId();

    const validResume = new ResumeModel({
      userId,
      title: "Senior Full-Stack Resume",
      fileName: "resume.pdf",
      fileType: "pdf",
      fileSizeBytes: 250_000,
      fileUrl: "cloudinary://private/resumes/abc123",
      extractedText: "Sensitive resume text",
      parsedData: {
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        technicalSkills: ["TypeScript", "Next.js", "Python"],
        softSkills: ["Communication"],
        education: [{ institution: "NIT", degree: "B.Tech" }],
        experience: [
          { company: "CloudScale", title: "Engineer", highlights: ["Built API"] },
        ],
        projects: [
          { name: "ResumeIQ", description: "AI Analyzer", technologies: ["Next.js"] },
        ],
        certifications: ["AWS CCP"],
      },
    });

    await expect(validResume.validate()).resolves.toBeUndefined();
    expect(ResumeModel.schema.path("extractedText").options.select).toBe(false);

    const oversizedResume = new ResumeModel({
      userId,
      title: "Too Big",
      fileName: "big.pdf",
      fileType: "pdf",
      fileSizeBytes: 6 * 1024 * 1024,
      fileUrl: "https://example.com/big.pdf",
    });
    await expect(oversizedResume.validate()).rejects.toThrow(/5 MB limit/i);

    const indexes = ResumeModel.schema.indexes().map(([spec]) => spec);
    expect(indexes).toContainEqual({ userId: 1, createdAt: -1 });
  });

  it("validates JobDescriptionModel fields and indexes", async () => {
    const validJob = new JobDescriptionModel({
      userId: new Types.ObjectId(),
      jobTitle: "Backend Engineer",
      companyName: "Northstar Cloud",
      description:
        "We are hiring a Backend Engineer proficient in Python, FastAPI, MongoDB, and Docker.",
      requiredSkills: ["Python", "FastAPI"],
      preferredSkills: ["Docker"],
    });
    await expect(validJob.validate()).resolves.toBeUndefined();

    const shortDescJob = new JobDescriptionModel({
      userId: new Types.ObjectId(),
      jobTitle: "Backend Engineer",
      companyName: "Northstar Cloud",
      description: "Too short",
    });
    await expect(shortDescJob.validate()).rejects.toThrow(/at least 20 characters/i);

    const indexes = JobDescriptionModel.schema.indexes().map(([spec]) => spec);
    expect(indexes).toContainEqual({ userId: 1, createdAt: -1 });
  });

  it("validates AnalysisModel score bounds, breakdown subdocuments, and indexes", async () => {
    const userId = new Types.ObjectId();
    const resumeId = new Types.ObjectId();

    const validAnalysis = new AnalysisModel({
      userId,
      resumeId,
      title: "ATS Audit — Full-Stack Resume",
      analysisType: "ats",
      overallScore: 84,
      scoreBreakdown: [
        {
          category: "structure",
          label: "Resume Structure",
          score: 14,
          maxScore: 15,
          rationale: "Clear section hierarchy.",
        },
      ],
      matchedSkills: ["TypeScript"],
      missingSkills: ["Redis"],
      recommendations: [
        {
          section: "Summary",
          priority: "high",
          original: "Old summary text",
          improved: "Improved summary text",
          reason: "Stronger lead metrics",
        },
      ],
      skillGaps: [
        {
          skill: "Redis",
          priority: "required",
          learningTopics: ["Caching"],
          practicalProject: "Add Redis rate limiting",
        },
      ],
      experienceAlignment: { score: 85, summary: "Strong alignment" },
      educationAlignment: { score: 90, summary: "CS degree matches" },
    });

    await expect(validAnalysis.validate()).resolves.toBeUndefined();

    const invalidScoreAnalysis = new AnalysisModel({
      userId,
      resumeId,
      title: "Out of bounds",
      analysisType: "ats",
      overallScore: 120,
    });
    await expect(invalidScoreAnalysis.validate()).rejects.toThrow(
      /cannot exceed 100/i
    );

    const indexes = AnalysisModel.schema.indexes().map(([spec]) => spec);
    expect(indexes).toContainEqual({ userId: 1, createdAt: -1 });
    expect(indexes).toContainEqual({ userId: 1, overallScore: -1 });
    expect(indexes).toContainEqual({ userId: 1, resumeId: 1 });
  });
});
