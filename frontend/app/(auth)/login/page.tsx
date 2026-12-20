import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";
import { auth, isGoogleOAuthConfigured } from "@/lib/auth";
import { isDemoLoginEnabled } from "@/lib/auth/demo-accounts";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await auth().catch(() => null);
  if (session?.user?.id) {
    redirect("/dashboard");
  }

  const googleEnabled = isGoogleOAuthConfigured();
  const demoEnabled = isDemoLoginEnabled();

  return (
    <Suspense fallback={<Skeleton className="h-[460px] w-full rounded-2xl" />}>
      <LoginForm googleEnabled={googleEnabled} demoEnabled={demoEnabled} />
    </Suspense>
  );
}
