import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { parsePaginationParams } from "@/lib/db/pagination";
import { listUserResumes } from "@/services/database";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireApiAuth();
    const params = request.nextUrl.searchParams;
    const pagination = parsePaginationParams(params);
    const search = params.get("search") ?? undefined;
    const result = await listUserResumes(authUser.id, pagination, { search });

    return NextResponse.json({
      success: true,
      data: {
        items: result.items.map((doc) => ({
          id: doc._id,
          title: doc.title,
          fileName: doc.fileName,
          fileType: doc.fileType,
          fileSizeBytes: doc.fileSizeBytes,
          pageCount: doc.pageCount ?? 1,
          securityWarnings: doc.securityWarnings ?? [],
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
