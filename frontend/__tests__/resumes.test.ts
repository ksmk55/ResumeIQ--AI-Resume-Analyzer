// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/lib/db/ownership";
import { validateResumeBuffer } from "@/lib/validations/resume";
import { AnalysisModel, ResumeModel } from "@/models";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

vi.mock("@/services/ai-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/services/ai-client")>();
  return {
    ...original,
    parseResumeDocumentViaAiService: vi.fn(),
  };
});

vi.mock("@/services/storage", () => ({
  storeResumeFile: vi.fn(),
  deleteStoredResumeFile: vi.fn().mockResolvedValue(undefined),
}));

import * as authModule from "@/lib/auth";
import * as aiClient from "@/services/ai-client";
import * as storageService from "@/services/storage";
import { POST as uploadResumePost } from "@/app/api/resumes/upload/route";
import { GET as listResumesGet } from "@/app/api/resumes/route";
import {
  DELETE as deleteResume,
  GET as getResumeById,
} from "@/app/api/resumes/[id]/route";

describe("Phase 5 Resume Upload, Magic-Byte Validation & Ownership APIs", () => {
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

  it("validates PDF and DOCX magic bytes and rejects spoofed buffers", () => {
    const validPdf = Buffer.from("%PDF-1.7\n1 0 obj", "latin1");
    expect(
      validateResumeBuffer(validPdf, "resume.pdf", "application/pdf")
    ).toEqual({ valid: true, fileType: "pdf" });

    const validDocx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(
      validateResumeBuffer(
        validDocx,
        "resume.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      )
    ).toEqual({ valid: true, fileType: "docx" });

    const spoofedPdf = Buffer.from("plain text masquerading as pdf", "utf-8");
    expect(
      validateResumeBuffer(spoofedPdf, "fake.pdf", "application/pdf").valid
    ).toBe(false);

    const emptyPdf = Buffer.alloc(0);
    expect(validateResumeBuffer(emptyPdf, "empty.pdf").valid).toBe(false);
  });

  it("rejects unauthenticated uploads and invalid file bytes in POST /api/resumes/upload", async () => {
    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const unauthReq = new NextRequest("http://localhost:3000/api/resumes/upload", {
      method: "POST",
    });
    const unauthRes = await uploadResumePost(unauthReq);
    expect(unauthRes.status).toBe(401);

    const userId = new Types.ObjectId().toString();
    vi.mocked(authModule.auth).mockResolvedValue({
      user: {
        id: userId,
        name: "Aarav",
        email: "aarav@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    const badForm = new FormData();
    badForm.append("title", "Spoofed File");
    badForm.append(
      "file",
      new File(["not a pdf"], "spoofed.pdf", { type: "application/pdf" })
    );

    const badRes = await uploadResumePost(
      new NextRequest("http://localhost:3000/api/resumes/upload", {
        method: "POST",
        body: badForm,
      })
    );
    expect(badRes.status).toBe(400);
  });

  it("extracts text via AI service, stores file privately, and saves ResumeModel on valid upload", async () => {
    const userId = new Types.ObjectId().toString();
    vi.mocked(authModule.auth).mockResolvedValue({
      user: {
        id: userId,
        name: "Aarav",
        email: "aarav@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    vi.mocked(aiClient.parseResumeDocumentViaAiService).mockResolvedValueOnce({
      fileName: "Aarav_CV.pdf",
      fileType: "pdf",
      fileSizeBytes: 19,
      pageCount: 1,
      charCount: 42,
      wordCount: 6,
      extractedText: "Aarav Sharma aarav@example.com Python FastAPI",
      parsedData: {
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: null,
        location: null,
        linkedinUrl: null,
        githubUrl: null,
        summary: null,
        technicalSkills: ["Python", "FastAPI"],
        softSkills: [],
        education: [],
        experience: [],
        projects: [],
        certifications: [],
      },
      keywords: ["python", "fastapi"],
      securityWarnings: [],
    });

    vi.mocked(storageService.storeResumeFile).mockResolvedValueOnce({
      fileUrl: "local://.uploads/usr/test.pdf",
      storagePublicId: "usr/test.pdf",
      provider: "local",
    });

    const createdId = new Types.ObjectId();
    vi.spyOn(ResumeModel, "create").mockResolvedValueOnce({
      _id: createdId,
      title: "Aarav CV",
      fileName: "Aarav_CV.pdf",
      fileType: "pdf",
      fileSizeBytes: 19,
      parsedData: {
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: null,
        location: null,
        linkedinUrl: null,
        githubUrl: null,
        summary: null,
        technicalSkills: [],
        softSkills: [],
        education: [],
        experience: [],
        projects: [],
        certifications: [],
      },
      createdAt: new Date("2026-12-05T12:00:00.000Z"),
      updatedAt: new Date("2026-12-05T12:00:00.000Z"),
    } as never);

    const form = new FormData();
    form.append("title", "Aarav CV");
    form.append(
      "file",
      new File(["%PDF-1.7\n1 0 obj\n"], "Aarav_CV.pdf", {
        type: "application/pdf",
      })
    );

    const res = await uploadResumePost(
      new NextRequest("http://localhost:3000/api/resumes/upload", {
        method: "POST",
        body: form,
      })
    );
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.data.resume.title).toBe("Aarav CV");
    expect(json.data.resume.wordCount).toBe(6);
    expect(json.data.resume.fileUrl).toBeUndefined();
  });

  it("enforces ownership on GET /api/resumes/[id] and deletes stored files on DELETE", async () => {
    const ownerId = new Types.ObjectId();
    const attackerId = new Types.ObjectId().toString();
    const resumeId = new Types.ObjectId();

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
      title: "Private CV",
      fileName: "private.pdf",
      fileType: "pdf",
      fileSizeBytes: 1024,
      fileUrl: "local://.uploads/owner/private.pdf",
      storagePublicId: "owner/private.pdf",
      parsedData: { technicalSkills: [] },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.spyOn(ResumeModel, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: leanMock }),
      lean: leanMock,
    } as never);

    const forbiddenRes = await getResumeById(
      new NextRequest(`http://localhost:3000/api/resumes/${resumeId}`),
      { params: Promise.resolve({ id: resumeId.toString() }) }
    );
    expect(forbiddenRes.status).toBe(403);

    // Now test owner DELETE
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

    vi.spyOn(AnalysisModel, "deleteMany").mockResolvedValueOnce({
      acknowledged: true,
      deletedCount: 0,
    } as never);
    vi.spyOn(ResumeModel, "findByIdAndDelete").mockResolvedValueOnce({} as never);

    const delRes = await deleteResume(
      new NextRequest(`http://localhost:3000/api/resumes/${resumeId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: resumeId.toString() }) }
    );
    expect(delRes.status).toBe(200);
    expect(storageService.deleteStoredResumeFile).toHaveBeenCalledWith({
      fileUrl: "local://.uploads/owner/private.pdf",
      storagePublicId: "owner/private.pdf",
    });

    // Also verify paginated GET /api/resumes requires auth
    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const listUnauth = await listResumesGet(
      new NextRequest("http://localhost:3000/api/resumes")
    );
    expect(listUnauth.status).toBe(401);
    expect(ForbiddenError).toBeDefined();
  });
});
