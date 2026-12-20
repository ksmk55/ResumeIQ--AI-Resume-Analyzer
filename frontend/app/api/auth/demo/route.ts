import { metric } from "@vercel/functions";
import { AuthError } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { signIn } from "@/lib/auth";
import {
  DEMO_ACCOUNTS,
  findDemoAccountByEmail,
  isDemoLoginEnabled,
} from "@/lib/auth/demo-accounts";
import { ensureDemoUserInDatabase } from "@/lib/auth/demo-seed";
import { handleApiError } from "@/lib/db/errors";
import { BadRequestError, ForbiddenError, UnauthorizedError } from "@/lib/db/ownership";
import { assertSameOriginRequest, enforceRateLimit } from "@/lib/rate-limit";

const demoLoginRequestSchema = z.object({
  email: z.string().trim().email().optional(),
});

export async function GET() {
  const enabled = isDemoLoginEnabled();

  return NextResponse.json({
    success: true,
    data: {
      enabled,
      accounts: enabled
        ? DEMO_ACCOUNTS.map((account) => ({
            id: account.id,
            role: account.role,
            name: account.name,
            email: account.email,
            description: account.description,
          }))
        : [],
    },
  });
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();
  let personaTag = "unknown";

  try {
    assertSameOriginRequest(request);
    enforceRateLimit(request, "auth:demo", 20, 15 * 60 * 1000);

    if (!isDemoLoginEnabled()) {
      throw new ForbiddenError("Demo login is disabled in this environment.");
    }

    let rawBody: unknown = {};
    const textBody = await request.text();
    if (textBody.trim().length > 0) {
      try {
        rawBody = JSON.parse(textBody);
      } catch {
        throw new BadRequestError("Request body must be valid JSON.");
      }
    }

    const parsed = demoLoginRequestSchema.parse(rawBody);
    const targetAccount = parsed.email
      ? findDemoAccountByEmail(parsed.email)
      : DEMO_ACCOUNTS[0];

    if (!targetAccount) {
      throw new BadRequestError("Requested email is not a configured demo account.");
    }
    personaTag = targetAccount.id;

    const user = await ensureDemoUserInDatabase(targetAccount);

    try {
      await signIn("credentials", {
        email: targetAccount.email,
        password: targetAccount.password,
        redirect: false,
      });
    } catch (err) {
      if (err instanceof AuthError) {
        throw new UnauthorizedError("Demo sign-in could not be completed.");
      }
      throw err;
    }

    metric("auth.demo_login", 1, { outcome: "success", persona: personaTag });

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
    metric("auth.demo_login", 1, { outcome: "error", persona: personaTag });
    return handleApiError(error);
  } finally {
    metric("auth.demo_login.duration_ms", performance.now() - startedAt);
  }
}
