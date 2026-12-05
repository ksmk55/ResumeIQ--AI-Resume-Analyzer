// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalysisModel, ResumeModel } from "@/models";
import { analyzeResumeAtsViaAiService } from "@/services/ai-client";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

import * as authModule from "@/lib/auth";
import { POST as analyzeAtsPost } from "@/app/api/ai/analyze-ats/route";
import { GET as listAnalysesGet } from "@/app/api/analyses/route";
import {
  DELETE as deleteAnalysisDelete,
  GET as getAnalysisGet,
} from "@/app/api/analyses/[id]/route";

const SAMPLE_FASTAPI_ATS_PAYLOAD = {
  overall_score: 82,
  disclaimer:
    "Application-specific heuristic score across structure, keywords, and formatting — not a certified employer ATS score or guarantee.",
  score_breakdown: [
    { category: "structure", label: "Resume Structure", score: 13, max_score: 15, rationale: "Clear sections." },
    { category: "completeness", label: "Section Completeness", score: 13, max_score: 15, rationale: "Complete header." },
    { category: "keywords", label: "Keyword Relevance", score: 12, max_score: 15, rationale: "Solid stack keywords." },
    { category: "skills", label: "Skills Coverage", score: 12, max_score: 15, rationale: "Strong stack breadth." },
    { category: "experience", label: "Experience Relevance", score: 12, max_score: 15, rationale: "Quantified bullets." },
    { category: "education", label: "Education Info", score: 9, max_score: 10, rationale: "B.Tech listed." },
    { category: "formatting", label: "Formatting Quality", score: 6, max_score: 8, rationale: "Clean layout." },
    { category: "readability", label: "Readability & Conciseness", score: 5, max_score: 7, rationale: "Concise style." },
  ],
  parsed_data: {
    full_name: "Aarav Sharma",
    email: "aarav@example.com",
    phone: "+1 415 555 0199",
    location: "Bengaluru, India",
    linkedin_url: "https://linkedin.com/in/aarav",
    github_url: "https://github.com/aarav",
    summary: "Software engineer building TypeScript and Python services.",
    technical_skills: ["TypeScript", "Python", "FastAPI"],
    soft_skills: ["Communication"],
    education: [{ institution: "NIT", degree: "B.Tech" }],
    experience: [
      {
        company: "CloudScale",
        title: "Software Engineer",
        highlights: ["Reduced API latency by 40%."],
      },
    ],
    projects: [],
    certifications: [],
  },
  matched_skills: ["TypeScript", "Python", "FastAPI"],
  extracted_keywords: ["fastapi", "typescript", "api latency"],
  strengths: ["Experience Relevance: 12/15 — Quantified bullets."],
  weaknesses: [],
  missing_information: [],
  recommendations: [
    {
      section: "Summary",
      priority: "medium",
      original: "Software engineer building TypeScript and Python services.",
      improved: "Software Engineer in TypeScript and Python delivering [measurable outcome].",
      reason: "Clarifies target value proposition.",
    },
  ],
};

describe("Phase 7 ATS Compatibility Scoring API & Persistence", () => {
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

  it("validates FastAPI ATS response with Zod and rejects malformed outputs", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_FASTAPI_ATS_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const parsed = await analyzeResumeAtsViaAiService({
      extractedText: "Aarav Sharma TypeScript Python FastAPI engineer",
      fileType: "pdf",
      targetRole: "Backend Engineer",
    });

    expect(parsed.overallScore).toBe(82);
    expect(parsed.scoreBreakdown[0].maxScore).toBe(15);
    expect(parsed.recommendations[0].id).toBe("rec_1");
    expect(parsed.disclaimer.toLowerCase()).toContain("not a certified");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ overall_score: "not-a-number" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      analyzeResumeAtsViaAiService({
        extractedText: "Aarav Sharma TypeScript Python FastAPI engineer",
      })
    ).rejects.toThrow(/invalid ats analysis payload/i);
  });

  it("enforces auth and ownership on POST /api/ai/analyze-ats and persists Analysis record", async () => {
    const ownerId = new Types.ObjectId();
    const attackerId = new Types.ObjectId().toString();
    const resumeId = new Types.ObjectId();
    const analysisId = new Types.ObjectId();

    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const unauth = await analyzeAtsPost(
      new NextRequest("http://localhost:3000/api/ai/analyze-ats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resumeId.toString() }),
      })
    );
    expect(unauth.status).toBe(401);

    // Non-owner blocked with 403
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
      fileName: "Aarav.pdf",
      fileType: "pdf",
      extractedText: "Aarav Sharma Full Stack TypeScript Python FastAPI Engineer",
    });
    vi.spyOn(ResumeModel, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: leanResumeMock }),
      lean: leanResumeMock,
    } as never);

    const forbidden = await analyzeAtsPost(
      new NextRequest("http://localhost:3000/api/ai/analyze-ats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resumeId.toString() }),
      })
    );
    expect(forbidden.status).toBe(403);

    // Owner succeeds and persists AnalysisModel + ResumeModel parsedData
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
      new Response(JSON.stringify(SAMPLE_FASTAPI_ATS_PAYLOAD), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const updateResumeSpy = vi
      .spyOn(ResumeModel, "findByIdAndUpdate")
      .mockResolvedValueOnce({} as never);

    const createdAt = new Date("2026-12-05T14:00:00.000Z");
    const createAnalysisSpy = vi
      .spyOn(AnalysisModel, "create")
      .mockResolvedValueOnce({
        _id: analysisId,
        userId: ownerId,
        resumeId,
        jobDescriptionId: null,
        title: "Aarav Resume — Backend Engineer ATS Audit",
        analysisType: "ats",
        overallScore: 82,
        disclaimer: SAMPLE_FASTAPI_ATS_PAYLOAD.disclaimer,
        scoreBreakdown: [
          {
            category: "structure",
            label: "Resume Structure",
            score: 13,
            maxScore: 15,
            rationale: "Clear sections.",
          },
        ],
        matchedSkills: ["TypeScript", "Python", "FastAPI"],
        partiallyMatchedSkills: [],
        missingSkills: [],
        extractedKeywords: ["fastapi", "typescript"],
        missingKeywords: [],
        recommendations: [],
        skillGaps: [],
        strengths: ["Experience Relevance: 12/15 — Quantified bullets."],
        weaknesses: [],
        missingInformation: [],
        createdAt,
      } as never);

    const okRes = await analyzeAtsPost(
      new NextRequest("http://localhost:3000/api/ai/analyze-ats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: resumeId.toString(),
          targetRole: "Backend Engineer",
        }),
      })
    );
    const okJson = await okRes.json();

    expect(okRes.status).toBe(201);
    expect(okJson.success).toBe(true);
    expect(okJson.data.analysis.id).toBe(analysisId.toString());
    expect(okJson.data.analysis.overallScore).toBe(82);
    expect(okJson.data.analysis.analysisType).toBe("ats");
    expect(updateResumeSpy).toHaveBeenCalledTimes(1);
    expect(createAnalysisSpy).toHaveBeenCalledTimes(1);
  });

  it("enforces ownership on GET /api/analyses/[id], DELETE, and GET /api/analyses list", async () => {
    const ownerId = new Types.ObjectId();
    const attackerId = new Types.ObjectId().toString();
    const analysisId = new Types.ObjectId();
    const resumeId = new Types.ObjectId();

    const analysisDoc = {
      _id: analysisId,
      userId: ownerId,
      resumeId,
      jobDescriptionId: null,
      title: "Saved ATS Audit",
      analysisType: "ats" as const,
      overallScore: 76,
      scoreBreakdown: [],
      matchedSkills: ["Python"],
      partiallyMatchedSkills: [],
      missingSkills: [],
      extractedKeywords: ["python"],
      missingKeywords: [],
      recommendations: [],
      skillGaps: [],
      strengths: ["Clean formatting"],
      weaknesses: [],
      missingInformation: [],
      createdAt: new Date("2026-12-05T15:00:00.000Z"),
    };

    vi.spyOn(AnalysisModel, "findById").mockReturnValue({
      lean: vi.fn().mockResolvedValue(analysisDoc),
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

    const forbiddenGet = await getAnalysisGet(
      new NextRequest(`http://localhost:3000/api/analyses/${analysisId.toString()}`),
      { params: Promise.resolve({ id: analysisId.toString() }) }
    );
    expect(forbiddenGet.status).toBe(403);

    // Owner GET succeeds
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

    vi.spyOn(ResumeModel, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          fileName: "Owner_CV.pdf",
          parsedData: {
            fullName: "Owner",
            email: "owner@example.com",
            phone: null,
            location: null,
            linkedinUrl: null,
            githubUrl: null,
            summary: null,
            technicalSkills: ["Python"],
            softSkills: [],
            education: [],
            experience: [],
            projects: [],
            certifications: [],
          },
        }),
      }),
    } as never);

    const okGet = await getAnalysisGet(
      new NextRequest(`http://localhost:3000/api/analyses/${analysisId.toString()}`),
      { params: Promise.resolve({ id: analysisId.toString() }) }
    );
    const okGetJson = await okGet.json();
    expect(okGet.status).toBe(200);
    expect(okGetJson.data.analysis.resumeFileName).toBe("Owner_CV.pdf");

    // Owner list GET succeeds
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

    vi.spyOn(AnalysisModel, "find").mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([analysisDoc]),
          }),
        }),
      }),
    } as never);
    vi.spyOn(AnalysisModel, "countDocuments").mockResolvedValueOnce(1);
    vi.spyOn(ResumeModel, "find").mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: resumeId,
            fileName: "Owner_CV.pdf",
            parsedData: {
              fullName: "Owner",
              email: "owner@example.com",
              phone: null,
              location: null,
              linkedinUrl: null,
              githubUrl: null,
              summary: null,
              technicalSkills: ["Python"],
              softSkills: [],
              education: [],
              experience: [],
              projects: [],
              certifications: [],
            },
          },
        ]),
      }),
    } as never);

    const listRes = await listAnalysesGet(
      new NextRequest("http://localhost:3000/api/analyses?type=ats&sort=score-desc")
    );
    const listJson = await listRes.json();
    expect(listRes.status).toBe(200);
    expect(listJson.data.items).toHaveLength(1);
    expect(listJson.data.items[0].overallScore).toBe(76);

    // Owner DELETE succeeds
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
    const deleteSpy = vi
      .spyOn(AnalysisModel, "findByIdAndDelete")
      .mockResolvedValueOnce(analysisDoc as never);

    const delRes = await deleteAnalysisDelete(
      new NextRequest(`http://localhost:3000/api/analyses/${analysisId.toString()}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: analysisId.toString() }) }
    );
    expect(delRes.status).toBe(200);
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });
});
