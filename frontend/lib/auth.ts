import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { authConfig } from "@/lib/auth.config";
import { verifyPassword } from "@/lib/auth/password";
import { connectToDatabase } from "@/lib/mongodb";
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
    async authorize(credentials) {
      const parsed = loginSchema.safeParse(credentials);
      if (!parsed.success) {
        return null;
      }

      const normalizedEmail = parsed.data.email.toLowerCase();
      await connectToDatabase();

      const user = await UserModel.findOne({ email: normalizedEmail }).select(
        "+passwordHash"
      );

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
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        if (!user.email) {
          return false;
        }

        const normalizedEmail = user.email.toLowerCase();
        await connectToDatabase();

        let existing = await UserModel.findOne({ email: normalizedEmail });
        if (!existing) {
          existing = await UserModel.create({
            name: user.name?.trim() || normalizedEmail.split("@")[0] || "User",
            email: normalizedEmail,
            profileImage: user.image ?? null,
            provider: "google",
            themePreference: "system",
          });
        } else if (!existing.profileImage && user.image) {
          existing.profileImage = user.image;
          await existing.save();
        }

        user.id = existing._id.toString();
        user.provider = existing.provider;
        user.themePreference = existing.themePreference;
        user.name = existing.name;
      }

      return true;
    },
  },
});
