import { RegisterForm } from "@/components/auth/register-form";
import { isGoogleOAuthConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function RegisterPage() {
  const googleEnabled = isGoogleOAuthConfigured();
  return <RegisterForm googleEnabled={googleEnabled} />;
}
