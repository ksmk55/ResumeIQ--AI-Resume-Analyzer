import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { UnauthorizedError } from "@/lib/db/ownership";
import type { ThemePreference } from "@/types";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  provider: "credentials" | "google";
  themePreference: ThemePreference;
}

/**
 * Enforce an authenticated session inside API Route Handlers.
 * Throws 401 UnauthorizedError if no valid session exists.
 */
export async function requireApiAuth(): Promise<AuthenticatedUser> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    throw new UnauthorizedError("Authentication required.");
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

  return {
    id: session.user.id,
    name: session.user.name ?? "User",
    email: session.user.email,
    provider: session.user.provider ?? "credentials",
    themePreference: session.user.themePreference ?? "system",
  };
}
