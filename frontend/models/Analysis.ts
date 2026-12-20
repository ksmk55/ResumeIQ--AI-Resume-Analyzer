import mongoose, {
  Schema,
  type HydratedDocument,
  type Model,
  type Types,
} from "mongoose";
import type {
  ImprovementRecommendation,
  ScoreBreakdownItem,
  SkillGapRecommendation,
} from "@/types";

export interface IAnalysis {
  userId: Types.ObjectId;
  resumeId: Types.ObjectId;
  jobDescriptionId?: Types.ObjectId | null;
  title: string;
  analysisType: "ats" | "job_match";
  overallScore: number;
  cosineSimilarity?: number;
  disclaimer?: string;
  scoreBreakdown: ScoreBreakdownItem[];
  matchedSkills: string[];
  partiallyMatchedSkills: string[];
  missingSkills: string[];
  extractedKeywords: string[];
  missingKeywords: string[];
  recommendations: Array<Omit<ImprovementRecommendation, "id">>;
  skillGaps: SkillGapRecommendation[];
  strengths: string[];
  weaknesses: string[];
  missingInformation: string[];
  securityWarnings?: string[];
  experienceAlignment?: {
    score: number;
    summary: string;
  };
  educationAlignment?: {
    score: number;
    summary: string;
  };
  createdAt: Date;
}

export type AnalysisDocument = HydratedDocument<IAnalysis>;

const scoreBreakdownSchema = new Schema<ScoreBreakdownItem>(
  {
    category: {
      type: String,
      enum: [
        "structure",
        "completeness",
        "keywords",
        "skills",
        "experience",
        "education",
        "formatting",
        "readability",
      ],
      required: true,
    },
    label: { type: String, required: true, trim: true },
    score: { type: Number, required: true, min: 0 },
    maxScore: { type: Number, required: true, min: 1 },
    rationale: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const recommendationSchema = new Schema(
  {
    section: {
      type: String,
      enum: [
        "Summary",
        "Technical Skills",
        "Work Experience",
        "Projects",
        "Achievement Statements",
        "Keywords",
        "Grammar & Clarity",
      ],
      required: true,
    },
    priority: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "medium",
      required: true,
    },
    original: { type: String, required: true, trim: true },
    improved: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const skillGapSchema = new Schema<SkillGapRecommendation>(
  {
    skill: { type: String, required: true, trim: true },
    priority: {
      type: String,
      enum: ["required", "preferred"],
      required: true,
    },
    transferableFrom: { type: String, trim: true },
    learningTopics: { type: [String], default: [] },
    practicalProject: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const alignmentSchema = new Schema(
  {
    score: { type: Number, required: true, min: 0, max: 100 },
    summary: { type: String, required: true, trim: true },
  },
  { _id: false }
);

function sanitizeAnalysisDoc(
  _doc: unknown,
  ret: Record<string, unknown>
): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

const analysisSchema = new Schema<IAnalysis>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
    },
    resumeId: {
      type: Schema.Types.ObjectId,
      ref: "Resume",
      required: [true, "Resume reference is required"],
    },
    jobDescriptionId: {
      type: Schema.Types.ObjectId,
      ref: "JobDescription",
      default: null,
    },
    title: {
      type: String,
      required: [true, "Analysis title is required"],
      trim: true,
      minlength: [2, "Title must be at least 2 characters"],
      maxlength: [180, "Title cannot exceed 180 characters"],
    },
    analysisType: {
      type: String,
      enum: ["ats", "job_match"],
      default: "ats",
      required: true,
    },
    overallScore: {
      type: Number,
      required: [true, "Overall score is required"],
      min: [0, "Overall score cannot be less than 0"],
      max: [100, "Overall score cannot exceed 100"],
    },
    cosineSimilarity: {
      type: Number,
      min: 0,
      max: 1,
      default: undefined,
    },
    disclaimer: {
      type: String,
      trim: true,
    },
    scoreBreakdown: {
      type: [scoreBreakdownSchema],
      default: [],
    },
    matchedSkills: { type: [String], default: [] },
    partiallyMatchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    extractedKeywords: { type: [String], default: [] },
    missingKeywords: { type: [String], default: [] },
    recommendations: { type: [recommendationSchema], default: [] },
    skillGaps: { type: [skillGapSchema], default: [] },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    missingInformation: { type: [String], default: [] },
    securityWarnings: { type: [String], default: [] },
    experienceAlignment: { type: alignmentSchema, default: undefined },
    educationAlignment: { type: alignmentSchema, default: undefined },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { transform: sanitizeAnalysisDoc },
    toObject: { transform: sanitizeAnalysisDoc },
  }
);

analysisSchema.index({ userId: 1, createdAt: -1 });
analysisSchema.index({ userId: 1, analysisType: 1, createdAt: -1 });
analysisSchema.index({ userId: 1, overallScore: -1 });
analysisSchema.index({ userId: 1, resumeId: 1 });

export const AnalysisModel: Model<IAnalysis> =
  (mongoose.models.Analysis as Model<IAnalysis> | undefined) ??
  mongoose.model<IAnalysis>("Analysis", analysisSchema);
