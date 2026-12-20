import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authConfig, isProtectedPath } from "@/lib/auth.config";
import {
  generateResetToken,
  hashPassword,
  hashResetToken,
  verifyPassword,
} from "@/lib/auth/password";
import { clearRateLimitStore, enforceRateLimit, RateLimitError } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/db/errors";
import { UserModel } from "@/models";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

vi.mock("@/services/database", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/services/database")>();
  return {
    ...original,
    deleteUserAccountData: vi.fn(),
  };
});

import * as authModule from "@/lib/auth";
import * as dbService from "@/services/database";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  DELETE as profileDelete,
  GET as profileGet,
  PATCH as profilePatch,
} from "@/app/api/profile/route";

describe("Phase 4 Authentication, Security & Protected Routes", () => {
  const originalMongoUri = process.env.MONGODB_URI;

  beforeEach(() => {
    clearRateLimitStore();
    process.env.MONGODB_URI = "mongodb://localhost:27017/resumeiq-test";
    vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.MONGODB_URI = originalMongoUri;
  });

  it("hashes and verifies passwords and reset tokens securely", async () => {
    const hash = await hashPassword("StrongPass1");
    expect(hash).not.toBe("StrongPass1");
    expect(hash.startsWith("$2")).toBe(true);
    await expect(verifyPassword("StrongPass1", hash)).resolves.toBe(true);
    await expect(verifyPassword("WrongPass1", hash)).resolves.toBe(false);

    const { rawToken, tokenHash } = generateResetToken();
    expect(rawToken).toHaveLength(64);
    expect(tokenHash).toBe(hashResetToken(rawToken));
    expect(tokenHash).not.toBe(rawToken);
  });

  it("protects authenticated workspace paths and permits public routes", () => {
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/resumes/upload")).toBe(true);
    expect(isProtectedPath("/analysis/anl_01")).toBe(true);
    expect(isProtectedPath("/jobs")).toBe(true);
    expect(isProtectedPath("/history")).toBe(true);
    expect(isProtectedPath("/settings")).toBe(true);
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/api/health")).toBe(false);

    const authorizedCb = authConfig.callbacks?.authorized;
    expect(authorizedCb).toBeDefined();

    const unauthReq = new NextRequest("http://localhost:3000/dashboard");
    expect(authorizedCb!({ auth: null, request: unauthReq })).toBe(false);

    const authedReq = new NextRequest("http://localhost:3000/dashboard");
    expect(
      authorizedCb!({
        auth: {
          user: {
            id: "usr_1",
            name: "Aarav",
            email: "aarav@example.com",
            provider: "credentials",
            themePreference: "system",
          },
          expires: "2099-01-01T00:00:00.000Z",
        },
        request: authedReq,
      })
    ).toBe(true);
  });

  it("enforces sliding rate limits per IP and bucket", () => {
    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.10" },
    });

    enforceRateLimit(req, "test:bucket", 2, 60_000);
    enforceRateLimit(req, "test:bucket", 2, 60_000);
    expect(() => enforceRateLimit(req, "test:bucket", 2, 60_000)).toThrow(
      RateLimitError
    );
  });

  it("registers a new credentials user, rejects duplicates, and hides passwordHash", async () => {
    const leanMock = vi.fn().mockResolvedValueOnce(null);
    vi.spyOn(UserModel, "findOne").mockReturnValue({
      lean: leanMock,
    } as unknown as ReturnType<typeof UserModel.findOne>);

    const createdId = new Types.ObjectId();
    vi.spyOn(UserModel, "create").mockResolvedValueOnce({
      _id: createdId,
      name: "Aarav Sharma",
      email: "aarav@example.com",
      provider: "credentials",
      themePreference: "system",
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
    } as unknown as Awaited<ReturnType<typeof UserModel.create>>);

    const req = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Aarav Sharma",
        email: "Aarav@Example.com",
        password: "Password1",
        confirmPassword: "Password1",
      }),
    });

    const res = await registerPost(req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.data.user.email).toBe("aarav@example.com");
    expect(json.data.user.passwordHash).toBeUndefined();

    // Duplicate email rejected with 409
    vi.spyOn(UserModel, "findOne").mockReturnValueOnce({
      lean: vi.fn().mockResolvedValueOnce({ _id: createdId }),
    } as unknown as ReturnType<typeof UserModel.findOne>);

    const dupRes = await registerPost(
      new NextRequest("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Aarav Sharma",
          email: "aarav@example.com",
          password: "Password1",
          confirmPassword: "Password1",
        }),
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it("validates login credentials and calls Auth.js signIn", async () => {
    const storedHash = await hashPassword("Password1");
    const userId = new Types.ObjectId();

    vi.spyOn(UserModel, "findOne").mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: userId,
        name: "Aarav Sharma",
        email: "aarav@example.com",
        passwordHash: storedHash,
        provider: "credentials",
        themePreference: "dark",
      }),
    } as unknown as ReturnType<typeof UserModel.findOne>);

    const badRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aarav@example.com",
          password: "WrongPassword1",
        }),
      })
    );
    expect(badRes.status).toBe(401);

    const okRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aarav@example.com",
          password: "Password1",
        }),
      })
    );
    const okJson = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okJson.data.user.email).toBe("aarav@example.com");
    expect(authModule.signIn).toHaveBeenCalledWith("credentials", {
      email: "aarav@example.com",
      password: "Password1",
      redirect: false,
    });
  });

  it("blocks unauthenticated profile requests and allows authenticated profile updates/deletions", async () => {
    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const unauthGet = await profileGet();
    expect(unauthGet.status).toBe(401);

    const userId = new Types.ObjectId().toString();
    vi.mocked(authModule.auth).mockResolvedValue({
      user: {
        id: userId,
        name: "Aarav Sharma",
        email: "aarav@example.com",
        provider: "credentials",
        themePreference: "system",
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);

    const saveMock = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(UserModel, "findById").mockResolvedValueOnce({
      _id: new Types.ObjectId(userId),
      name: "Aarav Sharma",
      email: "aarav@example.com",
      provider: "credentials",
      profileImage: null,
      themePreference: "system",
      createdAt: new Date("2026-12-05T10:00:00.000Z"),
      updatedAt: new Date("2026-12-05T10:00:00.000Z"),
      save: saveMock,
    } as never);

    const patchRes = await profilePatch(
      new NextRequest("http://localhost:3000/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Aarav S.",
          themePreference: "dark",
        }),
      })
    );
    const patchJson = await patchRes.json();
    expect(patchRes.status).toBe(200);
    expect(patchJson.data.profile.name).toBe("Aarav S.");
    expect(patchJson.data.profile.themePreference).toBe("dark");
    expect(saveMock).toHaveBeenCalledTimes(1);

    const badDelete = await profileDelete(
      new NextRequest("http://localhost:3000/api/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "NOPE" }),
      })
    );
    expect(badDelete.status).toBe(400);

    const okDelete = await profileDelete(
      new NextRequest("http://localhost:3000/api/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "DELETE" }),
      })
    );
    expect(okDelete.status).toBe(200);
    expect(dbService.deleteUserAccountData).toHaveBeenCalledWith(userId);
  });

  it("provides a development-only fallback secret so /api/auth/session does not throw MissingSecret", () => {
    expect(authConfig.secret).toBeTruthy();
  });

  it("includes Retry-After header on RateLimitError and blocks revoked tokenVersion sessions", async () => {
    const rateRes = handleApiError(new RateLimitError(42));
    expect(rateRes.status).toBe(429);
    expect(rateRes.headers.get("Retry-After")).toBe("42");

    const userId = new Types.ObjectId().toString();
    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: {
        id: userId,
        name: "Stale User",
        email: "stale@example.com",
        provider: "credentials",
        themePreference: "system",
        tokenVersion: 0,
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as never);
    vi.spyOn(UserModel, "findById").mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: userId, tokenVersion: 1 }),
      }),
    } as never);

    const revokedRes = await profileGet();
    expect(revokedRes.status).toBe(401);
  });
});
