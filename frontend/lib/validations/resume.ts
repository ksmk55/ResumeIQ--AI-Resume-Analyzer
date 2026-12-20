import { z } from "zod";

export const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_RESUME_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const ALLOWED_RESUME_EXTENSIONS = [".pdf", ".docx"] as const;

export const resumeUploadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Resume title must be at least 2 characters")
    .max(100, "Resume title must be 100 characters or less"),
});

export type ResumeUploadInput = z.infer<typeof resumeUploadSchema>;

export interface FileValidationResult {
  valid: boolean;
  fileType?: "pdf" | "docx";
  error?: string;
}

/**
 * Validate a candidate resume File on the client by extension, MIME type, and size limit.
 */
export function validateResumeFile(file: File): FileValidationResult {
  const lowerName = file.name.toLowerCase();
  const hasPdfExt = lowerName.endsWith(".pdf");
  const hasDocxExt = lowerName.endsWith(".docx");

  if (!hasPdfExt && !hasDocxExt) {
    return {
      valid: false,
      error: "Only .pdf and .docx files are supported.",
    };
  }

  if (
    file.type &&
    !ALLOWED_RESUME_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_RESUME_MIME_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      error: "Unsupported file MIME type. Please upload a valid PDF or DOCX document.",
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: "The selected file is empty.",
    };
  }

  if (file.size > MAX_RESUME_SIZE_BYTES) {
    return {
      valid: false,
      error: "File size exceeds the 5 MB limit.",
    };
  }

  return {
    valid: true,
    fileType: hasPdfExt ? "pdf" : "docx",
  };
}

/**
 * Server-side buffer validation verifying magic bytes (%PDF- or PK\x03\x04 ZIP header)
 * alongside extension and 5 MB size constraints.
 */
export function validateResumeBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType?: string
): FileValidationResult {
  const lowerName = fileName.toLowerCase();
  const hasPdfExt = lowerName.endsWith(".pdf");
  const hasDocxExt = lowerName.endsWith(".docx");

  if (!hasPdfExt && !hasDocxExt) {
    return {
      valid: false,
      error: "Only .pdf and .docx files are supported.",
    };
  }

  if (
    mimeType &&
    mimeType !== "application/octet-stream" &&
    !ALLOWED_RESUME_MIME_TYPES.includes(
      mimeType as (typeof ALLOWED_RESUME_MIME_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      error: "Unsupported Content-Type for resume upload.",
    };
  }

  if (buffer.byteLength === 0) {
    return {
      valid: false,
      error: "The uploaded file is empty.",
    };
  }

  if (buffer.byteLength > MAX_RESUME_SIZE_BYTES) {
    return {
      valid: false,
      error: "File size exceeds the 5 MB limit.",
    };
  }

  if (hasPdfExt) {
    const header = buffer.subarray(0, 16).toString("latin1").trimStart();
    if (!header.startsWith("%PDF-")) {
      return {
        valid: false,
        error: "File signature does not match a valid PDF document.",
      };
    }
    return { valid: true, fileType: "pdf" };
  }

  const isZipHeader =
    buffer.byteLength >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;

  if (!isZipHeader) {
    return {
      valid: false,
      error: "File signature does not match a valid DOCX document.",
    };
  }

  return { valid: true, fileType: "docx" };
}

export function sanitizeResumeFileName(fileName: string): string {
  const leaf = fileName.split(/[/\\]/).pop() ?? "";
  const cleaned = leaf.replace(/[^a-zA-Z0-9._-]/g, "_");
  return cleaned || "resume";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
