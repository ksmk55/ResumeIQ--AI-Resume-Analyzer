import type { NextAuthConfig } from "next-auth";
import type { ThemePreference } from "@/types";

export const PROTECTED_ROUTE_PREFIXES = [
  "/dashboard",
  "/resumes",
  "/analysis",
  "/jobs",
  "/history",
  "/settings",
] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

declare global {
  var __resumeiqDevAuthWarned: boolean | undefined;
  var __resumeiqDevAuthSecret: string | undefined;
}

function generateEphemeralDevSecret(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${globalThis.crypto.randomUUID()}-${globalThis.crypto.randomUUID()}`;
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function resolveAuthSecret(): string | undefined {
  const configured =
    process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV !== "production") {
    if (!globalThis.__resumeiqDevAuthSecret) {
      globalThis.__resumeiqDevAuthSecret = generateEphemeralDevSecret();
    }
    if (!globalThis.__resumeiqDevAuthWarned) {
      globalThis.__resumeiqDevAuthWarned = true;
      console.warn(
        "[ResumeIQ Auth] AUTH_SECRET is not set. Using a local development-only fallback secret. Set AUTH_SECRET in frontend/.env.local before production deployment."
      );
    }
    return globalThis.__resumeiqDevAuthSecret;
  }

  return undefined;
}

/**
 * Resolve trustHost safely: only trust forwarded Host headers when an explicit AUTH_URL
 * isn't missing in production, or in local development/test.
 */
function shouldTrustHost(): boolean {
  if (process.env.NODE_ENV !== "production") {
    return true;
  }
  return Boolean(
    process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim()
  );
}

/**
 * Edge/Proxy-safe Auth.js configuration without database imports.
 * Database-backed providers are added in lib/auth.ts.
 */
export const authConfig: NextAuthConfig = {
  secret: resolveAuthSecret(),
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  trustHost: shouldTrustHost(),
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      if (isProtectedPath(pathname)) {
        return Boolean(auth?.user?.id);
      }
      return true;
    },
    jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id ?? token.sub ?? "";
        token.provider = user.provider ?? "credentials";
        token.themePreference = user.themePreference ?? "system";
        token.tokenVersion =
          typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
        token.name = user.name;
        token.email = user.email;
        token.picture = user.image;
      }

      if (trigger === "update" && session) {
        const updatePayload = session as {
          name?: string;
          themePreference?: ThemePreference;
          tokenVersion?: number;
        };
        if (typeof updatePayload.name === "string" && updatePayload.name.trim()) {
          token.name = updatePayload.name.trim();
        }
        if (updatePayload.themePreference) {
          token.themePreference = updatePayload.themePreference;
        }
        if (typeof updatePayload.tokenVersion === "number") {
          token.tokenVersion = updatePayload.tokenVersion;
        }
      }

      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) || token.sub || "";
        session.user.provider =
          (token.provider as "credentials" | "google") ?? "credentials";
        session.user.themePreference =
          (token.themePreference as ThemePreference) ?? "system";
        if (typeof token.tokenVersion === "number") {
          session.user.tokenVersion = token.tokenVersion;
        }
        if (typeof token.name === "string") {
          session.user.name = token.name;
        }
      }
      return session;
    },
  },
};
