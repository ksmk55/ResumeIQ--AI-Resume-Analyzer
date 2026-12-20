"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  Briefcase,
  FileSearch,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Upload,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const sidebarItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/resumes/upload", label: "Upload Resume", icon: Upload },
  { href: "/resumes", label: "My Resumes", icon: FileText },
  { href: "/analysis", label: "Resume Analysis", icon: FileSearch },
  { href: "/jobs", label: "Job Match", icon: Briefcase },
  { href: "/history", label: "Analysis History", icon: History },
  { href: "/settings", label: "Profile Settings", icon: Settings },
];

export interface AppShellUserSummary {
  name: string;
  email: string;
  provider: "credentials" | "google";
}

export function AppShell({
  title,
  description,
  actions,
  user,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  user?: AppShellUserSummary;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const drawerOpenTriggerRef = useRef<HTMLButtonElement | null>(null);

  const userName = session?.user?.name ?? user?.name ?? "ResumeIQ User";
  const userEmail = session?.user?.email ?? user?.email ?? "Authenticated Session";
  const resolvedProvider = session?.user?.provider ?? user?.provider;
  const providerLabel = resolvedProvider === "google" ? "Google" : "Account";

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerCloseRef.current?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        drawerOpenTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    drawerOpenTriggerRef.current?.focus();
  };

  const navContent = (isDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <BrandLogo href="/dashboard" />
          <button
            ref={isDrawer ? drawerCloseRef : undefined}
            type="button"
            onClick={closeDrawer}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                item.href !== "/resumes" &&
                pathname.startsWith(`${item.href}/`));

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setDrawerOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                  active
                    ? "bg-[var(--primary)]/12 text-blue-700 dark:text-blue-300"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[var(--border)] pt-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold">{userName}</p>
            <Badge variant="secondary">{providerLabel}</Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">
            {userEmail}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void signOut({ callbackUrl: "/login" })}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--muted-foreground)] transition hover:bg-[var(--muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[var(--border)] bg-[var(--card)] lg:block">
        <div className="sticky top-0 h-screen">{navContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation drawer"
          className="fixed inset-0 z-50 flex bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={closeDrawer}
        >
          <aside
            className="h-full w-72 border-r border-[var(--border)] bg-[var(--card)] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--background)]/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-3.5 sm:flex-nowrap sm:gap-4 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <button
                ref={drawerOpenTriggerRef}
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">
                  {title}
                </h1>
                {description ? (
                  <p className="truncate text-xs text-[var(--muted-foreground)] sm:text-sm">
                    {description}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:shrink-0 sm:gap-2.5">
              {actions}
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
