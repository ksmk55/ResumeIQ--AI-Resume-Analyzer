import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/register-form";
import { auth, isGoogleOAuthConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const session = await auth().catch(() => null);
  if (session?.user?.id) {
    redirect("/dashboard");
  }

  const googleEnabled = isGoogleOAuthConfigured();
  return <RegisterForm googleEnabled={googleEnabled} />;
}
