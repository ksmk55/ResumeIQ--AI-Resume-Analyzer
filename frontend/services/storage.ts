import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export interface StoredResumeFile {
  fileUrl: string;
  storagePublicId: string;
  provider: "cloudinary" | "local";
}

function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

function sanitizeStorageFileName(fileName: string): string {
  const base = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base || "resume";
}

function signCloudinaryParams(
  params: Record<string, string>,
  apiSecret: string
): string {
  const sortedQuery = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(`${sortedQuery}${apiSecret}`)
    .digest("hex");
}

/**
 * Store uploaded resume binary privately in Cloudinary (when configured)
 * or in a private non-public local directory (.uploads/) for development.
 */
export async function storeResumeFile(options: {
  userId: string;
  fileName: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<StoredResumeFile> {
  const safeName = sanitizeStorageFileName(options.fileName);
  const uniqueSuffix = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;

  if (isCloudinaryConfigured()) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY!.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET!.trim();

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = `resumeiq/resumes/${options.userId}`;
    const publicId = `${uniqueSuffix}_${safeName}`;
    const accessMode = "authenticated";

    const signature = signCloudinaryParams(
      {
        access_mode: accessMode,
        folder,
        public_id: publicId,
        timestamp,
      },
      apiSecret
    );

    const formData = new FormData();
    formData.append(
      "file",
      new Blob([new Uint8Array(options.buffer)], { type: options.mimeType }),
      safeName
    );
    formData.append("api_key", apiKey);
    formData.append("timestamp", timestamp);
    formData.append("folder", folder);
    formData.append("public_id", publicId);
    formData.append("access_mode", accessMode);
    formData.append("signature", signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/raw/upload`,
      {
        method: "POST",
        body: formData,
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!response.ok) {
      throw new Error(`Cloudinary upload failed with HTTP ${response.status}`);
    }

    const uploaded = (await response.json()) as {
      secure_url?: string;
      public_id?: string;
    };

    if (!uploaded.secure_url || !uploaded.public_id) {
      throw new Error("Cloudinary returned an incomplete upload payload");
    }

    return {
      fileUrl: uploaded.secure_url,
      storagePublicId: uploaded.public_id,
      provider: "cloudinary",
    };
  }

  // Private local storage outside public/ (never directly served over HTTP)
  const localRoot = path.resolve(process.cwd(), ".uploads", options.userId);
  await fs.mkdir(localRoot, { recursive: true });
  const storedName = `${uniqueSuffix}_${safeName}`;
  const fullPath = path.join(localRoot, storedName);
  await fs.writeFile(fullPath, options.buffer);

  return {
    fileUrl: `local://.uploads/${options.userId}/${storedName}`,
    storagePublicId: `${options.userId}/${storedName}`,
    provider: "local",
  };
}

/**
 * Remove a stored resume file from Cloudinary or private local disk when deleted.
 */
export async function deleteStoredResumeFile(options: {
  fileUrl: string;
  storagePublicId?: string | null;
}): Promise<void> {
  if (
    options.fileUrl.startsWith("local://") &&
    options.storagePublicId &&
    !options.storagePublicId.includes("..")
  ) {
    const localPath = path.resolve(
      process.cwd(),
      ".uploads",
      options.storagePublicId
    );
    await fs.rm(localPath, { force: true });
    return;
  }

  if (isCloudinaryConfigured() && options.storagePublicId) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY!.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET!.trim();
    const timestamp = Math.floor(Date.now() / 1000).toString();

    const signature = signCloudinaryParams(
      {
        public_id: options.storagePublicId,
        timestamp,
      },
      apiSecret
    );

    const body = new URLSearchParams({
      public_id: options.storagePublicId,
      api_key: apiKey,
      timestamp,
      signature,
    });

    await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/raw/destroy`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(10000),
    }).catch(() => undefined);
  }
}
