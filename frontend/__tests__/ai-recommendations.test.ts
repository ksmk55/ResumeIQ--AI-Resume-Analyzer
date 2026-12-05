// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalysisModel, JobDescriptionModel, ResumeModel } from "@/models";
import { generateAiRecommendationsViaAiService } from "@/services/ai-client";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

import * as authModule from "@/lib/auth";
import { POST as generateRecommendationsPost } from "@/app/api/ai/recommendations/route";

describe("Phase 9 LLM Recommendations AI Client & /api/ai/recommendations", () => {
  const originalMongoUri = process.env.MONGODB_URI;

  beforeEach(() => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/resumeiq-test";
    vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.MONGODB_URI = originalMongoUri;
  });

  it("validates FastAPI LLM recommendation responses with Zod", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          provider: "gemini",
          model: "gemini-2.0-flash",
          recommendations: [
            {
              section: "Work Experience",
              priority: "high",
              original: "Built Next.js dashboard",
              improved: "Built Next.js analytics dashboard reducing load times by [X%].",
              reason: "Signals engineering scope without fabricating metrics.",
            },
          ],
          skill_gaps: [
            {
              skill: "Kubernetes",
              priority: "required",
              transferable_from: "Docker",
              learning_topics: ["Deployments & Services"],
              practical_project: "Deploy FastAPI container on kind/minikube.",
            },
          ],
          strengths: ["Clean FastAPI + TypeScript stack"],
          security_warnings: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await generateAiRecommendationsViaAiService({
      extractedText: "Aarav Sharma Next.js FastAPI Docker",
      analysisType: "job_match",
      jobTitle: "Platform Engineer",
      missingSkills: ["Kubernetes"],
    });

    expect(res.provider).toBe("gemini");
    expect(res.recommendations[0].id).toBe("rec_1");
    expect(res.skillGaps[0].transferableFrom).toBe("Docker");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ provider: "unknown-llm" }), { status: 200 })
    );
    await expect(
      generateAiRecommendationsViaAiService({
        extractedText: "Aarav Sharma Next.js FastAPI Docker",
        analysisType: "ats",
      })
    ).rejects.toThrow(/invalid recommendations payload/i);
  });

  it("enforces ownership on POST /api/ai/recommendations and updates Analysis document", async () => {
    const ownerId = new Types.ObjectId();
    const attackerId = new Types.ObjectId().toString();
    const analysisId = new Types.ObjectId();
    const resumeId = new Types.ObjectId();
    const jobId = new Types.ObjectId();

    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const unauth = await generateRecommendationsPost(
      new NextRequest("http://localhost:3000/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId: analysisId.toString() }),
      })
    );
    expect(unauth.status).toBe(401);

    const existingAnalysis = {
      _id: analysisId,
      userId: ownerId,
      resumeId,
      jobDescriptionId: jobId,
      title: "Platform Engineer Match",
      analysisType: "job_match" as const,
      overallScore: 76,
      scoreBreakdown: [],
      matchedSkills: ["Docker", "TypeScript"],
      partiallyMatchedSkills: [],
      missingSkills: ["Kubernetes"],
      extractedKeywords: ["typescript", "docker"],
      missingKeywords: ["kubernetes"],
      recommendations: [],
      skillGaps: [],
      strengths: ["Strong container background"],
      weaknesses: ["Missing Kubernetes"],
      missingInformation: [],
      createdAt: new Date("2026-12-05T16:00:00.000Z"),
    };

    vi.spyOn(AnalysisModel, "findById").mockReturnValue({
      lean: vi.fn().mockResolvedValue(existingAnalysis),
    } as never);

    // Attacker blocked with 403
    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: {
        id: attackerId,
        name: "Attacker",
        email: "attacker@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    const forbidden = await generateRecommendationsPost(
      new NextRequest("http://localhost:3000/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId: analysisId.toString() }),
      })
    );
    expect(forbidden.status).toBe(403);

    // Owner succeeds
    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: {
        id: ownerId.toString(),
        name: "Owner",
        email: "owner@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    const leanResume = vi.fn().mockResolvedValue({
      _id: resumeId,
      userId: ownerId,
      fileName: "Owner_CV.pdf",
      extractedText: "Aarav Sharma TypeScript Next.js FastAPI Docker developer",
      parsedData: {
        fullName: "Aarav Sharma",
        email: "owner@example.com",
        phone: null,
        location: null,
        linkedinUrl: null,
        githubUrl: null,
        summary: null,
        technicalSkills: ["TypeScript", "Docker"],
        softSkills: [],
        education: [],
        experience: [],
        projects: [],
        certifications: [],
      },
    });
    vi.spyOn(ResumeModel, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: leanResume }),
      lean: leanResume,
    } as never);

    vi.spyOn(JobDescriptionModel, "findById").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: jobId,
        userId: ownerId,
        jobTitle: "Platform Engineer",
        companyName: "Northstar Cloud",
        description: "Build cloud platform services with TypeScript and Kubernetes.",
      }),
    } as never);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          provider: "openai",
          model: "gpt-4o-mini",
          recommendations: [
            {
              section: "Summary",
              priority: "high",
              original: "No summary.",
              improved: "TypeScript and Docker Engineer focused on scalable APIs.",
              reason: "Establishes immediate stack clarity.",
            },
          ],
          skill_gaps: [
            {
              skill: "Kubernetes",
              priority: "required",
              transferable_from: "Docker",
              learning_topics: ["Pods & Services"],
              practical_project: "Deploy FastAPI container using Kubernetes YAML.",
            },
          ],
          strengths: ["Strong Docker workflows"],
          security_warnings: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const updatedDoc = {
      ...existingAnalysis,
      recommendations: [
        {
          section: "Summary" as const,
          priority: "high" as const,
          original: "No summary.",
          improved: "TypeScript and Docker Engineer focused on scalable APIs.",
          reason: "Establishes immediate stack clarity.",
        },
      ],
      skillGaps: [
        {
          skill: "Kubernetes",
          priority: "required" as const,
          transferableFrom: "Docker",
          learningTopics: ["Pods & Services"],
          practicalProject: "Deploy FastAPI container using Kubernetes YAML.",
        },
      ],
      strengths: ["Strong container background", "Strong Docker workflows"],
    };
    const updateSpy = vi
      .spyOn(AnalysisModel, "findByIdAndUpdate")
      .mockReturnValue({
        lean: vi.fn().mockResolvedValue(updatedDoc),
      } as never);

    const okRes = await generateRecommendationsPost(
      new NextRequest("http://localhost:3000/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId: analysisId.toString() }),
      })
    );
    const okJson = await okRes.json();

    expect(okRes.status).toBe(200);
    expect(okJson.success).toBe(true);
    expect(okJson.data.provider).toBe("openai");
    expect(okJson.data.analysis.recommendations).toHaveLength(1);
    expect(okJson.data.analysis.skillGaps[0].transferableFrom).toBe("Docker");
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });
});
