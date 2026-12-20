import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { authConfig } from "@/lib/auth.config";
import {
  findDemoAccountByEmail,
  isDemoLoginEnabled,
} from "@/lib/auth/demo-accounts";
import { ensureDemoUserInDatabase } from "@/lib/auth/demo-seed";
import { verifyPassword } from "@/lib/auth/password";
import { connectToDatabase } from "@/lib/mongodb";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations/auth";
import { UserModel } from "@/models";

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

const providers: NextAuthConfig["providers"] = [
  Credentials({
    id: "credentials",
    name: "Email & Password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials, request) {
      const parsed = loginSchema.safeParse(credentials);
      if (!parsed.success) {
        return null;
      }

      const normalizedEmail = parsed.data.email.toLowerCase();
      const ip = request ? getClientIp(request) : "internal";
      const ipCheck = checkRateLimit(
        `auth:authorize-ip:${ip}`,
        40,
        15 * 60 * 1000
      );
      const emailCheck = checkRateLimit(
        `auth:authorize:${ip}:${normalizedEmail}`,
        15,
        15 * 60 * 1000
      );
      if (!ipCheck.allowed || !emailCheck.allowed) {
        return null;
      }

      await connectToDatabase();

      let user = await UserModel.findOne({ email: normalizedEmail }).select(
        "+passwordHash"
      );

      if (!user && isDemoLoginEnabled()) {
        const demoAccount = findDemoAccountByEmail(normalizedEmail);
        if (demoAccount && parsed.data.password === demoAccount.password) {
          user = await ensureDemoUserInDatabase(demoAccount);
        }
      }

      if (!user || !user.passwordHash) {
        return null;
      }

      const validPassword = await verifyPassword(
        parsed.data.password,
        user.passwordHash
      );
      if (!validPassword) {
        return null;
      }

      return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        image: user.profileImage ?? null,
        provider: user.provider,
        themePreference: user.themePreference,
        tokenVersion: user.tokenVersion ?? 0,
      };
    },
  }),
];

if (isGoogleOAuthConfigured()) {
  providers.push(
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    })
  );
}

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        const googleProfile = profile as
          | { email_verified?: boolean; sub?: string }
          | undefined;
        if (!user.email || googleProfile?.email_verified !== true) {
          return false;
        }

        const normalizedEmail = user.email.toLowerCase();
        const providerAccountId =
          account.providerAccountId ?? googleProfile?.sub ?? null;

        await connectToDatabase();

        let existing = await UserModel.findOne({ email: normalizedEmail }).select(
          "+providerAccountId"
        );
        if (!existing) {
          existing = await UserModel.create({
            name: user.name?.trim() || normalizedEmail.split("@")[0] || "User",
            email: normalizedEmail,
            profileImage: user.image ?? null,
            provider: "google",
            providerAccountId,
            themePreference: "system",
            tokenVersion: 0,
          });
        } else {
          // Prevent pre-account takeover via pre-created credentials accounts
          if (existing.provider !== "google") {
            return "/login?error=OAuthAccountNotLinked";
          }
          if (
            existing.providerAccountId &&
            providerAccountId &&
            existing.providerAccountId !== providerAccountId
          ) {
            return false;
          }

          let dirty = false;
          if (!existing.providerAccountId && providerAccountId) {
            existing.providerAccountId = providerAccountId;
            dirty = true;
          }
          if (!existing.profileImage && user.image) {
            existing.profileImage = user.image;
            dirty = true;
          }
          if (dirty) {
            await existing.save();
          }
        }

        user.id = existing._id.toString();
        user.provider = existing.provider;
        user.themePreference = existing.themePreference;
        user.tokenVersion = existing.tokenVersion ?? 0;
        user.name = existing.name;
      }

      return true;
    },
  },
});
