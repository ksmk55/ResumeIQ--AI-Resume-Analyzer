import { AlertTriangle } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { requirePageAuth } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/mongodb";
import { UserModel } from "@/models";
import type { UserProfile } from "@/types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const authUser = await requirePageAuth("/settings");

  let dbError = false;
  let profile: UserProfile = {
    id: authUser.id,
    name: authUser.name,
    email: authUser.email,
    provider: authUser.provider,
    profileImage: null,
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
        profileImage: dbUser.profileImage ?? null,
        themePreference: dbUser.themePreference,
        createdAt: dbUser.createdAt.toISOString(),
        updatedAt: dbUser.updatedAt?.toISOString(),
      };
    }
  } catch {
    dbError = true;
    // Fall back gracefully to authenticated session claims if DB is temporarily unavailable
  }

  return (
    <AppShell
      title="Profile Settings"
      description="Manage your profile, password, theme preference, and account data"
      user={{
        name: profile.name,
        email: profile.email,
        provider: profile.provider,
      }}
    >
      {dbError ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Unable to load live profile settings from the database. Showing session details.
          </span>
        </div>
      ) : null}
      <SettingsWorkspace initialProfile={profile} />
    </AppShell>
  );
}
