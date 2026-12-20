"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  Sparkles,
} from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DEMO_ACCOUNTS,
  type DemoAccountDefinition,
} from "@/lib/auth/demo-accounts";
import { getSafeCallbackPath } from "@/lib/utils";
import { loginSchema, type LoginInput } from "@/lib/validations/auth";

export function LoginForm({
  googleEnabled,
  demoEnabled = true,
}: {
  googleEnabled: boolean;
  demoEnabled?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingId, setDemoLoadingId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const callbackUrl = getSafeCallbackPath(
    searchParams.get("callbackUrl"),
    typeof window !== "undefined" ? window.location.origin : undefined
  );
  const oauthError = searchParams.get("error");
  const visibleError =
    authError ??
    (oauthError === "OAuthAccountNotLinked"
      ? "An email/password account already exists for this address. Sign in with your password instead."
      : oauthError === "AccessDenied"
        ? "Sign-in access was denied or email verification is missing."
        : null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const performCredentialsLogin = async (values: LoginInput, isDemo = false) => {
    setAuthError(null);
    const result = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });

    if (!result || result.error) {
      setAuthError("Invalid email or password.");
      toast({
        variant: "error",
        title: "Sign in failed",
        description: isDemo
          ? "Could not sign in to demo account. Verify MongoDB is running."
          : "Please verify your email and password.",
      });
      return;
    }

    toast({
      variant: "success",
      title: isDemo ? "Signed in with demo account" : "Signed in",
      description: isDemo
        ? `Exploring ResumeIQ as ${values.email}.`
        : "Welcome back to ResumeIQ.",
    });
    router.push(callbackUrl);
    router.refresh();
  };

  const onSubmit = async (values: LoginInput) => {
    setSubmitting(true);
    try {
      await performCredentialsLogin(values, false);
    } catch {
      setAuthError("Unable to reach authentication service.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillDemo = (account: DemoAccountDefinition) => {
    setAuthError(null);
    setValue("email", account.email, { shouldValidate: true });
    setValue("password", account.password, { shouldValidate: true });
    toast({
      variant: "info",
      title: "Demo credentials filled",
      description: `${account.email} loaded into the sign-in form.`,
    });
  };

  const handleDemoLogin = async (account: DemoAccountDefinition) => {
    setValue("email", account.email, { shouldValidate: true });
    setValue("password", account.password, { shouldValidate: true });
    setDemoLoadingId(account.id);
    try {
      await performCredentialsLogin(
        { email: account.email, password: account.password },
        true
      );
    } catch {
      setAuthError("Unable to reach authentication service.");
    } finally {
      setDemoLoadingId(null);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!googleEnabled) return;
    await signIn("google", { callbackUrl });
  };

  const busy = submitting || demoLoadingId !== null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Welcome back</CardTitle>
        <CardDescription>
          Sign in to access your resumes, ATS audits, and job matches.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {demoEnabled ? (
          <div className="space-y-2.5 rounded-xl border border-[var(--primary)]/25 bg-[var(--primary)]/6 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                Quick Demo Accounts
              </p>
              <Badge variant="secondary">1-Click Access</Badge>
            </div>

            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((account) => {
                const isLoading = demoLoadingId === account.id;
                return (
                  <div
                    key={account.id}
                    className="flex flex-col justify-between gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--card)] p-2.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-semibold">
                        {account.role}
                      </span>
                      <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                        <code>{account.email}</code> · <code>{account.password}</code>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        aria-label={`Fill ${account.role} credentials`}
                        onClick={() => handleFillDemo(account)}
                      >
                        <KeyRound className="h-3 w-3" />
                        Fill
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        aria-label={`Demo Sign In as ${account.role}`}
                        onClick={() => void handleDemoLogin(account)}
                      >
                        {isLoading ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <LogIn className="h-3 w-3" />
                        )}
                        {isLoading ? "Signing in..." : "Demo Login"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {googleEnabled ? (
          <>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
            >
              Continue with Google
            </Button>

            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t border-[var(--border)]" />
              <span className="px-3 text-xs uppercase text-[var(--muted-foreground)]">
                or with email
              </span>
              <div className="flex-1 border-t border-[var(--border)]" />
            </div>
          </>
        ) : null}

        {visibleError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{visibleError}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              {...register("email")}
            />
            {errors.email ? (
              <p
                id="login-email-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                className="pr-10"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "login-password-error" : undefined
                }
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errors.password ? (
              <p
                id="login-password-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={busy}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Sign In
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t border-[var(--border)] pt-4 text-sm text-[var(--muted-foreground)]">
        New to ResumeIQ?{" "}
        <Link
          href="/register"
          className="ml-1 font-semibold text-blue-700 hover:underline dark:text-blue-400"
        >
          Create an account
        </Link>
      </CardFooter>
    </Card>
  );
}
