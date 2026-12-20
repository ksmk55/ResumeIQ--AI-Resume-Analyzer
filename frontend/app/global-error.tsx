"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-50 antialiased">
        <div className="max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">Application Error</h1>
          <p className="text-sm text-slate-400">
            We hit an unexpected issue rendering ResumeIQ. Retry or refresh the page.
          </p>
          <Button type="button" onClick={() => reset()}>
            <RotateCcw className="h-4 w-4" />
            Reload Page
          </Button>
        </div>
      </body>
    </html>
  );
}
