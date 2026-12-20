import { metric } from "@vercel/functions";
import { AuthError } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { signIn } from "@/lib/auth";
import {
  findDemoAccountByEmail,
  isDemoLoginEnabled,
} from "@/lib/auth/demo-accounts";
import { ensureDemoUserInDatabase } from "@/lib/auth/demo-seed";
import { verifyPassword } from "@/lib/auth/password";
import { handleApiError } from "@/lib/db/errors";
import { BadRequestError, UnauthorizedError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { assertSameOriginRequest, enforceRateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations/auth";
import { UserModel } from "@/models";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    assertSameOriginRequest(request);
    enforceRateLimit(request, "auth:login", 15, 15 * 60 * 1000);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const parsed = loginSchema.parse(rawBody);
    const normalizedEmail = parsed.email.toLowerCase();

    await connectToDatabase();
    let user = await UserModel.findOne({ email: normalizedEmail }).select(
      "+passwordHash"
    );

    if (!user && isDemoLoginEnabled()) {
      const demoAccount = findDemoAccountByEmail(normalizedEmail);
      if (demoAccount && parsed.password === demoAccount.password) {
        user = await ensureDemoUserInDatabase(demoAccount);
      }
    }

    if (!user || !user.passwordHash) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const isMatch = await verifyPassword(parsed.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    try {
      await signIn("credentials", {
        email: normalizedEmail,
        password: parsed.password,
        redirect: false,
      });
    } catch (err) {
      if (err instanceof AuthError) {
        throw new UnauthorizedError("Invalid email or password.");
      }
      throw err;
    }

    metric("auth.login", 1, { outcome: "success", provider: "credentials" });

    return NextResponse.json({
      success: true,
      data: {
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          provider: user.provider,
          themePreference: user.themePreference,
        },
      },
    });
  } catch (error) {
    metric("auth.login", 1, { outcome: "error", provider: "credentials" });
    return handleApiError(error);
  } finally {
    metric("auth.login.duration_ms", performance.now() - startedAt);
  }
}
