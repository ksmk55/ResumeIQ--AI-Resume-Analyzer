import mongoose, {
  Schema,
  type HydratedDocument,
  type Model,
  type Types,
} from "mongoose";

export interface IJobDescription {
  userId: Types.ObjectId;
  jobTitle: string;
  companyName: string;
  description: string;
  requiredSkills: string[];
  preferredSkills: string[];
  createdAt: Date;
}

export type JobDescriptionDocument = HydratedDocument<IJobDescription>;

function sanitizeJobDoc(
  _doc: unknown,
  ret: Record<string, unknown>
): Record<string, unknown> {
  delete ret.__v;
  return ret;
}

const jobDescriptionSchema = new Schema<IJobDescription>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      index: true,
    },
    jobTitle: {
      type: String,
      required: [true, "Job title is required"],
      trim: true,
      minlength: [2, "Job title must be at least 2 characters"],
      maxlength: [120, "Job title cannot exceed 120 characters"],
    },
    companyName: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      minlength: [2, "Company name must be at least 2 characters"],
      maxlength: [120, "Company name cannot exceed 120 characters"],
    },
    description: {
      type: String,
      required: [true, "Job description text is required"],
      trim: true,
      minlength: [20, "Job description must be at least 20 characters"],
      maxlength: [15000, "Job description cannot exceed 15,000 characters"],
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    preferredSkills: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { transform: sanitizeJobDoc },
    toObject: { transform: sanitizeJobDoc },
  }
);

jobDescriptionSchema.index({ userId: 1, createdAt: -1 });

export const JobDescriptionModel: Model<IJobDescription> =
  (mongoose.models.JobDescription as Model<IJobDescription> | undefined) ??
  mongoose.model<IJobDescription>("JobDescription", jobDescriptionSchema);
