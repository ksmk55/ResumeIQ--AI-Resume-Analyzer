import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)] text-[var(--foreground)]">
      <header className="border-b border-[var(--border)] bg-[var(--card)]/70 px-4 py-3.5 sm:px-8">
        <BrandLogo href="/" />
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-4 py-12">
        <EmptyState
          icon={FileQuestion}
          title="Page not found"
          description="The requested page could not be found or may have moved."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
                Go to Dashboard
              </Link>
              <Link
                href="/"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Home
              </Link>
            </div>
          }
        />
      </main>
    </div>
  );
}
