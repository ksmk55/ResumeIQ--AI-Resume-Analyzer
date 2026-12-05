import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import {
  deleteOwnedAnalysis,
  getOwnedAnalysisSummary,
} from "@/services/database";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireApiAuth();
    const { id } = await params;
    const analysis = await getOwnedAnalysisSummary(id, authUser.id);

    return NextResponse.json({
      success: true,
      data: { analysis },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireApiAuth();
    const { id } = await params;
    const result = await deleteOwnedAnalysis(id, authUser.id);

    metric("analyses.deleted", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    metric("analyses.deleted", 1, { outcome: "error" });
    return handleApiError(error);
  }
}
