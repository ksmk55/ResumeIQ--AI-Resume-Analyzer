import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  resumeUploadSchema,
  validateResumeBuffer,
} from "@/lib/validations/resume";
import { ResumeModel } from "@/models";
import { parseResumeDocumentViaAiService } from "@/services/ai-client";
import {
  deleteStoredResumeFile,
  storeResumeFile,
  type StoredResumeFile,
} from "@/services/storage";

function isUploadedFile(entry: FormDataEntryValue | null): entry is File {
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof (entry as File).arrayBuffer === "function" &&
    typeof (entry as File).name === "string"
  );
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();
  let storedFile: StoredResumeFile | null = null;
  let detectedType: "pdf" | "docx" | "unknown" = "unknown";

  try {
    const authUser = await requireApiAuth();
    enforceRateLimit(request, "resumes:upload", 20, 60 * 60 * 1000);

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new BadRequestError("Request must be multipart/form-data.");
    }

    const fileEntry = formData.get("file");
    if (!isUploadedFile(fileEntry)) {
      throw new BadRequestError("A PDF or DOCX resume file is required.");
    }

    const rawTitle = formData.get("title");
    const fallbackTitle = fileEntry.name
      .replace(/\.(pdf|docx)$/i, "")
      .replace(/[_-]+/g, " ")
      .trim();

    const parsedTitle = resumeUploadSchema.parse({
      title:
        typeof rawTitle === "string" && rawTitle.trim().length > 0
          ? rawTitle.trim()
          : fallbackTitle,
    });

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const validation = validateResumeBuffer(
      buffer,
      fileEntry.name,
      fileEntry.type
    );

    if (!validation.valid || !validation.fileType) {
      throw new BadRequestError(
        validation.error ?? "Invalid resume document."
      );
    }
    detectedType = validation.fileType;

    const mimeType =
      fileEntry.type ||
      (validation.fileType === "pdf"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

    const parsedDoc = await parseResumeDocumentViaAiService({
      buffer,
      fileName: fileEntry.name,
      mimeType,
    });

    storedFile = await storeResumeFile({
      userId: authUser.id,
      fileName: fileEntry.name,
      buffer,
      mimeType,
    });

    await connectToDatabase();

    const resumeDoc = await ResumeModel.create({
      userId: authUser.id,
      title: parsedTitle.title,
      fileName: fileEntry.name,
      fileType: validation.fileType,
      fileSizeBytes: buffer.byteLength,
      fileUrl: storedFile.fileUrl,
      storagePublicId: storedFile.storagePublicId,
      extractedText: parsedDoc.extractedText,
      parsedData: parsedDoc.parsedData,
    });

    metric("resumes.uploaded", 1, {
      outcome: "success",
      file_type: detectedType,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          resume: {
            id: resumeDoc._id.toString(),
            title: resumeDoc.title,
            fileName: resumeDoc.fileName,
            fileType: resumeDoc.fileType,
            fileSizeBytes: resumeDoc.fileSizeBytes,
            parsedData: resumeDoc.parsedData,
            keywords: parsedDoc.keywords,
            pageCount: parsedDoc.pageCount,
            wordCount: parsedDoc.wordCount,
            charCount: parsedDoc.charCount,
            securityWarnings: parsedDoc.securityWarnings,
            createdAt: resumeDoc.createdAt.toISOString(),
            updatedAt: resumeDoc.updatedAt.toISOString(),
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (storedFile) {
      await deleteStoredResumeFile(storedFile).catch(() => undefined);
    }
    metric("resumes.uploaded", 1, {
      outcome: "error",
      file_type: detectedType,
    });
    return handleApiError(error);
  } finally {
    metric("resumes.upload.duration_ms", performance.now() - startedAt);
  }
}
