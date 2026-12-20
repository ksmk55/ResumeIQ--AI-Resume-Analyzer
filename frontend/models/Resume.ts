import mongoose, {
  Schema,
  type HydratedDocument,
  type Model,
  type Types,
} from "mongoose";
import { MAX_RESUME_SIZE_BYTES } from "@/lib/validations/resume";
import type { ParsedResumeData } from "@/types";

export interface IResume {
  userId: Types.ObjectId;
  title: string;
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeBytes: number;
  pageCount: number;
  fileUrl: string;
  storagePublicId?: string | null;
  extractedText: string;
  securityWarnings: string[];
  parsedData: ParsedResumeData;
  createdAt: Date;
  updatedAt: Date;
}

export type ResumeDocument = HydratedDocument<IResume>;

const educationSchema = new Schema(
  {
    institution: { type: String, required: true, trim: true },
    degree: { type: String, required: true, trim: true },
    fieldOfStudy: { type: String, trim: true },
    startDate: { type: String, trim: true },
    endDate: { type: String, trim: true },
  },
  { _id: false }
);

const experienceSchema = new Schema(
  {
    company: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    startDate: { type: String, trim: true },
    endDate: { type: String, trim: true },
    highlights: { type: [String], default: [] },
  },
  { _id: false }
);

const projectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    technologies: { type: [String], default: [] },
  },
  { _id: false }
);

const parsedDataSchema = new Schema<ParsedResumeData>(
  {
    fullName: { type: String, default: null, trim: true },
    email: { type: String, default: null, trim: true },
    phone: { type: String, default: null, trim: true },
    location: { type: String, default: null, trim: true },
    linkedinUrl: { type: String, default: null, trim: true },
    githubUrl: { type: String, default: null, trim: true },
    summary: { type: String, default: null, trim: true },
    technicalSkills: { type: [String], default: [] },
    softSkills: { type: [String], default: [] },
    education: { type: [educationSchema], default: [] },
    experience: { type: [experienceSchema], default: [] },
    projects: { type: [projectSchema], default: [] },
    certifications: { type: [String], default: [] },
  },
  { _id: false }
);

function sanitizeResumeDoc(
  _doc: unknown,
  ret: Record<string, unknown>
): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

const resumeSchema = new Schema<IResume>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
    },
    title: {
      type: String,
      required: [true, "Resume title is required"],
      trim: true,
      minlength: [2, "Title must be at least 2 characters"],
      maxlength: [100, "Title cannot exceed 100 characters"],
    },
    fileName: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
      maxlength: [255, "File name cannot exceed 255 characters"],
    },
    fileType: {
      type: String,
      enum: ["pdf", "docx"],
      required: [true, "File type is required"],
    },
    fileSizeBytes: {
      type: Number,
      required: [true, "File size is required"],
      min: [1, "File cannot be empty"],
      max: [MAX_RESUME_SIZE_BYTES, "File size exceeds the 5 MB limit"],
    },
    pageCount: {
      type: Number,
      default: 1,
      min: [1, "Page count must be at least 1"],
    },
    fileUrl: {
      type: String,
      required: [true, "Storage URL or key is required"],
      trim: true,
    },
    storagePublicId: {
      type: String,
      default: null,
      trim: true,
    },
    extractedText: {
      type: String,
      default: "",
      select: false,
      maxlength: [150000, "Extracted text exceeds maximum allowed length"],
    },
    securityWarnings: {
      type: [String],
      default: [],
    },
    parsedData: {
      type: parsedDataSchema,
      default: () => ({
        fullName: null,
        email: null,
        phone: null,
        location: null,
        linkedinUrl: null,
        githubUrl: null,
        summary: null,
        technicalSkills: [],
        softSkills: [],
        education: [],
        experience: [],
        projects: [],
        certifications: [],
      }),
    },
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeResumeDoc },
    toObject: { transform: sanitizeResumeDoc },
  }
);

resumeSchema.index({ userId: 1, createdAt: -1 });

export const ResumeModel: Model<IResume> =
  (mongoose.models.Resume as Model<IResume> | undefined) ??
  mongoose.model<IResume>("Resume", resumeSchema);
