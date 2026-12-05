import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { parsePaginationParams } from "@/lib/db/pagination";
import { listUserResumes } from "@/services/database";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireApiAuth();
    const pagination = parsePaginationParams(request.nextUrl.searchParams);
    const result = await listUserResumes(authUser.id, pagination);

    return NextResponse.json({
      success: true,
      data: {
        items: result.items.map((doc) => ({
          id: doc._id,
          title: doc.title,
          fileName: doc.fileName,
          fileType: doc.fileType,
          fileSizeBytes: doc.fileSizeBytes,
          parsedData: doc.parsedData,
          createdAt: doc.createdAt.toISOString(),
          updatedAt: doc.updatedAt.toISOString(),
        })),
        pagination: result.pagination,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
