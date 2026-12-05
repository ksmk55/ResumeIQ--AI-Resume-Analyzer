import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { getDashboardAnalytics } from "@/services/database";

export async function GET() {
  try {
    const authUser = await requireApiAuth();
    const analytics = await getDashboardAnalytics(authUser.id);

    return NextResponse.json({
      success: true,
      data: analytics,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
