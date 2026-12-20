"use client";

import { useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  Save,
  Shield,
  Sun,
  Trash2,
  User,
} from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FormattedDate } from "@/components/ui/formatted-date";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  changePasswordSchema,
  profileUpdateSchema,
  type ChangePasswordInput,
  type ProfileUpdateInput,
} from "@/lib/validations/settings";
import { cn } from "@/lib/utils";
import type { ApiResponse, ThemePreference, UserProfile } from "@/types";

const themeChoices: Array<{
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export function SettingsWorkspace({
  initialProfile,
}: {
  initialProfile: UserProfile;
}) {
  const { update: updateSession } = useSession();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const [profile, setProfile] = useState<UserProfile>(initialProfile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [showCurPw, setShowCurPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const themeRequestIdRef = useRef(0);

  const profileForm = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: { name: initialProfile.name },
  });

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const onProfileSubmit = async (values: ProfileUpdateInput) => {
    setSavingProfile(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: values.name }),
      });

      const json = (await response.json()) as ApiResponse<{ profile: UserProfile }>;
      if (!response.ok || !json.success || !json.data) {
        throw new Error(json.error?.message ?? "Failed to update profile");
      }

      setProfile(json.data.profile);
      await updateSession({ name: json.data.profile.name });
      toast({
        variant: "success",
        title: "Profile updated",
        description: `Display name saved as "${json.data.profile.name}".`,
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const onPasswordSubmit = async (values: ChangePasswordInput) => {
    setSavingPassword(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const json = (await response.json()) as ApiResponse<{ profile: UserProfile }>;
      if (!response.ok || !json.success) {
        throw new Error(json.error?.message ?? "Password change failed");
      }

      passwordForm.reset();
      toast({
        variant: "success",
        title: "Password updated",
        description: "Your account password has been changed.",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Password update failed",
        description:
          err instanceof Error ? err.message : "Could not update password.",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleThemeSelect = async (choice: ThemePreference) => {
    const requestId = ++themeRequestIdRef.current;
    setTheme(choice);
    const label = choice.charAt(0).toUpperCase() + choice.slice(1);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themePreference: choice }),
      });
      if (requestId !== themeRequestIdRef.current) return;

      if (!response.ok) {
        toast({
          variant: "error",
          title: `Theme set to ${label} locally`,
          description: "Could not sync theme preference to your account.",
        });
        return;
      }

      await updateSession({ themePreference: choice });
      if (requestId !== themeRequestIdRef.current) return;

      toast({
        variant: "info",
        title: `Theme set to ${label}`,
      });
    } catch {
      if (requestId !== themeRequestIdRef.current) return;
      toast({
        variant: "error",
        title: `Theme set to ${label} locally`,
        description: "Network error prevented saving theme preference to your account.",
      });
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      const response = await fetch("/api/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: deleteConfirmText }),
      });

      const json = (await response.json()) as ApiResponse<{ deleted: boolean }>;
      if (!response.ok || !json.success) {
        throw new Error(json.error?.message ?? "Account deletion failed");
      }

      setDeleteModalOpen(false);
      setDeleteConfirmText("");
      toast({
        variant: "info",
        title: "Account deleted",
        description: "All associated data has been removed.",
      });
      await signOut({ callbackUrl: "/" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Deletion failed",
        description:
          err instanceof Error ? err.message : "Unable to delete account.",
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  const isCredentialsAccount = profile.provider === "credentials";

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Details */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4 text-[var(--primary)]" />
              Profile Information
            </CardTitle>
            <CardDescription>
              Update your account display name and inspect sign-in provider
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={profileForm.handleSubmit(onProfileSubmit)}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="settings-name">Full Name</Label>
                <Input
                  id="settings-name"
                  maxLength={100}
                  aria-invalid={Boolean(profileForm.formState.errors.name)}
                  aria-describedby={
                    profileForm.formState.errors.name ? "settings-name-error" : undefined
                  }
                  {...profileForm.register("name")}
                />
                {profileForm.formState.errors.name ? (
                  <p id="settings-name-error" className="text-xs text-red-600 dark:text-red-400">
                    {profileForm.formState.errors.name.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-email">Email Address</Label>
                <Input
                  id="settings-email"
                  value={profile.email}
                  disabled
                  readOnly
                />
                <p className="text-xs text-[var(--muted-foreground)]">
                  Primary email used for authentication · Joined{" "}
                  <FormattedDate value={profile.createdAt} />
                </p>
              </div>

              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Change Password */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-[var(--primary)]" />
              Change Password
            </CardTitle>
            <CardDescription>
              {isCredentialsAccount
                ? "Passwords must contain at least 8 characters, 1 uppercase letter, and 1 number"
                : "Signed in via Google OAuth — password management is handled by Google."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={passwordForm.handleSubmit(onPasswordSubmit)}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="settings-cur-pw">Current Password</Label>
                <div className="relative">
                  <Input
                    id="settings-cur-pw"
                    type={showCurPw ? "text" : "password"}
                    disabled={!isCredentialsAccount}
                    aria-invalid={Boolean(passwordForm.formState.errors.currentPassword)}
                    aria-describedby={
                      passwordForm.formState.errors.currentPassword
                        ? "settings-cur-pw-error"
                        : undefined
                    }
                    className="pr-10"
                    {...passwordForm.register("currentPassword")}
                  />
                  {isCredentialsAccount ? (
                    <button
                      type="button"
                      onClick={() => setShowCurPw((prev) => !prev)}
                      aria-label={showCurPw ? "Hide current password" : "Show current password"}
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    >
                      {showCurPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  ) : null}
                </div>
                {passwordForm.formState.errors.currentPassword ? (
                  <p id="settings-cur-pw-error" className="text-xs text-red-600 dark:text-red-400">
                    {passwordForm.formState.errors.currentPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-new-pw">New Password</Label>
                <div className="relative">
                  <Input
                    id="settings-new-pw"
                    type={showNewPw ? "text" : "password"}
                    disabled={!isCredentialsAccount}
                    aria-invalid={Boolean(passwordForm.formState.errors.newPassword)}
                    aria-describedby={
                      passwordForm.formState.errors.newPassword
                        ? "settings-new-pw-error"
                        : undefined
                    }
                    className="pr-10"
                    {...passwordForm.register("newPassword")}
                  />
                  {isCredentialsAccount ? (
                    <button
                      type="button"
                      onClick={() => setShowNewPw((prev) => !prev)}
                      aria-label={showNewPw ? "Hide new password" : "Show new password"}
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    >
                      {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  ) : null}
                </div>
                {passwordForm.formState.errors.newPassword ? (
                  <p id="settings-new-pw-error" className="text-xs text-red-600 dark:text-red-400">
                    {passwordForm.formState.errors.newPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-confirm-pw">Confirm New Password</Label>
                <div className="relative">
                  <Input
                    id="settings-confirm-pw"
                    type={showConfirmPw ? "text" : "password"}
                    disabled={!isCredentialsAccount}
                    aria-invalid={Boolean(passwordForm.formState.errors.confirmPassword)}
                    aria-describedby={
                      passwordForm.formState.errors.confirmPassword
                        ? "settings-confirm-pw-error"
                        : undefined
                    }
                    className="pr-10"
                    {...passwordForm.register("confirmPassword")}
                  />
                  {isCredentialsAccount ? (
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((prev) => !prev)}
                      aria-label={
                        showConfirmPw ? "Hide confirm password" : "Show confirm password"
                      }
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    >
                      {showConfirmPw ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  ) : null}
                </div>
                {passwordForm.formState.errors.confirmPassword ? (
                  <p
                    id="settings-confirm-pw-error"
                    className="text-xs text-red-600 dark:text-red-400"
                  >
                    {passwordForm.formState.errors.confirmPassword.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                variant="outline"
                disabled={!isCredentialsAccount || savingPassword}
              >
                {savingPassword ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Theme Preferences + Connected Account */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Theme Preferences</CardTitle>
            <CardDescription>
              Choose how ResumeIQ looks across dashboard and analysis views
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-3">
            {themeChoices.map((choice) => {
              const Icon = choice.icon;
              const selected = theme === choice.value;
              return (
                <button
                  key={choice.value}
                  type="button"
                  onClick={() => void handleThemeSelect(choice.value)}
                  aria-pressed={selected}
                  className={cn(
                    "flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium transition",
                    selected
                      ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span>{choice.label}</span>
                </button>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-[var(--primary)]" />
              Account Connections
            </CardTitle>
            <CardDescription>
              Manage authentication providers linked to your workspace
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5">
              <div>
                <p className="text-sm font-semibold">Email & Password</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Hashed with bcrypt (12 salt rounds)
                </p>
              </div>
              <Badge variant={isCredentialsAccount ? "success" : "secondary"}>
                {isCredentialsAccount ? "Active" : "Not linked"}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5">
              <div>
                <p className="text-sm font-semibold">Google OAuth</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Sign-in provider associated with this account
                </p>
              </div>
              <Badge variant={!isCredentialsAccount ? "success" : "secondary"}>
                {!isCredentialsAccount ? "Active" : "Not linked"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Danger Zone */}
      <Card className="border-red-500/35">
        <CardHeader>
          <CardTitle className="text-base text-red-600 dark:text-red-400">
            Danger Zone
          </CardTitle>
          <CardDescription>
            Permanently delete your account, uploaded resumes, job descriptions,
            and analysis history.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            onClick={() => setDeleteModalOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeleteConfirmText("");
        }}
        onConfirm={() => void handleDeleteAccount()}
        title="Permanently delete account?"
        description="This action cannot be undone. Type DELETE below to confirm removing all stored resumes and analysis records."
        confirmLabel={deletingAccount ? "Deleting..." : "Permanently Delete"}
        destructive
        disabled={deleteConfirmText !== "DELETE"}
        busy={deletingAccount}
      >
        <div className="space-y-1.5">
          <Label htmlFor="confirm-delete-input">Type DELETE to confirm</Label>
          <Input
            id="confirm-delete-input"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && deleteConfirmText === "DELETE" && !deletingAccount) {
                e.preventDefault();
                void handleDeleteAccount();
              }
            }}
            placeholder="DELETE"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
