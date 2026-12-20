import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { signOut } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import {
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  deleteAccountSchema,
  profilePatchSchema,
} from "@/lib/validations/settings";
import { UserModel } from "@/models";
import { deleteUserAccountData } from "@/services/database";

export async function GET() {
  try {
    const authUser = await requireApiAuth();
    await connectToDatabase();

    const user = await UserModel.findById(authUser.id).lean();
    if (!user) {
      throw new NotFoundError("Account not found.");
    }

    return NextResponse.json({
      success: true,
      data: {
        profile: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          provider: user.provider,
          profileImage: user.profileImage ?? null,
          themePreference: user.themePreference,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authUser = await requireApiAuth();
    enforceRateLimit(request, "profile:patch", 15, 15 * 60 * 1000, authUser.id);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const parsed = profilePatchSchema.parse(rawBody);
    await connectToDatabase();

    const query = UserModel.findById(authUser.id);
    if (parsed.newPassword) {
      query.select("+passwordHash");
    }

    const user = await query;
    if (!user) {
      throw new NotFoundError("Account not found.");
    }

    if (parsed.name !== undefined) {
      user.name = parsed.name;
    }

    if (parsed.themePreference !== undefined) {
      user.themePreference = parsed.themePreference;
    }

    if (parsed.newPassword) {
      if (user.provider !== "credentials" || !user.passwordHash) {
        throw new BadRequestError(
          "Password changes are only available for email/password accounts."
        );
      }
      const validCurrent = await verifyPassword(
        parsed.currentPassword ?? "",
        user.passwordHash
      );
      if (!validCurrent) {
        throw new UnauthorizedError("Current password is incorrect.");
      }
      user.passwordHash = await hashPassword(parsed.newPassword);
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    }

    await user.save();
    metric("profile.updated", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: {
        profile: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          provider: user.provider,
          profileImage: user.profileImage ?? null,
          themePreference: user.themePreference,
          tokenVersion: user.tokenVersion ?? 0,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
      },
    });
  } catch (error) {
    metric("profile.updated", 1, { outcome: "error" });
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authUser = await requireApiAuth();
    enforceRateLimit(request, "profile:delete", 5, 15 * 60 * 1000, authUser.id);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    deleteAccountSchema.parse(rawBody);
    await deleteUserAccountData(authUser.id);

    try {
      await signOut({ redirect: false });
    } catch {
      // Ignore cookie-clear errors when invoked outside Next cookie context
    }

    metric("profile.deleted", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: { deleted: true },
    });
  } catch (error) {
    metric("profile.deleted", 1, { outcome: "error" });
    return handleApiError(error);
  }
}
