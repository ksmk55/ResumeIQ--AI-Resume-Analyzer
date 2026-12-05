import { metric } from "@vercel/functions";
import { NextResponse } from "next/server";
import { signOut } from "@/lib/auth";
import { handleApiError } from "@/lib/db/errors";

export async function POST() {
  try {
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
