import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--card)]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <BrandLogo href="/" />
            <p className="max-w-md text-sm leading-relaxed text-[var(--muted-foreground)]">
              AI-powered resume parsing, heuristic compatibility scoring, job
              description matching, and skill-gap guidance built for students,
              developers, and career switchers.
            </p>
            <p className="text-xs text-[var(--muted-foreground)]">
              Disclaimer: ResumeIQ scores are application-specific heuristics
              designed to guide formatting and keyword alignment, not a certified
              employer ATS guarantee.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Product</h3>
            <ul className="mt-3 space-y-2 text-sm text-[var(--muted-foreground)]">
              <li>
                <Link href="/dashboard" className="hover:text-[var(--foreground)]">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/resumes/upload" className="hover:text-[var(--foreground)]">
                  Upload Resume
                </Link>
              </li>
              <li>
                <Link href="/jobs" className="hover:text-[var(--foreground)]">
                  Job Matching
                </Link>
              </li>
              <li>
                <Link href="/history" className="hover:text-[var(--foreground)]">
                  Analysis History
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold">Account</h3>
            <ul className="mt-3 space-y-2 text-sm text-[var(--muted-foreground)]">
              <li>
                <Link href="/login" className="hover:text-[var(--foreground)]">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-[var(--foreground)]">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/forgot-password" className="hover:text-[var(--foreground)]">
                  Reset Password
                </Link>
              </li>
              <li>
                <Link href="/settings" className="hover:text-[var(--foreground)]">
                  Profile Settings
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-6 text-xs text-[var(--muted-foreground)]">
          <p>© {new Date().getFullYear()} ResumeIQ. Built with Next.js & FastAPI.</p>
          <p>Privacy-first document analysis · Never fabricates credentials</p>
        </div>
      </div>
    </footer>
  );
}
