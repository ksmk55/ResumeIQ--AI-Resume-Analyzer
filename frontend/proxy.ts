import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Next.js 16 Proxy enforcing route protection on authenticated workspace pages.
 */
export function proxy(request: NextRequest) {
  return (auth as unknown as (req: NextRequest) => Promise<Response>)(request);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/resumes/:path*",
    "/analysis/:path*",
    "/jobs/:path*",
    "/history/:path*",
    "/settings/:path*",
  ],
};
