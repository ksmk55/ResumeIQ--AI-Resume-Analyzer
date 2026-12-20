import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { assertValidObjectId } from "@/lib/db/ownership";
import { AnalysisModel, ResumeModel } from "@/models";
import { getOwnedResume } from "@/services/database";
import { deleteStoredResumeFile } from "@/services/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireApiAuth();
    const { id } = await params;
    const includeExtractedText =
      request.nextUrl.searchParams.get("includeText") === "true";

    const resume = await getOwnedResume(id, authUser.id, {
      includeExtractedText,
    });

    return NextResponse.json({
      success: true,
      data: {
        resume: {
          id: resume._id,
          title: resume.title,
          fileName: resume.fileName,
          fileType: resume.fileType,
          fileSizeBytes: resume.fileSizeBytes,
          pageCount: resume.pageCount ?? 1,
          securityWarnings: resume.securityWarnings ?? [],
          parsedData: resume.parsedData,
          ...(includeExtractedText ? { extractedText: resume.extractedText } : {}),
          createdAt: resume.createdAt.toISOString(),
          updatedAt: resume.updatedAt.toISOString(),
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
    const resume = await getOwnedResume(id, authUser.id);
    const resumeObjectId = assertValidObjectId(id, "resume");
    const ownerObjectId = assertValidObjectId(authUser.id, "user");

    await Promise.all([
      AnalysisModel.deleteMany({
        userId: ownerObjectId,
        resumeId: resumeObjectId,
      }),
      ResumeModel.findOneAndDelete({
        _id: resumeObjectId,
        userId: ownerObjectId,
      }),
    ]);

    await deleteStoredResumeFile({
      fileUrl: resume.fileUrl,
      storagePublicId: resume.storagePublicId,
    }).catch(() => undefined);

    metric("resumes.deleted", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: { deleted: true, id },
    });
  } catch (error) {
    metric("resumes.deleted", 1, { outcome: "error" });
    return handleApiError(error);
  }
}
