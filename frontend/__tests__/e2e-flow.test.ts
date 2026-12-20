// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalysisModel, JobDescriptionModel, ResumeModel, UserModel } from "@/models";
import * as aiClient from "@/services/ai-client";
import * as storageService from "@/services/storage";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

import * as authModule from "@/lib/auth";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { PATCH as profilePatch } from "@/app/api/profile/route";
import { POST as uploadResumePost } from "@/app/api/resumes/upload/route";
import { POST as analyzeAtsPost } from "@/app/api/ai/analyze-ats/route";
import { POST as matchJobPost } from "@/app/api/ai/match-job/route";
import { POST as recommendationsPost } from "@/app/api/ai/recommendations/route";
import { GET as dashboardGet } from "@/app/api/dashboard/route";
import { DELETE as analysisDelete } from "@/app/api/analyses/[id]/route";

describe("Phase 11 End-to-End Authenticated SaaS Flow", () => {
  const originalMongoUri = process.env.MONGODB_URI;

  beforeEach(() => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/resumeiq-e2e";
    vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.MONGODB_URI = originalMongoUri;
  });

  it("walks full user flow: register -> settings -> upload -> ATS -> job match -> AI enhance -> dashboard -> delete", async () => {
    const userId = new Types.ObjectId();
    const resumeId = new Types.ObjectId();
    const jobId = new Types.ObjectId();
    const atsAnalysisId = new Types.ObjectId();
    const matchAnalysisId = new Types.ObjectId();

    const storedAnalyses = new Map<string, Record<string, unknown>>();

    // 1. User registration
    vi.spyOn(UserModel, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue(null),
    } as never);
    vi.spyOn(UserModel, "create").mockResolvedValueOnce({
      _id: userId,
      name: "Meera Nair",
      email: "meera@example.com",
      provider: "credentials",
      themePreference: "system",
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
    } as never);

    const regRes = await registerPost(
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Meera Nair",
          email: "meera@example.com",
          password: "StrongPassword99!",
          confirmPassword: "StrongPassword99!",
        }),
      })
    );
    expect(regRes.status).toBe(201);

    // Authenticated session for subsequent user operations
    vi.mocked(authModule.auth).mockResolvedValue({
      user: {
        id: userId.toString(),
        name: "Meera Nair",
        email: "meera@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    // 2. Profile preference update
    const mockUserDoc = {
      _id: userId,
      name: "Meera Nair",
      email: "meera@example.com",
      provider: "credentials",
      themePreference: "system",
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
      updatedAt: new Date("2026-12-05T10:00:00.000Z"),
      save: vi.fn().mockResolvedValue(undefined),
    };
    vi.spyOn(UserModel, "findById").mockResolvedValueOnce(mockUserDoc as never);

    const prefRes = await profilePatch(
      new NextRequest("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themePreference: "dark" }),
      })
    );
    expect(prefRes.status).toBe(200);

    // 3. Resume PDF upload -> FastAPI NLP parsing -> MongoDB record
    const parsedResumeData = {
      fullName: "Meera Nair",
      email: "meera@example.com",
      phone: "+1 415 555 0100",
      location: "Bengaluru, India",
      linkedinUrl: "https://linkedin.com/in/meera",
      githubUrl: "https://github.com/meera",
      summary: "Software Engineer building TypeScript and Python FastAPI platforms.",
      technicalSkills: ["TypeScript", "Next.js", "Python", "FastAPI", "MongoDB"],
      softSkills: ["Communication"],
      education: [{ institution: "NIT", degree: "B.Tech" }],
      experience: [
        {
          company: "CloudScale",
          title: "Software Engineer",
          highlights: ["Cut API latency by 35%."],
        },
      ],
      projects: [],
      certifications: [],
    };

    vi.spyOn(aiClient, "parseResumeDocumentViaAiService").mockResolvedValueOnce({
      fileName: "Meera_Resume.pdf",
      fileType: "pdf",
      fileSizeBytes: 24,
      pageCount: 1,
      charCount: 120,
      wordCount: 18,
      extractedText:
        "Meera Nair TypeScript Next.js Python FastAPI MongoDB cut API latency by 35%.",
      parsedData: parsedResumeData,
      keywords: ["typescript", "fastapi", "mongodb"],
      securityWarnings: [],
    });
    vi.spyOn(storageService, "storeResumeFile").mockResolvedValueOnce({
      fileUrl: "local://.uploads/meera/cv.pdf",
      storagePublicId: "meera/cv.pdf",
      provider: "local",
    });

    const resumeRecord = {
      _id: resumeId,
      userId,
      title: "Meera Full-Stack Resume",
      fileName: "Meera_Resume.pdf",
      fileType: "pdf" as const,
      fileSizeBytes: 24,
      extractedText:
        "Meera Nair TypeScript Next.js Python FastAPI MongoDB cut API latency by 35%.",
      parsedData: parsedResumeData,
      createdAt: new Date("2026-12-05T11:00:00.000Z"),
      updatedAt: new Date("2026-12-05T11:00:00.000Z"),
    };

    vi.spyOn(ResumeModel, "create").mockResolvedValueOnce(resumeRecord as never);

    const form = new FormData();
    form.append("title", "Meera Full-Stack Resume");
    form.append(
      "file",
      new File(["%PDF-1.7\nMeera Resume\n"], "Meera_Resume.pdf", {
        type: "application/pdf",
      })
    );

    const uploadRes = await uploadResumePost(
      new NextRequest("http://localhost:3000/api/resumes/upload", {
        method: "POST",
        body: form,
      })
    );
    expect(uploadRes.status).toBe(201);

    // Setup stateful Resume lookup for steps 4-8
    vi.spyOn(ResumeModel, "findById").mockImplementation(() => {
      const chain = {
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(resumeRecord) }),
        lean: vi.fn().mockResolvedValue(resumeRecord),
      };
      return chain as never;
    });
    vi.spyOn(ResumeModel, "findOneAndUpdate").mockResolvedValue(resumeRecord as never);

    // 4. Heuristic ATS audit
    vi.spyOn(aiClient, "analyzeResumeAtsViaAiService").mockResolvedValueOnce({
      overallScore: 81,
      disclaimer: "Heuristic score — not a certified ATS.",
      scoreBreakdown: [
        { category: "structure", label: "Resume Structure", score: 13, maxScore: 15, rationale: "Clear." },
      ],
      parsedData: parsedResumeData,
      matchedSkills: ["TypeScript", "Next.js", "Python", "FastAPI"],
      extractedKeywords: ["fastapi", "typescript"],
      strengths: ["Quantified latency drop (35%)."],
      weaknesses: [],
      missingInformation: [],
      recommendations: [],
    });

    vi.spyOn(AnalysisModel, "create").mockImplementationOnce(async (doc: Record<string, unknown>) => {
      const saved = {
        ...doc,
        _id: atsAnalysisId,
        createdAt: new Date("2026-12-05T11:10:00.000Z"),
      };
      storedAnalyses.set(atsAnalysisId.toString(), saved);
      return saved as never;
    });

    const atsRes = await analyzeAtsPost(
      new NextRequest("http://localhost:3000/api/ai/analyze-ats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resumeId.toString() }),
      })
    );
    expect(atsRes.status).toBe(201);

    // 5. Job Description match
    const jobRecord = {
      _id: jobId,
      userId,
      jobTitle: "Full-Stack Engineer",
      companyName: "Vertex Labs",
      description:
        "Build TypeScript Next.js frontends and Python FastAPI APIs deployed on Kubernetes.",
      requiredSkills: ["TypeScript", "Next.js", "Python", "FastAPI"],
      preferredSkills: ["Kubernetes"],
      createdAt: new Date("2026-12-05T11:20:00.000Z"),
    };
    vi.spyOn(JobDescriptionModel, "create").mockResolvedValueOnce(jobRecord as never);
    vi.spyOn(JobDescriptionModel, "findById").mockReturnValue({
      lean: vi.fn().mockResolvedValue(jobRecord),
    } as never);

    vi.spyOn(aiClient, "matchResumeToJobViaAiService").mockResolvedValueOnce({
      overallScore: 85,
      cosineSimilarity: 0.48,
      disclaimer: "Heuristic job match.",
      scoreBreakdown: [
        { category: "skills", label: "Skills Coverage", score: 22, maxScore: 25, rationale: "Strong stack." },
      ],
      parsedData: parsedResumeData,
      matchedSkills: ["TypeScript", "Next.js", "Python", "FastAPI"],
      partiallyMatchedSkills: [],
      missingSkills: ["Kubernetes"],
      extractedKeywords: ["fastapi", "typescript"],
      missingKeywords: ["kubernetes"],
      experienceAlignment: { score: 80, summary: "1 aligned role." },
      educationAlignment: { score: 92, summary: "B.Tech CS." },
      strengths: ["Full-stack alignment."],
      weaknesses: ["Missing Kubernetes."],
      missingInformation: [],
      skillGaps: [
        {
          skill: "Kubernetes",
          priority: "preferred",
          learningTopics: ["Pods & Services"],
          practicalProject: "Containerize FastAPI on kind.",
        },
      ],
      recommendations: [],
    });

    vi.spyOn(AnalysisModel, "create").mockImplementationOnce(async (doc: Record<string, unknown>) => {
      const saved = {
        ...doc,
        _id: matchAnalysisId,
        createdAt: new Date("2026-12-05T11:25:00.000Z"),
      };
      storedAnalyses.set(matchAnalysisId.toString(), saved);
      return saved as never;
    });

    const matchRes = await matchJobPost(
      new NextRequest("http://localhost:3000/api/ai/match-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: resumeId.toString(),
          jobTitle: "Full-Stack Engineer",
          companyName: "Vertex Labs",
          requiredSkills: "TypeScript, Next.js, Python, FastAPI",
          preferredSkills: "Kubernetes",
          description:
            "Build TypeScript Next.js frontends and Python FastAPI APIs deployed on Kubernetes.",
        }),
      })
    );
    expect(matchRes.status).toBe(201);

    // 6. Enhance Job Match with AI Recommendations
    vi.spyOn(AnalysisModel, "findById").mockImplementation((id: unknown) => {
      const found = storedAnalyses.get(String(id)) ?? null;
      return { lean: vi.fn().mockResolvedValue(found) } as never;
    });
    vi.spyOn(aiClient, "generateAiRecommendationsViaAiService").mockResolvedValueOnce({
      provider: "gemini",
      model: "gemini-2.0-flash",
      recommendations: [
        {
          id: "rec_1",
          section: "Summary",
          priority: "high",
          original: "Software Engineer building TypeScript and Python FastAPI platforms.",
          improved: "Full-Stack Engineer delivering Next.js & FastAPI services with 35% lower API latency.",
          reason: "Leads with quantified achievement.",
        },
      ],
      skillGaps: [
        {
          skill: "Kubernetes",
          priority: "preferred",
          learningTopics: ["Helm charts & readiness probes"],
          practicalProject: "Deploy FastAPI service locally on minikube.",
        },
      ],
      strengths: ["Verified 35% API latency improvement"],
      securityWarnings: [],
    });
    vi.spyOn(AnalysisModel, "findOneAndUpdate").mockImplementationOnce(
      (filter: unknown, update: unknown) => {
        const id = (filter as { _id: Types.ObjectId })._id;
        const current = storedAnalyses.get(String(id))!;
        const setFields = (update as { $set: Record<string, unknown> }).$set;
        const next = { ...current, ...setFields };
        storedAnalyses.set(String(id), next);
        return { lean: vi.fn().mockResolvedValue(next) } as never;
      }
    );

    const recRes = await recommendationsPost(
      new NextRequest("http://localhost:3000/api/ai/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysisId: matchAnalysisId.toString() }),
      })
    );
    const recJson = await recRes.json();
    expect(recRes.status).toBe(200);
    expect(recJson.data.provider).toBe("gemini");
    expect(recJson.data.analysis.recommendations).toHaveLength(1);

    // 7. Verify live dashboard aggregates reflect both persisted analyses
    const allStored = Array.from(storedAnalyses.values());
    vi.spyOn(ResumeModel, "countDocuments").mockResolvedValueOnce(1);
    vi.spyOn(AnalysisModel, "countDocuments").mockResolvedValueOnce(allStored.length);
    vi.spyOn(AnalysisModel, "aggregate").mockResolvedValueOnce([
      {
        overall: [{ totalAnalyses: 2, avgAll: 83 }],
        atsStats: [{ count: 1, avgScore: 81, firstScore: 81, lastScore: 81 }],
        matchStats: [{ count: 1, highestScore: 85 }],
        recentHistory: allStored.map((item) => ({
          title: item.title,
          analysisType: item.analysisType,
          overallScore: item.overallScore,
          createdAt: item.createdAt,
        })),
      },
    ] as never);
    vi.spyOn(AnalysisModel, "find").mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue([...allStored].reverse()),
            }),
            lean: vi.fn().mockResolvedValue([...allStored].reverse()),
          }),
        }),
      }),
    } as never);
    vi.spyOn(ResumeModel, "find").mockReturnValueOnce({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([resumeRecord]) }),
    } as never);
    vi.spyOn(JobDescriptionModel, "find").mockReturnValueOnce({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([jobRecord]) }),
    } as never);

    const dashRes = await dashboardGet();
    const dashJson = await dashRes.json();
    expect(dashRes.status).toBe(200);
    expect(dashJson.data.totalResumes).toBe(1);
    expect(dashJson.data.totalAnalyses).toBe(2);
    expect(dashJson.data.averageAtsScore).toBe(81);
    expect(dashJson.data.totalJobMatches).toBe(1);
    expect(dashJson.data.highestMatchScore).toBe(85);

    // 8. Delete one analysis
    vi.spyOn(AnalysisModel, "findOneAndDelete").mockImplementationOnce(
      ((filter: unknown) => {
        const id = (filter as { _id: Types.ObjectId })._id;
        const deleted = storedAnalyses.get(String(id));
        storedAnalyses.delete(String(id));
        return Promise.resolve(deleted) as never;
      }) as never
    );
    const delRes = await analysisDelete(
      new NextRequest(`http://localhost:3000/api/analyses/${atsAnalysisId.toString()}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: atsAnalysisId.toString() }) }
    );
    expect(delRes.status).toBe(200);
    expect(storedAnalyses.size).toBe(1);
  });
});
