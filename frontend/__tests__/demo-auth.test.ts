// @vitest-environment node
import mongoose, { Types } from "mongoose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo-accounts";
import { clearRateLimitStore } from "@/lib/rate-limit";
import { ResumeModel, UserModel } from "@/models";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
  signIn: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn(),
  handlers: { GET: vi.fn(), POST: vi.fn() },
  isGoogleOAuthConfigured: vi.fn(() => false),
}));

import * as authModule from "@/lib/auth";
import { GET as demoGet, POST as demoPost } from "@/app/api/auth/demo/route";
import { POST as loginPost } from "@/app/api/auth/login/route";

describe("Demo User Accounts Backend API & Auto-Provisioning", () => {
  const originalMongoUri = process.env.MONGODB_URI;
  const originalDisable = process.env.DISABLE_DEMO_LOGIN;

  beforeEach(() => {
    clearRateLimitStore();
    delete process.env.DISABLE_DEMO_LOGIN;
    process.env.MONGODB_URI = "mongodb://localhost:27017/resumeiq-test";
    vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.MONGODB_URI = originalMongoUri;
    if (originalDisable === undefined) {
      delete process.env.DISABLE_DEMO_LOGIN;
    } else {
      process.env.DISABLE_DEMO_LOGIN = originalDisable;
    }
  });

  it("lists configured demo accounts via GET /api/auth/demo", async () => {
    const res = await demoGet();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.enabled).toBe(true);
    expect(json.data.accounts.length).toBeGreaterThanOrEqual(2);
    expect(json.data.accounts[0].email).toBe("demo@resumeiq.dev");
  });

  it("provisions demo user + sample resume on POST /api/auth/demo and signs in", async () => {
    const demoId = new Types.ObjectId();

    vi.spyOn(UserModel, "findOne").mockReturnValueOnce({
      select: vi.fn().mockResolvedValue(null),
    } as never);

    const createUserSpy = vi.spyOn(UserModel, "create").mockResolvedValueOnce({
      _id: demoId,
      name: DEMO_ACCOUNTS[0].name,
      email: DEMO_ACCOUNTS[0].email,
      provider: "credentials",
      themePreference: "system",
    } as never);

    const createResumeSpy = vi
      .spyOn(ResumeModel, "create")
      .mockResolvedValueOnce({ _id: new Types.ObjectId() } as never);

    const res = await demoPost(
      new NextRequest("http://localhost:3000/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: DEMO_ACCOUNTS[0].email }),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.user.email).toBe("demo@resumeiq.dev");
    expect(createUserSpy).toHaveBeenCalledTimes(1);
    expect(createResumeSpy).toHaveBeenCalledTimes(1);
    expect(authModule.signIn).toHaveBeenCalledWith("credentials", {
      email: DEMO_ACCOUNTS[0].email,
      password: DEMO_ACCOUNTS[0].password,
      redirect: false,
    });
  });

  it("rejects non-demo emails and respects DISABLE_DEMO_LOGIN", async () => {
    const badRes = await demoPost(
      new NextRequest("http://localhost:3000/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "someone-else@example.com" }),
      })
    );
    expect(badRes.status).toBe(400);

    process.env.DISABLE_DEMO_LOGIN = "true";
    const blockedRes = await demoPost(
      new NextRequest("http://localhost:3000/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
    );
    expect(blockedRes.status).toBe(403);
  });

  it("lazily seeds demo account when signing in via POST /api/auth/login", async () => {
    const demoId = new Types.ObjectId();

    // First lookup in login route finds null, second inside ensureDemoUserInDatabase finds null -> creates user
    vi.spyOn(UserModel, "findOne")
      .mockReturnValueOnce({
        select: vi.fn().mockResolvedValue(null),
      } as never)
      .mockReturnValueOnce({
        select: vi.fn().mockResolvedValue(null),
      } as never);

    const createUserSpy = vi.spyOn(UserModel, "create").mockImplementationOnce(
      async (doc: Record<string, unknown>) =>
        ({
          _id: demoId,
          ...doc,
        }) as never
    );
    vi.spyOn(ResumeModel, "create").mockResolvedValueOnce({} as never);

    const res = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: DEMO_ACCOUNTS[0].email,
          password: DEMO_ACCOUNTS[0].password,
        }),
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.user.email).toBe("demo@resumeiq.dev");
    expect(createUserSpy).toHaveBeenCalledTimes(1);
    expect(authModule.signIn).toHaveBeenCalledWith("credentials", {
      email: DEMO_ACCOUNTS[0].email,
      password: DEMO_ACCOUNTS[0].password,
      redirect: false,
    });
  });
});
