import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isValidObjectId, UnauthorizedError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { UserModel } from "@/models";
import type { ThemePreference } from "@/types";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  provider: "credentials" | "google";
  themePreference: ThemePreference;
}

async function verifyActiveSessionTokenVersion(
  userId: string,
  tokenVersion: number | undefined
): Promise<boolean> {
  if (typeof tokenVersion !== "number") {
    return true;
  }
  if (!isValidObjectId(userId)) {
    return false;
  }
  await connectToDatabase();
  const user = await UserModel.findById(userId).select("tokenVersion").lean();
  if (!user) {
    return false;
  }
  return (user.tokenVersion ?? 0) === tokenVersion;
}

/**
 * Enforce an authenticated session inside API Route Handlers.
 * Throws 401 UnauthorizedError if no valid session exists or session was revoked.
 */
export async function requireApiAuth(): Promise<AuthenticatedUser> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    throw new UnauthorizedError("Authentication required.");
  }

  const stillValid = await verifyActiveSessionTokenVersion(
    session.user.id,
    session.user.tokenVersion
  );
  if (!stillValid) {
    throw new UnauthorizedError("Session is no longer valid. Please sign in again.");
  }

  return {
    id: session.user.id,
    name: session.user.name ?? "User",
    email: session.user.email,
    provider: session.user.provider ?? "credentials",
    themePreference: session.user.themePreference ?? "system",
  };
}

/**
 * Enforce an authenticated session inside App Router Server Components.
 * Redirects unauthenticated visitors to /login.
 */
export async function requirePageAuth(
  callbackPath?: string
): Promise<AuthenticatedUser> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    const target = callbackPath
      ? `/login?callbackUrl=${encodeURIComponent(callbackPath)}`
      : "/login";
    redirect(target);
  }

  const stillValid = await verifyActiveSessionTokenVersion(
    session.user.id,
    session.user.tokenVersion
  ).catch(() => true);
  if (!stillValid) {
    const target = callbackPath
      ? `/login?callbackUrl=${encodeURIComponent(callbackPath)}`
      : "/login";
    redirect(target);
  }

  return {
    id: session.user.id,
    name: session.user.name ?? "User",
    email: session.user.email,
    provider: session.user.provider ?? "credentials",
    themePreference: session.user.themePreference ?? "system",
  };
}
