import type { DefaultSession } from "next-auth";
import type { ThemePreference } from "@/types";

declare module "next-auth" {
  interface User {
    id?: string;
    provider?: "credentials" | "google";
    themePreference?: ThemePreference;
  }

  interface Session {
    user: {
      id: string;
      provider: "credentials" | "google";
      themePreference: ThemePreference;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    provider?: "credentials" | "google";
    themePreference?: ThemePreference;
  }
}
