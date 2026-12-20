import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  MONGODB_URI: z.string().optional().default(""),
  AUTH_SECRET: z.string().optional().default(""),
  AUTH_URL: z.string().optional().default(""),
  AI_SERVICE_URL: z.string().url().default("http://localhost:8000"),
  AI_SERVICE_API_KEY: z.string().optional().default(""),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

const PLACEHOLDER_SECRETS = new Set([
  "dev-internal-secret",
  "dev-auth-secret-change-in-production",
  "replace-with-openssl-rand-base64-32",
  "replace-with-shared-internal-secret",
  "replace-with-internal-shared-secret",
  "changeme",
  "secret",
]);

export function isPlaceholderSecret(value: string | undefined | null): boolean {
  const normalized = (value ?? "").trim();
  if (!normalized) return true;
  return PLACEHOLDER_SECRETS.has(normalized.toLowerCase());
}

/**
 * Validate and return server environment configuration.
 * Uses safe defaults for optional service URLs during early initialization phases.
 */
export function getServerEnv(): ServerEnv {
  return serverEnvSchema.parse({
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    MONGODB_URI: process.env.MONGODB_URI,
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_URL: process.env.AUTH_URL,
    AI_SERVICE_URL: process.env.AI_SERVICE_URL || "http://localhost:8000",
    AI_SERVICE_API_KEY: process.env.AI_SERVICE_API_KEY,
  });
}
