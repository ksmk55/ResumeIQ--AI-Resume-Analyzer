import mongoose from "mongoose";
import { ConfigurationError } from "@/lib/db/ownership";
import { getServerEnv } from "@/lib/env";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  listenerAttached?: boolean;
}

declare global {
  var __resumeiqMongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__resumeiqMongooseCache ?? {
  conn: null,
  promise: null,
  listenerAttached: false,
};

if (!globalThis.__resumeiqMongooseCache) {
  globalThis.__resumeiqMongooseCache = cached;
}

function isValidMongoUri(uri: string): boolean {
  return uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://");
}

function ensureDisconnectListener(): void {
  if (
    !cached.listenerAttached &&
    typeof mongoose.connection?.on === "function"
  ) {
    cached.listenerAttached = true;
    mongoose.connection.on("disconnected", () => {
      cached.conn = null;
      cached.promise = null;
    });
  }
}

/**
 * Connect lazily to MongoDB Atlas / MongoDB using a process-wide cached singleton.
 * Safe for Next.js build evaluation, disconnect recovery, and concurrent serverless calls.
 */
export async function connectToDatabase(): Promise<typeof mongoose> {
  const readyState = mongoose.connection.readyState;
  if (cached.conn && readyState === 1) {
    return cached.conn;
  }

  // Clear stale cache entries if a prior connection dropped or is disconnecting
  if (cached.conn && (readyState === 0 || readyState === 3)) {
    cached.conn = null;
    cached.promise = null;
  }

  const { MONGODB_URI } = getServerEnv();
  if (!MONGODB_URI || !isValidMongoUri(MONGODB_URI)) {
    throw new ConfigurationError(
      "MONGODB_URI is missing or does not use a valid mongodb:// or mongodb+srv:// scheme."
    );
  }

  ensureDisconnectListener();

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(MONGODB_URI, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((instance) => instance)
      .catch((err: unknown) => {
        cached.promise = null;
        cached.conn = null;
        throw err;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

/**
 * Disconnect cleanly and reset cache (primarily for tests and graceful shutdown).
 */
export async function disconnectFromDatabase(): Promise<void> {
  cached.promise = null;
  cached.conn = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Inspect database configuration and current Mongoose connection readiness without connecting.
 */
export function getDatabaseStatus(): {
  configured: boolean;
  connected: boolean;
  readyState: number;
} {
  const { MONGODB_URI } = getServerEnv();
  const readyState = mongoose.connection.readyState;
  return {
    configured: Boolean(MONGODB_URI && isValidMongoUri(MONGODB_URI)),
    connected: readyState === 1,
    readyState,
  };
}
