import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/password";
import { handleApiError } from "@/lib/db/errors";
import { BadRequestError, ConflictError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validations/auth";
import { UserModel } from "@/models";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    enforceRateLimit(request, "auth:register", 10, 15 * 60 * 1000);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const parsed = registerSchema.parse(rawBody);
    const normalizedEmail = parsed.email.toLowerCase();

    await connectToDatabase();

    const existing = await UserModel.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      throw new ConflictError("An account with this email already exists.");
    }

    const passwordHash = await hashPassword(parsed.password);
    const createdUser = await UserModel.create({
      name: parsed.name,
      email: normalizedEmail,
      passwordHash,
      provider: "credentials",
      themePreference: "system",
    });

    metric("auth.register", 1, { outcome: "success" });

    return NextResponse.json(
      {
        success: true,
        data: {
          user: {
            id: createdUser._id.toString(),
            name: createdUser.name,
            email: createdUser.email,
            provider: createdUser.provider,
            themePreference: createdUser.themePreference,
            createdAt: createdUser.createdAt.toISOString(),
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    metric("auth.register", 1, { outcome: "error" });
    return handleApiError(error);
  } finally {
    metric("auth.register.duration_ms", performance.now() - startedAt);
  }
}
