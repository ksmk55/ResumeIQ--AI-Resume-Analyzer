// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalysisModel, JobDescriptionModel, ResumeModel } from "@/models";
import { matchResumeToJobViaAiService } from "@/services/ai-client";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

import * as authModule from "@/lib/auth";
import { POST as matchJobPost } from "@/app/api/ai/match-job/route";
import { GET as listJobsGet } from "@/app/api/jobs/route";
import {
  DELETE as deleteJobDelete,
  GET as getJobById,
} from "@/app/api/jobs/[id]/route";

const SAMPLE_FASTAPI_JOB_MATCH_PAYLOAD = {
  overall_score: 79,
  cosine_similarity: 0.4215,
  disclaimer:
    "Application-specific job compatibility estimate combining TF-IDF cosine similarity, keyword/skill coverage, and heuristic profile alignment — not a certified ATS guarantee.",
  score_breakdown: [
    { category: "skills", label: "Skills Coverage", score: 20, max_score: 25, rationale: "Matched 4/5." },
    { category: "keywords", label: "Keyword & TF-IDF Relevance", score: 19, max_score: 25, rationale: "Cosine 0.42." },
    { category: "experience", label: "Experience Alignment", score: 15, max_score: 20, rationale: "Role aligned." },
    { category: "education", label: "Education Info", score: 9, max_score: 10, rationale: "B.Tech CS." },
    { category: "structure", label: "Resume Structure", score: 7, max_score: 8, rationale: "Clear layout." },
    { category: "completeness", label: "Section Completeness", score: 4, max_score: 5, rationale: "Contact complete." },
    { category: "formatting", label: "Formatting Quality", score: 3, max_score: 4, rationale: "Consistent." },
    { category: "readability", label: "Readability & Conciseness", score: 2, max_score: 3, rationale: "Concise." },
  ],
  parsed_data: {
    full_name: "Aarav Sharma",
    email: "aarav@example.com",
    phone: "+1 415 555 0199",
    location: "Bengaluru, India",
    linkedin_url: null,
    github_url: null,
    summary: "Software engineer building Next.js and Python FastAPI apps.",
    technical_skills: ["TypeScript", "Next.js", "Python", "FastAPI", "MongoDB"],
    soft_skills: ["Communication"],
    education: [{ institution: "NIT", degree: "B.Tech" }],
    experience: [{ company: "CloudScale", title: "Software Engineer", highlights: ["Built portal."] }],
    projects: [],
    certifications: [],
  },
  matched_skills: ["TypeScript", "Next.js", "Python", "FastAPI"],
  partially_matched_skills: ["Redis"],
  missing_skills: ["Kubernetes"],
  extracted_keywords: ["fastapi", "typescript", "mongodb"],
  missing_keywords: ["kubernetes", "helm"],
  experience_alignment: { score: 75, summary: "Detected 1 relevant work role." },
  education_alignment: { score: 92, summary: "B.Tech in Computer Science parsed." },
  strengths: ["Matched 4 target skills."],
  weaknesses: ["Missing Kubernetes."],
  missing_information: ["Target competency absent: Kubernetes"],
  skill_gaps: [
    {
      skill: "Kubernetes",
      priority: "preferred",
      transferable_from: "Docker",
      learning_topics: ["Pod deployments and readiness probes"],
      practical_project: "Deploy FastAPI container with Kubernetes manifests.",
    },
  ],
  recommendations: [
    {
      section: "Keywords",
      priority: "high",
      original: "Software engineer building Next.js and Python FastAPI apps.",
      improved: "Mirror authentic FastAPI and MongoDB metrics relevant to the target posting.",
      reason: "Aligns lexical overlap without fabricating skills.",
    },
  ],
};

describe("Phase 8 Job Description Matching API & Persistence", () => {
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

  it("validates FastAPI job match payload with Zod and rejects invalid shapes", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_FASTAPI_JOB_MATCH_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const result = await matchResumeToJobViaAiService({
      extractedText: "Aarav Sharma Next.js TypeScript Python FastAPI MongoDB",
      jobTitle: "Full-Stack Engineer",
      companyName: "Northstar Cloud",
      jobDescription:
        "Full-Stack Engineer building TypeScript Next.js UI and Python FastAPI services with MongoDB and Kubernetes.",
      requiredSkills: ["TypeScript", "Next.js", "Python"],
      preferredSkills: ["Kubernetes"],
    });

    expect(result.overallScore).toBe(79);
    expect(result.cosineSimilarity).toBeCloseTo(0.4215, 4);
    expect(result.skillGaps[0].transferableFrom).toBe("Docker");
    expect(result.experienceAlignment.score).toBe(75);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ overall_score: 99, cosine_similarity: "bad" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      matchResumeToJobViaAiService({
        extractedText: "Sample resume text",
        jobTitle: "Engineer",
        companyName: "Co",
        jobDescription: "x".repeat(60),
        requiredSkills: ["Python"],
        preferredSkills: [],
      })
    ).rejects.toThrow(/invalid job match payload/i);
  });

  it("enforces auth/ownership on POST /api/ai/match-job and persists JobDescription + Analysis", async () => {
    const ownerId = new Types.ObjectId();
    const attackerId = new Types.ObjectId().toString();
    const resumeId = new Types.ObjectId();
    const jobId = new Types.ObjectId();
    const analysisId = new Types.ObjectId();

    const validBody = {
      resumeId: resumeId.toString(),
      jobTitle: "Full-Stack Engineer",
      companyName: "Northstar Cloud",
      requiredSkills: "TypeScript, Next.js, Python, FastAPI",
      preferredSkills: "Redis, Kubernetes",
      description:
        "Seeking a Full-Stack Engineer to design Next.js TypeScript frontends and Python FastAPI APIs with MongoDB and Redis.",
    };

    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const unauth = await matchJobPost(
      new NextRequest("http://localhost:3000/api/ai/match-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      })
    );
    expect(unauth.status).toBe(401);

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

    const leanResumeMock = vi.fn().mockResolvedValue({
      _id: resumeId,
      userId: ownerId,
      title: "Aarav Resume",
      fileName: "Aarav_CV.pdf",
      fileType: "pdf",
      extractedText: "Aarav Sharma TypeScript Next.js Python FastAPI MongoDB engineer",
    });
    vi.spyOn(ResumeModel, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: leanResumeMock }),
      lean: leanResumeMock,
    } as never);

    const forbidden = await matchJobPost(
      new NextRequest("http://localhost:3000/api/ai/match-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      })
    );
    expect(forbidden.status).toBe(403);

    // Owner succeeds
    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: {
        id: ownerId.toString(),
        name: "Aarav",
        email: "aarav@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_FASTAPI_JOB_MATCH_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const createJobSpy = vi.spyOn(JobDescriptionModel, "create").mockResolvedValueOnce({
      _id: jobId,
      userId: ownerId,
      jobTitle: validBody.jobTitle,
      companyName: validBody.companyName,
      description: validBody.description,
      requiredSkills: ["TypeScript", "Next.js", "Python", "FastAPI"],
      preferredSkills: ["Redis", "Kubernetes"],
      createdAt: new Date("2026-12-05T15:30:00.000Z"),
    } as never);

    vi.spyOn(ResumeModel, "findOneAndUpdate").mockResolvedValueOnce({} as never);

    const createAnalysisSpy = vi.spyOn(AnalysisModel, "create").mockResolvedValueOnce({
      _id: analysisId,
      userId: ownerId,
      resumeId,
      jobDescriptionId: jobId,
      title: "Full-Stack Engineer — Northstar Cloud Match",
      analysisType: "job_match",
      overallScore: 79,
      disclaimer: SAMPLE_FASTAPI_JOB_MATCH_PAYLOAD.disclaimer,
      scoreBreakdown: [],
      matchedSkills: ["TypeScript", "Next.js", "Python", "FastAPI"],
      partiallyMatchedSkills: ["Redis"],
      missingSkills: ["Kubernetes"],
      extractedKeywords: ["fastapi", "typescript", "mongodb"],
      missingKeywords: ["kubernetes", "helm"],
      recommendations: [],
      skillGaps: [
        {
          skill: "Kubernetes",
          priority: "preferred",
          transferableFrom: "Docker",
          learningTopics: ["Pod deployments"],
          practicalProject: "Deploy FastAPI container.",
        },
      ],
      strengths: ["Matched 4 target skills."],
      weaknesses: ["Missing Kubernetes."],
      missingInformation: [],
      experienceAlignment: { score: 75, summary: "Detected 1 relevant work role." },
      educationAlignment: { score: 92, summary: "B.Tech in Computer Science parsed." },
      createdAt: new Date("2026-12-05T15:30:00.000Z"),
    } as never);

    const okRes = await matchJobPost(
      new NextRequest("http://localhost:3000/api/ai/match-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      })
    );
    const okJson = await okRes.json();

    expect(okRes.status).toBe(201);
    expect(okJson.success).toBe(true);
    expect(okJson.data.jobDescriptionId).toBe(jobId.toString());
    expect(okJson.data.cosineSimilarity).toBeCloseTo(0.4215, 4);
    expect(okJson.data.analysis.overallScore).toBe(79);
    expect(okJson.data.analysis.analysisType).toBe("job_match");
    expect(createJobSpy).toHaveBeenCalledTimes(1);
    expect(createAnalysisSpy).toHaveBeenCalledTimes(1);
  });

  it("lists saved user job descriptions via GET /api/jobs", async () => {
    const ownerId = new Types.ObjectId();
    const jobId = new Types.ObjectId();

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

    vi.spyOn(JobDescriptionModel, "find").mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              {
                _id: jobId,
                userId: ownerId,
                jobTitle: "Full-Stack Engineer",
                companyName: "Northstar Cloud",
                description:
                  "Build scalable cloud backend services and React web applications.",
                requiredSkills: ["TypeScript"],
                preferredSkills: ["Redis"],
                createdAt: new Date("2026-12-05T15:30:00.000Z"),
              },
            ]),
          }),
        }),
      }),
    } as never);
    vi.spyOn(JobDescriptionModel, "countDocuments").mockResolvedValueOnce(1);

    const res = await listJobsGet(
      new NextRequest("http://localhost:3000/api/jobs?page=1&limit=10")
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.items).toHaveLength(1);
    expect(json.data.items[0].companyName).toBe("Northstar Cloud");
    expect(json.data.items[0].description).toContain("React");

    // Verify GET & DELETE /api/jobs/[id]
    const attackerId = new Types.ObjectId().toString();
    vi.spyOn(JobDescriptionModel, "findById").mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: jobId,
        userId: ownerId,
        jobTitle: "Full-Stack Engineer",
        companyName: "Northstar Cloud",
        description: "Build scalable cloud backend services.",
        requiredSkills: ["TypeScript"],
        preferredSkills: ["Redis"],
        createdAt: new Date("2026-12-05T15:30:00.000Z"),
      }),
    } as never);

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
    const forbiddenJobRes = await getJobById(
      new NextRequest(`http://localhost:3000/api/jobs/${jobId}`),
      { params: Promise.resolve({ id: jobId.toString() }) }
    );
    expect(forbiddenJobRes.status).toBe(403);

    vi.mocked(authModule.auth).mockResolvedValue({
      user: {
        id: ownerId.toString(),
        name: "Owner",
        email: "owner@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);
    vi.spyOn(AnalysisModel, "updateMany").mockResolvedValueOnce({
      acknowledged: true,
    } as never);
    const deleteJobSpy = vi
      .spyOn(JobDescriptionModel, "findOneAndDelete")
      .mockResolvedValueOnce({ _id: jobId } as never);

    const delJobRes = await deleteJobDelete(
      new NextRequest(`http://localhost:3000/api/jobs/${jobId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: jobId.toString() }) }
    );
    expect(delJobRes.status).toBe(200);
    expect(deleteJobSpy).toHaveBeenCalledTimes(1);
  });
});
