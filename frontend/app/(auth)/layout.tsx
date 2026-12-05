import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--card)]/70 px-4 py-3.5 backdrop-blur-md sm:px-8">
        <BrandLogo href="/" />
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          {children}
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[var(--muted-foreground)]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Protected authentication & encrypted session storage (wired in Phase 4)
          </p>
        </div>
      </main>
    </div>
  );
}
