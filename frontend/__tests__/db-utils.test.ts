import mongoose, { Types } from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { handleApiError } from "@/lib/db/errors";
import {
  assertResourceOwnership,
  assertValidObjectId,
  ForbiddenError,
  isValidObjectId,
  UnauthorizedError,
} from "@/lib/db/ownership";
import {
  buildPaginationMeta,
  MAX_LIMIT,
  parsePaginationParams,
} from "@/lib/db/pagination";
import {
  connectToDatabase,
  disconnectFromDatabase,
  getDatabaseStatus,
} from "@/lib/mongodb";
import { ResumeModel } from "@/models";
import { getOwnedResume } from "@/services/database";

describe("Phase 3 Database Utilities & Connection Management", () => {
  const originalMongoUri = process.env.MONGODB_URI;

  afterEach(async () => {
    vi.restoreAllMocks();
    process.env.MONGODB_URI = originalMongoUri;
    await disconnectFromDatabase();
  });

  it("throws ConfigurationError when MONGODB_URI is missing or invalid", async () => {
    process.env.MONGODB_URI = "";
    await expect(connectToDatabase()).rejects.toThrow(/MONGODB_URI/i);
    expect(getDatabaseStatus().configured).toBe(false);

    process.env.MONGODB_URI = "http://invalid-scheme";
    await expect(connectToDatabase()).rejects.toThrow(/MONGODB_URI/i);
    expect(getDatabaseStatus().configured).toBe(false);
  });

  it("caches and reuses Mongoose connections across repeated calls", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/resumeiq-test";
    const connectSpy = vi
      .spyOn(mongoose, "connect")
      .mockResolvedValue(mongoose);

    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);

    await connectToDatabase();
    await connectToDatabase();

    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(getDatabaseStatus()).toEqual({
      configured: true,
      connected: true,
      readyState: 1,
    });
  });

  it("parses pagination params with safe upper bounds and calculates metadata", () => {
    const params = parsePaginationParams(
      new URLSearchParams("page=3&limit=999")
    );
    expect(params).toEqual({
      page: 3,
      limit: MAX_LIMIT,
      skip: 2 * MAX_LIMIT,
    });

    expect(buildPaginationMeta(55, 2, 20)).toEqual({
      page: 2,
      limit: 20,
      total: 55,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });

  it("enforces strict ObjectId syntax and resource ownership", () => {
    const validId = new Types.ObjectId().toString();
    const otherId = new Types.ObjectId().toString();

    expect(isValidObjectId(validId)).toBe(true);
    expect(isValidObjectId("invalid12345")).toBe(false);
    expect(() => assertValidObjectId("not-an-id", "resume")).toThrow();

    expect(() => assertResourceOwnership(validId, validId, "resume")).not.toThrow();
    expect(() => assertResourceOwnership(validId, otherId, "resume")).toThrow(
      ForbiddenError
    );
    expect(() => assertResourceOwnership(validId, "", "resume")).toThrow(
      UnauthorizedError
    );
  });

  it("maps Zod, Mongoose, duplicate-key, and internal errors without leaking secrets", async () => {
    const zodResult = z.object({ email: z.string().email() }).safeParse({
      email: "bad",
    });
    expect(zodResult.success).toBe(false);
    if (!zodResult.success) {
      const res = handleApiError(zodResult.error);
      const json = await res.json();
      expect(res.status).toBe(400);
      expect(json.error.code).toBe("VALIDATION_ERROR");
      expect(json.error.details.email).toBeDefined();
    }

    const dupRes = handleApiError({ code: 11000, keyPattern: { email: 1 } });
    const dupJson = await dupRes.json();
    expect(dupRes.status).toBe(409);
    expect(dupJson.error.code).toBe("DUPLICATE_RESOURCE");

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const internalRes = handleApiError(
      new Error("mongodb+srv://secret-user:secret-pass@cluster.mongodb.net failed")
    );
    const internalJson = await internalRes.json();
    expect(internalRes.status).toBe(500);
    expect(internalJson.error.message).toBe("An unexpected server error occurred.");
    expect(JSON.stringify(internalJson)).not.toContain("secret-pass");
    expect(consoleSpy).toHaveBeenCalledTimes(1);
  });

  it("blocks access when a user queries another user's resume in getOwnedResume", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/resumeiq-test";
    vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    vi.spyOn(mongoose.connection, "readyState", "get").mockReturnValue(1);

    const ownerId = new Types.ObjectId();
    const attackerId = new Types.ObjectId().toString();
    const resumeId = new Types.ObjectId();

    const leanMock = vi.fn().mockResolvedValue({
      _id: resumeId,
      userId: ownerId,
      title: "Private Resume",
    });
    const selectMock = vi.fn().mockReturnValue({ lean: leanMock });
    vi.spyOn(ResumeModel, "findById").mockReturnValue({
      select: selectMock,
      lean: leanMock,
    } as unknown as ReturnType<typeof ResumeModel.findById>);

    await expect(getOwnedResume(resumeId.toString(), attackerId)).rejects.toThrow(
      ForbiddenError
    );

    const owned = await getOwnedResume(resumeId.toString(), ownerId.toString());
    expect(owned.title).toBe("Private Resume");
  });
});
