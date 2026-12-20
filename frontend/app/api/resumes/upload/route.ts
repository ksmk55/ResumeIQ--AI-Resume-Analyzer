import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { AppError, BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  MAX_RESUME_SIZE_BYTES,
  resumeUploadSchema,
  sanitizeResumeFileName,
  validateResumeBuffer,
} from "@/lib/validations/resume";
import { ResumeModel } from "@/models";
import { parseResumeDocumentViaAiService } from "@/services/ai-client";
import {
  deleteStoredResumeFile,
  storeResumeFile,
  type StoredResumeFile,
} from "@/services/storage";

const MAX_MULTIPART_CONTENT_LENGTH = MAX_RESUME_SIZE_BYTES + 1024 * 1024;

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
    enforceRateLimit(request, "resumes:upload", 20, 60 * 60 * 1000, authUser.id);

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_MULTIPART_CONTENT_LENGTH
      ) {
        throw new AppError(
          "Upload payload exceeds the 5 MB file limit.",
          413,
          "PAYLOAD_TOO_LARGE"
        );
      }
    }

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

    if (fileEntry.size === 0) {
      throw new BadRequestError("The uploaded file is empty.");
    }
    if (fileEntry.size > MAX_RESUME_SIZE_BYTES) {
      throw new AppError(
        "File size exceeds the 5 MB limit.",
        413,
        "PAYLOAD_TOO_LARGE"
      );
    }

    const safeFileName = sanitizeResumeFileName(fileEntry.name);
    const rawTitle = formData.get("title");
    const fallbackTitle =
      safeFileName
        .replace(/\.(pdf|docx)$/i, "")
        .replace(/[_-]+/g, " ")
        .trim()
        .slice(0, 100) || "Untitled Resume";

    const parsedTitle = resumeUploadSchema.parse({
      title:
        typeof rawTitle === "string" && rawTitle.trim().length > 0
          ? rawTitle.trim()
          : fallbackTitle,
    });

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const validation = validateResumeBuffer(
      buffer,
      safeFileName,
      fileEntry.type
    );

    if (!validation.valid || !validation.fileType) {
      throw new BadRequestError(
        validation.error ?? "Invalid resume document."
      );
    }
    detectedType = validation.fileType;

    // Verify DB reachability before incurring parsing & storage I/O
    await connectToDatabase();

    const mimeType =
      fileEntry.type ||
      (validation.fileType === "pdf"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

    const parsedDoc = await parseResumeDocumentViaAiService({
      buffer,
      fileName: safeFileName,
      mimeType,
    });

    storedFile = await storeResumeFile({
      userId: authUser.id,
      fileName: safeFileName,
      buffer,
      mimeType,
    });

    const resumeDoc = await ResumeModel.create({
      userId: authUser.id,
      title: parsedTitle.title,
      fileName: safeFileName,
      fileType: validation.fileType,
      fileSizeBytes: buffer.byteLength,
      pageCount: Math.max(1, parsedDoc.pageCount),
      fileUrl: storedFile.fileUrl,
      storagePublicId: storedFile.storagePublicId,
      extractedText: parsedDoc.extractedText,
      securityWarnings: parsedDoc.securityWarnings,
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
            pageCount: resumeDoc.pageCount ?? parsedDoc.pageCount,
            parsedData: resumeDoc.parsedData,
            keywords: parsedDoc.keywords,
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
