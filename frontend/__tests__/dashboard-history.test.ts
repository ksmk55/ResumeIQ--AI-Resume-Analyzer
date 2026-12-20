// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalysisModel, JobDescriptionModel, ResumeModel } from "@/models";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

import * as authModule from "@/lib/auth";
import { GET as listAnalysesGet } from "@/app/api/analyses/route";
import { GET as dashboardGet } from "@/app/api/dashboard/route";

describe("Phase 10 Dashboard Analytics & History Filtering APIs", () => {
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

  it("enforces auth and aggregates KPIs + score trend via GET /api/dashboard", async () => {
    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const unauth = await dashboardGet();
    expect(unauth.status).toBe(401);

    const userId = new Types.ObjectId();
    const resumeId = new Types.ObjectId();
    const jobId = new Types.ObjectId();
    const a1 = new Types.ObjectId();
    const a2 = new Types.ObjectId();
    const a3 = new Types.ObjectId();

    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: {
        id: userId.toString(),
        name: "Aarav",
        email: "aarav@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    vi.spyOn(ResumeModel, "countDocuments").mockResolvedValueOnce(2);

    const recentDocs = [
      {
        _id: a3,
        userId,
        resumeId,
        jobDescriptionId: jobId,
        title: "Full-Stack Match",
        analysisType: "job_match" as const,
        overallScore: 86,
        scoreBreakdown: [],
        matchedSkills: ["TypeScript"],
        partiallyMatchedSkills: [],
        missingSkills: [],
        extractedKeywords: [],
        missingKeywords: [],
        recommendations: [],
        skillGaps: [],
        strengths: [],
        weaknesses: [],
        missingInformation: [],
        createdAt: new Date("2026-12-04T10:00:00.000Z"),
      },
    ];

    const chronologicalScores = [
      {
        _id: a1,
        title: "Baseline ATS Audit",
        analysisType: "ats" as const,
        overallScore: 68,
        createdAt: new Date("2026-11-28T10:00:00.000Z"),
      },
      {
        _id: a2,
        title: "Updated ATS Audit",
        analysisType: "ats" as const,
        overallScore: 82,
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
      },
      {
        _id: a3,
        title: "Full-Stack Match",
        analysisType: "job_match" as const,
        overallScore: 86,
        createdAt: new Date("2026-12-04T10:00:00.000Z"),
      },
    ];

    vi.spyOn(AnalysisModel, "aggregate").mockResolvedValueOnce([
      {
        overall: [{ totalAnalyses: 3, avgAll: 78.67 }],
        atsStats: [{ count: 2, avgScore: 75, firstScore: 68, lastScore: 82 }],
        matchStats: [{ count: 1, highestScore: 86 }],
        recentHistory: chronologicalScores,
      },
    ] as never);

    vi.spyOn(AnalysisModel, "find").mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue(recentDocs),
            }),
            lean: vi.fn().mockResolvedValue(recentDocs),
          }),
        }),
      }),
    } as never);

    vi.spyOn(AnalysisModel, "countDocuments").mockResolvedValueOnce(3);
    vi.spyOn(ResumeModel, "find").mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: resumeId,
            fileName: "Aarav_CV.pdf",
            parsedData: {
              fullName: "Aarav",
              email: "aarav@example.com",
              phone: null,
              location: null,
              linkedinUrl: null,
              githubUrl: null,
              summary: null,
              technicalSkills: ["TypeScript"],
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
    vi.spyOn(JobDescriptionModel, "find").mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: jobId,
            jobTitle: "Full-Stack Engineer",
            companyName: "Northstar Cloud",
          },
        ]),
      }),
    } as never);

    const res = await dashboardGet();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.totalResumes).toBe(2);
    expect(json.data.totalAnalyses).toBe(3);
    expect(json.data.averageAtsScore).toBe(75); // avg(68, 82)
    expect(json.data.scoreDelta).toBe(14); // 82 - 68
    expect(json.data.totalJobMatches).toBe(1);
    expect(json.data.highestMatchScore).toBe(86);
    expect(json.data.scoreHistory).toHaveLength(3);
    expect(json.data.recentAnalyses[0].companyName).toBe("Northstar Cloud");
  });

  it("supports days cutoff filtering on GET /api/analyses", async () => {
    const userId = new Types.ObjectId();

    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: {
        id: userId.toString(),
        name: "Owner",
        email: "owner@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    const findSpy = vi.spyOn(AnalysisModel, "find").mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as never);
    vi.spyOn(AnalysisModel, "countDocuments").mockResolvedValueOnce(0);

    const res = await listAnalysesGet(
      new NextRequest("http://localhost:3000/api/analyses?days=30&type=ats")
    );
    expect(res.status).toBe(200);

    const queryArg = findSpy.mock.calls[0]?.[0] as unknown as Record<
      string,
      unknown
    >;
    expect(queryArg.analysisType).toBe("ats");
    expect(queryArg.createdAt).toBeDefined();

    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: {
        id: userId.toString(),
        name: "Owner",
        email: "owner@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);
    const invalidDaysRes = await listAnalysesGet(
      new NextRequest("http://localhost:3000/api/analyses?days=7abc")
    );
    expect(invalidDaysRes.status).toBe(400);
  });
});
