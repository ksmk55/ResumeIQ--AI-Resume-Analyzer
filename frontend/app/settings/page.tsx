import { AppShell } from "@/components/layout/app-shell";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { requirePageAuth } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/mongodb";
import { UserModel } from "@/models";
import type { UserProfile } from "@/types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const authUser = await requirePageAuth("/settings");

  let profile: UserProfile = {
    id: authUser.id,
    name: authUser.name,
    email: authUser.email,
    provider: authUser.provider,
    themePreference: authUser.themePreference,
    createdAt: new Date().toISOString(),
  };

  try {
    await connectToDatabase();
    const dbUser = await UserModel.findById(authUser.id).lean();
    if (dbUser) {
      profile = {
        id: dbUser._id.toString(),
        name: dbUser.name,
        email: dbUser.email,
        provider: dbUser.provider,
        profileImage: dbUser.profileImage ?? undefined,
        themePreference: dbUser.themePreference,
        createdAt: dbUser.createdAt.toISOString(),
      };
    }
  } catch {
    // Fall back gracefully to authenticated session claims if DB is temporarily unavailable
  }

  return (
    <AppShell
      title="Profile Settings"
      description="Manage your profile, password, theme preference, and account data"
    >
      <SettingsWorkspace initialProfile={profile} />
    </AppShell>
  );
}
