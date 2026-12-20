import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { signOut } from "@/lib/auth";
import { handleApiError } from "@/lib/db/errors";
import { assertSameOriginRequest } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  try {
    assertSameOriginRequest(request);
    await signOut({ redirect: false });
    metric("auth.logout", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: { loggedOut: true },
    });
  } catch (error) {
    metric("auth.logout", 1, { outcome: "error" });
    return handleApiError(error);
  }
}
