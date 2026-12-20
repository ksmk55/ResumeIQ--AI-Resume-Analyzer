"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/lib/validations/auth";
import type { ApiResponse } from "@/types";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const token = (searchParams.get("token") ?? "").trim();
  const [submitting, setSubmitting] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ResetPasswordInput) => {
    if (!token) {
      setServerError("Reset token is missing from the link.");
      return;
    }

    setSubmitting(true);
    setServerError(null);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, token }),
      });

      const json = (await response.json()) as ApiResponse<{ message: string }>;
      if (!response.ok || !json.success) {
        const message =
          json.error?.message ?? "Unable to reset password with this token.";
        setServerError(message);
        return;
      }

      toast({
        variant: "success",
        title: "Password updated",
        description: "You can now sign in with your new password.",
      });
      router.push("/login");
    } catch {
      setServerError("Network error while resetting password.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Invalid reset link</CardTitle>
          <CardDescription>
            This password reset link is missing a valid token or has expired.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs text-red-600 dark:text-red-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Request a fresh password reset link to continue.</span>
          </div>
          <Link href="/forgot-password" className={buttonVariants({ className: "w-full" })}>
            Request New Reset Link
          </Link>
        </CardContent>
        <CardFooter className="justify-center border-t border-[var(--border)] pt-4 text-sm">
          <Link href="/login" className="font-medium text-[var(--primary)] hover:underline">
            Return to Sign In
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Choose a new password</CardTitle>
        <CardDescription>
          Create a strong password for your ResumeIQ account.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {serverError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="reset-password">New Password</Label>
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                {showPasswords ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                {showPasswords ? "Hide" : "Show"}
              </button>
            </div>
            <Input
              id="reset-password"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 chars, 1 uppercase, 1 number"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "reset-password-error" : undefined}
              {...register("password")}
            />
            {errors.password ? (
              <p
                id="reset-password-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm">Confirm New Password</Label>
            <Input
              id="reset-confirm"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter new password"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? "reset-confirm-error" : undefined
              }
              {...register("confirmPassword")}
            />
            {errors.confirmPassword ? (
              <p
                id="reset-confirm-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {errors.confirmPassword.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            Update Password
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t border-[var(--border)] pt-4 text-sm">
        <Link href="/login" className="font-medium text-[var(--primary)] hover:underline">
          Return to Sign In
        </Link>
      </CardFooter>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
