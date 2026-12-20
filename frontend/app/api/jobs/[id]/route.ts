import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { deleteOwnedJob, getOwnedJob } from "@/services/database";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireApiAuth();
    const { id } = await params;
    const job = await getOwnedJob(id, authUser.id);

    return NextResponse.json({
      success: true,
      data: {
        job: {
          id: job._id,
          jobTitle: job.jobTitle,
          companyName: job.companyName,
          description: job.description,
          requiredSkills: job.requiredSkills,
          preferredSkills: job.preferredSkills,
          createdAt: job.createdAt.toISOString(),
        },
      },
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
    const result = await deleteOwnedJob(id, authUser.id);

    metric("jobs.deleted", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    metric("jobs.deleted", 1, { outcome: "error" });
    return handleApiError(error);
  }
}
