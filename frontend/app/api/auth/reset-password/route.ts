import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { hashPassword, hashResetToken } from "@/lib/auth/password";
import { handleApiError } from "@/lib/db/errors";
import { BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import { resetPasswordApiSchema } from "@/lib/validations/auth";
import { UserModel } from "@/models";

export async function POST(request: NextRequest) {
  try {
    enforceRateLimit(request, "auth:reset-password", 8, 15 * 60 * 1000);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const parsed = resetPasswordApiSchema.parse(rawBody);
    const tokenHash = hashResetToken(parsed.token);

    await connectToDatabase();

    const user = await UserModel.findOne({
      resetTokenHash: tokenHash,
      resetTokenExpiresAt: { $gt: new Date() },
    }).select("+resetTokenHash +resetTokenExpiresAt +passwordHash");

    if (!user) {
      throw new BadRequestError("Reset token is invalid or has expired.");
    }

    user.passwordHash = await hashPassword(parsed.password);
    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;
    await user.save();

    metric("auth.password_reset_completed", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: {
        message: "Your password has been updated. You can now sign in.",
      },
    });
  } catch (error) {
    metric("auth.password_reset_completed", 1, { outcome: "error" });
    return handleApiError(error);
  }
}
