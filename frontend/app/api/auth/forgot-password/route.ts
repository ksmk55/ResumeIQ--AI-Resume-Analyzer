import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { generateResetToken } from "@/lib/auth/password";
import { handleApiError } from "@/lib/db/errors";
import { BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import { forgotPasswordSchema } from "@/lib/validations/auth";
import { UserModel } from "@/models";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, "auth:forgot-password", 5, 15 * 60 * 1000);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const parsed = forgotPasswordSchema.parse(rawBody);
    const normalizedEmail = parsed.email.toLowerCase();

    await connectToDatabase();
    const user = await UserModel.findOne({ email: normalizedEmail });

    // Perform constant-shape token generation regardless of account presence
    const { rawToken, tokenHash } = generateResetToken();

    if (user && user.provider === "credentials") {
      user.resetTokenHash = tokenHash;
      user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      await user.save();

      if (process.env.NODE_ENV === "development") {
        const appUrl =
          process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
        console.info(
          `[ResumeIQ Password Reset] Local dev reset URL generated: ${appUrl}/reset-password?token=${rawToken}`
        );
      }
    }

    metric("auth.password_reset_requested", 1, { outcome: "success" });

    // Always return generic success to prevent email enumeration
    return NextResponse.json({
      success: true,
      data: {
        message:
          "If an account exists for that email, password reset instructions have been prepared.",
      },
    });
  } catch (error) {
    metric("auth.password_reset_requested", 1, { outcome: "error" });
    return handleApiError(error);
  }
}
