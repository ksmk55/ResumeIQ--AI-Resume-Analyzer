"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function RouteErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center justify-center px-4 py-12">
      <EmptyState
        icon={AlertTriangle}
        title="Something went wrong"
        description="An unexpected error occurred while loading this page. Your saved data has not been modified."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button type="button" size="sm" onClick={() => reset()}>
              <RotateCcw className="h-3.5 w-3.5" />
              Try Again
            </Button>
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Dashboard
            </Link>
          </div>
        }
      />
    </div>
  );
}
