import mongoose, { Schema, type HydratedDocument, type Model } from "mongoose";
import type { ThemePreference } from "@/types";

export interface IUser {
  name: string;
  email: string;
  passwordHash?: string | null;
  profileImage?: string | null;
  provider: "credentials" | "google";
  providerAccountId?: string | null;
  themePreference: ThemePreference;
  tokenVersion: number;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

function sanitizeUserDoc(
  _doc: unknown,
  ret: Record<string, unknown>
): Record<string, unknown> {
  delete ret.passwordHash;
  delete ret.resetTokenHash;
  delete ret.resetTokenExpiresAt;
  delete ret.providerAccountId;
  delete ret.__v;
  return ret;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [80, "Name cannot exceed 80 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Enter a valid email address"],
    },
    passwordHash: {
      type: String,
      default: null,
      select: false,
    },
    profileImage: {
      type: String,
      default: null,
      trim: true,
    },
    provider: {
      type: String,
      enum: ["credentials", "google"],
      default: "credentials",
      required: true,
    },
    providerAccountId: {
      type: String,
      default: null,
      select: false,
      trim: true,
    },
    themePreference: {
      type: String,
      enum: ["light", "dark", "system"],
      default: "system",
      required: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    resetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    resetTokenExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeUserDoc },
    toObject: { transform: sanitizeUserDoc },
  }
);

userSchema.index({ resetTokenHash: 1 }, { sparse: true });

userSchema.pre("validate", function () {
  if (this.isNew && this.provider === "credentials" && !this.passwordHash) {
    this.invalidate(
      "passwordHash",
      "Password hash is required for credentials accounts"
    );
  }
});

export const UserModel: Model<IUser> =
  (mongoose.models.User as Model<IUser> | undefined) ??
  mongoose.model<IUser>("User", userSchema);
