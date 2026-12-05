import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";
import { isGoogleOAuthConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const googleEnabled = isGoogleOAuthConfigured();

  return (
    <Suspense fallback={<Skeleton className="h-[460px] w-full rounded-2xl" />}>
      <LoginForm googleEnabled={googleEnabled} />
    </Suspense>
  );
}
