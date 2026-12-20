import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { parsePaginationParams } from "@/lib/db/pagination";
import { listUserJobs } from "@/services/database";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireApiAuth();
    const pagination = parsePaginationParams(request.nextUrl.searchParams);
    const result = await listUserJobs(authUser.id, pagination);

    return NextResponse.json({
      success: true,
      data: {
        items: result.items.map((job) => ({
          id: job._id,
          jobTitle: job.jobTitle,
          companyName: job.companyName,
          description: job.description,
          requiredSkills: job.requiredSkills,
          preferredSkills: job.preferredSkills,
          createdAt: job.createdAt.toISOString(),
        })),
        pagination: result.pagination,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
