// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResumeModel } from "@/models";
import { extractSkillsViaAiService } from "@/services/ai-client";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

import * as authModule from "@/lib/auth";
import { POST as parseResumePost } from "@/app/api/ai/parse-resume/route";

describe("Phase 6 NLP AI Client & /api/ai/parse-resume", () => {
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

  it("validates FastAPI skill extraction payload with Zod and rejects malformed outputs", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          technical_skills: ["Python", "FastAPI"],
          soft_skills: ["Communication"],
          keywords: ["fastapi", "python"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const result = await extractSkillsViaAiService("Python FastAPI communication", 10);
    expect(result.technicalSkills).toEqual(["Python", "FastAPI"]);
    expect(result.softSkills).toEqual(["Communication"]);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ technical_skills: "not-an-array" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      extractSkillsViaAiService("Python FastAPI communication")
    ).rejects.toThrow(/invalid skill extraction payload/i);
  });

  it("enforces auth and ownership, parses stored resume text, and persists parsedData", async () => {
    const ownerId = new Types.ObjectId();
    const attackerId = new Types.ObjectId().toString();
    const resumeId = new Types.ObjectId();

    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const unauth = await parseResumePost(
      new NextRequest("http://localhost:3000/api/ai/parse-resume", {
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

    const leanMock = vi.fn().mockResolvedValue({
      _id: resumeId,
      userId: ownerId,
      extractedText: "Aarav Sharma Python FastAPI developer",
    });
    vi.spyOn(ResumeModel, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: leanMock }),
      lean: leanMock,
    } as never);

    const forbidden = await parseResumePost(
      new NextRequest("http://localhost:3000/api/ai/parse-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resumeId.toString() }),
      })
    );
    expect(forbidden.status).toBe(403);

    // Owner succeeds & updates MongoDB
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

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          parsed_data: {
            full_name: "Aarav Sharma",
            email: "aarav@example.com",
            phone: null,
            location: "Bengaluru, India",
            linkedin_url: null,
            github_url: null,
            summary: "Full-stack developer",
            technical_skills: ["Python", "FastAPI"],
            soft_skills: ["Communication"],
            education: [{ institution: "NIT", degree: "B.Tech" }],
            experience: [
              {
                company: "CloudScale",
                title: "Engineer",
                highlights: ["Built API"],
              },
            ],
            projects: [],
            certifications: ["AWS CCP"],
          },
          keywords: ["fastapi", "python"],
          security_warnings: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const updateSpy = vi
      .spyOn(ResumeModel, "findByIdAndUpdate")
      .mockResolvedValueOnce({} as never);

    const okRes = await parseResumePost(
      new NextRequest("http://localhost:3000/api/ai/parse-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resumeId.toString() }),
      })
    );
    const json = await okRes.json();

    expect(okRes.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.parsedData.technicalSkills).toEqual(["Python", "FastAPI"]);
    expect(json.data.keywords).toEqual(["fastapi", "python"]);
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });
});
