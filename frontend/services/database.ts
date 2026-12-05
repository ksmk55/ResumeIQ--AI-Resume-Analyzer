import { ATS_HEURISTIC_DISCLAIMER } from "@/lib/validations/analysis";
import { connectToDatabase } from "@/lib/mongodb";
import {
  assertResourceOwnership,
  assertValidObjectId,
  NotFoundError,
} from "@/lib/db/ownership";
import {
  buildPaginationMeta,
  type PaginatedResult,
  type PaginationParams,
} from "@/lib/db/pagination";
import {
  AnalysisModel,
  JobDescriptionModel,
  ResumeModel,
  UserModel,
  type IAnalysis,
  type IJobDescription,
  type IResume,
} from "@/models";
import type {
  AnalysisSummary,
  DashboardAnalyticsData,
  ParsedResumeData,
  ScoreHistoryPoint,
} from "@/types";

export interface AnalysisQueryFilters {
  search?: string;
  analysisType?: "ats" | "job_match";
  sort?: "date-desc" | "date-asc" | "score-desc" | "score-asc";
  days?: number;
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * List resumes owned by the authenticated user (excludes raw extractedText by default).
 */
export async function listUserResumes(
  userId: string,
  pagination: PaginationParams
): Promise<PaginatedResult<IResume & { _id: string }>> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");
  const filter = { userId: ownerObjectId };

  const [items, total] = await Promise.all([
    ResumeModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    ResumeModel.countDocuments(filter),
  ]);

  return {
    items: items.map((doc) => ({ ...doc, _id: doc._id.toString() })),
    pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
  };
}

/**
 * Fetch a single resume and strictly verify ownership.
 */
export async function getOwnedResume(
  resumeId: string,
  userId: string,
  options: { includeExtractedText?: boolean } = {}
): Promise<IResume & { _id: string }> {
  await connectToDatabase();
  const objectId = assertValidObjectId(resumeId, "resume");
  const query = ResumeModel.findById(objectId);
  if (options.includeExtractedText) {
    query.select("+extractedText");
  }

  const resume = await query.lean();
  if (!resume) {
    throw new NotFoundError("Resume not found.");
  }

  assertResourceOwnership(resume.userId, userId, "resume");
  return { ...resume, _id: resume._id.toString() };
}

/**
 * List job descriptions owned by the authenticated user with pagination.
 */
export async function listUserJobs(
  userId: string,
  pagination: PaginationParams
): Promise<PaginatedResult<IJobDescription & { _id: string }>> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");
  const filter = { userId: ownerObjectId };

  const [items, total] = await Promise.all([
    JobDescriptionModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    JobDescriptionModel.countDocuments(filter),
  ]);

  return {
    items: items.map((doc) => ({ ...doc, _id: doc._id.toString() })),
    pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
  };
}

/**
 * Fetch a single job description and strictly verify ownership.
 */
export async function getOwnedJob(
  jobId: string,
  userId: string
): Promise<IJobDescription & { _id: string }> {
  await connectToDatabase();
  const objectId = assertValidObjectId(jobId, "job description");
  const job = await JobDescriptionModel.findById(objectId).lean();
  if (!job) {
    throw new NotFoundError("Job description not found.");
  }

  assertResourceOwnership(job.userId, userId, "job description");
  return { ...job, _id: job._id.toString() };
}

/**
 * List analyses owned by the authenticated user with search, type filter, sorting, and pagination.
 */
export async function listUserAnalyses(
  userId: string,
  pagination: PaginationParams,
  filters: AnalysisQueryFilters = {}
): Promise<PaginatedResult<IAnalysis & { _id: string }>> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");

  const mongoFilter: Record<string, unknown> = { userId: ownerObjectId };
  if (filters.analysisType) {
    mongoFilter.analysisType = filters.analysisType;
  }
  if (filters.days && Number.isFinite(filters.days) && filters.days > 0) {
    const cutoff = new Date(Date.now() - filters.days * 24 * 60 * 60 * 1000);
    mongoFilter.createdAt = { $gte: cutoff };
  }
  if (filters.search && filters.search.trim().length > 0) {
    mongoFilter.title = {
      $regex: escapeRegExp(filters.search.trim()),
      $options: "i",
    };
  }

  const sortOrder: Record<string, 1 | -1> =
    filters.sort === "score-desc"
      ? { overallScore: -1, createdAt: -1 }
      : filters.sort === "score-asc"
        ? { overallScore: 1, createdAt: -1 }
        : filters.sort === "date-asc"
          ? { createdAt: 1 }
          : { createdAt: -1 };

  const [items, total] = await Promise.all([
    AnalysisModel.find(mongoFilter)
      .sort(sortOrder)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    AnalysisModel.countDocuments(mongoFilter),
  ]);

  return {
    items: items.map((doc) => ({ ...doc, _id: doc._id.toString() })),
    pagination: buildPaginationMeta(total, pagination.page, pagination.limit),
  };
}

/**
 * Fetch a single analysis and strictly verify ownership.
 */
export async function getOwnedAnalysis(
  analysisId: string,
  userId: string
): Promise<IAnalysis & { _id: string }> {
  await connectToDatabase();
  const objectId = assertValidObjectId(analysisId, "analysis");
  const analysis = await AnalysisModel.findById(objectId).lean();
  if (!analysis) {
    throw new NotFoundError("Analysis record not found.");
  }

  assertResourceOwnership(analysis.userId, userId, "analysis");
  return { ...analysis, _id: analysis._id.toString() };
}

const EMPTY_PARSED_DATA: ParsedResumeData = {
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
};

/**
 * Convert an Analysis document plus linked Resume/Job metadata into an AnalysisSummary DTO.
 */
export function toAnalysisSummary(
  doc: IAnalysis & { _id: string | { toString(): string } },
  resume?: Pick<IResume, "fileName" | "parsedData"> | null,
  job?: Pick<IJobDescription, "jobTitle" | "companyName"> | null
): AnalysisSummary {
  const id = typeof doc._id === "string" ? doc._id : doc._id.toString();

  return {
    id,
    title: doc.title,
    resumeId: doc.resumeId.toString(),
    resumeFileName: resume?.fileName ?? "Uploaded Resume",
    ...(doc.jobDescriptionId
      ? { jobDescriptionId: doc.jobDescriptionId.toString() }
      : {}),
    ...(job?.jobTitle ? { jobTitle: job.jobTitle } : {}),
    ...(job?.companyName ? { companyName: job.companyName } : {}),
    analysisType: doc.analysisType,
    overallScore: doc.overallScore,
    disclaimer: doc.disclaimer ?? ATS_HEURISTIC_DISCLAIMER,
    scoreBreakdown: doc.scoreBreakdown ?? [],
    matchedSkills: doc.matchedSkills ?? [],
    partiallyMatchedSkills: doc.partiallyMatchedSkills ?? [],
    missingSkills: doc.missingSkills ?? [],
    extractedKeywords: doc.extractedKeywords ?? [],
    missingKeywords: doc.missingKeywords ?? [],
    strengths: doc.strengths ?? [],
    weaknesses: doc.weaknesses ?? [],
    missingInformation: doc.missingInformation ?? [],
    recommendations: (doc.recommendations ?? []).map((rec, idx) => ({
      id: `rec_${idx + 1}`,
      section: rec.section,
      priority: rec.priority,
      original: rec.original,
      improved: rec.improved,
      reason: rec.reason,
    })),
    skillGaps: doc.skillGaps ?? [],
    ...(doc.experienceAlignment
      ? { experienceAlignment: doc.experienceAlignment }
      : {}),
    ...(doc.educationAlignment
      ? { educationAlignment: doc.educationAlignment }
      : {}),
    parsedData: resume?.parsedData ?? EMPTY_PARSED_DATA,
    createdAt: doc.createdAt.toISOString(),
  };
}

/**
 * Fetch a single ownership-checked analysis hydrated with its resume & job metadata.
 */
export async function getOwnedAnalysisSummary(
  analysisId: string,
  userId: string
): Promise<AnalysisSummary> {
  const analysis = await getOwnedAnalysis(analysisId, userId);

  const [resume, job] = await Promise.all([
    ResumeModel.findById(analysis.resumeId).select("fileName parsedData").lean(),
    analysis.jobDescriptionId
      ? JobDescriptionModel.findById(analysis.jobDescriptionId)
          .select("jobTitle companyName")
          .lean()
      : Promise.resolve(null),
  ]);

  return toAnalysisSummary(analysis, resume, job);
}

/**
 * Fetch the authenticated user's most recent hydrated analysis report, if one exists.
 */
export async function getLatestUserAnalysisSummary(
  userId: string
): Promise<AnalysisSummary | null> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");
  const latest = await AnalysisModel.findOne({ userId: ownerObjectId })
    .sort({ createdAt: -1 })
    .lean();

  if (!latest) {
    return null;
  }

  const [resume, job] = await Promise.all([
    ResumeModel.findById(latest.resumeId).select("fileName parsedData").lean(),
    latest.jobDescriptionId
      ? JobDescriptionModel.findById(latest.jobDescriptionId)
          .select("jobTitle companyName")
          .lean()
      : Promise.resolve(null),
  ]);

  return toAnalysisSummary({ ...latest, _id: latest._id.toString() }, resume, job);
}

/**
 * List hydrated analysis summaries owned by a user using batched resume/job lookups.
 */
export async function listUserAnalysisSummaries(
  userId: string,
  pagination: PaginationParams,
  filters: AnalysisQueryFilters = {}
): Promise<PaginatedResult<AnalysisSummary>> {
  const result = await listUserAnalyses(userId, pagination, filters);
  if (result.items.length === 0) {
    return { items: [], pagination: result.pagination };
  }

  const resumeIds = [...new Set(result.items.map((item) => item.resumeId.toString()))];
  const jobIds = [
    ...new Set(
      result.items
        .map((item) => item.jobDescriptionId?.toString())
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const [resumes, jobs] = await Promise.all([
    ResumeModel.find({ _id: { $in: resumeIds } })
      .select("fileName parsedData")
      .lean(),
    jobIds.length > 0
      ? JobDescriptionModel.find({ _id: { $in: jobIds } })
          .select("jobTitle companyName")
          .lean()
      : Promise.resolve([]),
  ]);

  const resumeMap = new Map(resumes.map((r) => [r._id.toString(), r]));
  const jobMap = new Map(jobs.map((j) => [j._id.toString(), j]));

  return {
    items: result.items.map((doc) =>
      toAnalysisSummary(
        doc,
        resumeMap.get(doc.resumeId.toString()),
        doc.jobDescriptionId ? jobMap.get(doc.jobDescriptionId.toString()) : null
      )
    ),
    pagination: result.pagination,
  };
}

/**
 * Delete an analysis record strictly owned by the requester.
 */
export async function deleteOwnedAnalysis(
  analysisId: string,
  userId: string
): Promise<{ deleted: true; id: string }> {
  await getOwnedAnalysis(analysisId, userId);
  const objectId = assertValidObjectId(analysisId, "analysis");
  await AnalysisModel.findByIdAndDelete(objectId);
  return { deleted: true, id: analysisId };
}

/**
 * Aggregate live KPIs, score progression chart series, and recent analyses for a user's dashboard.
 */
export async function getDashboardAnalytics(
  userId: string
): Promise<DashboardAnalyticsData> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");

  const [totalResumes, recentResult, allScores] = await Promise.all([
    ResumeModel.countDocuments({ userId: ownerObjectId }),
    listUserAnalysisSummaries(
      userId,
      { page: 1, limit: 5, skip: 0 },
      { sort: "date-desc" }
    ),
    AnalysisModel.find({ userId: ownerObjectId })
      .sort({ createdAt: 1 })
      .select("title analysisType overallScore createdAt")
      .lean(),
  ]);

  const atsScores = allScores
    .filter((item) => item.analysisType === "ats")
    .map((item) => item.overallScore);
  const matchScores = allScores
    .filter((item) => item.analysisType === "job_match")
    .map((item) => item.overallScore);
  const allOverallScores = allScores.map((item) => item.overallScore);

  const averageBase = atsScores.length > 0 ? atsScores : allOverallScores;
  const averageAtsScore =
    averageBase.length > 0
      ? Math.round(
          averageBase.reduce((sum, score) => sum + score, 0) / averageBase.length
        )
      : null;

  const scoreDelta =
    atsScores.length >= 2
      ? atsScores[atsScores.length - 1] - atsScores[0]
      : null;

  const highestMatchScore =
    matchScores.length > 0 ? Math.max(...matchScores) : null;

  const scoreHistory: ScoreHistoryPoint[] = allScores.slice(-12).map((item) => ({
    date: item.createdAt.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
    }),
    atsScore: item.analysisType === "ats" ? item.overallScore : null,
    matchScore: item.analysisType === "job_match" ? item.overallScore : null,
    label: item.title,
  }));

  return {
    totalResumes,
    totalAnalyses: allScores.length,
    averageAtsScore,
    scoreDelta,
    totalJobMatches: matchScores.length,
    highestMatchScore,
    recentAnalyses: recentResult.items,
    scoreHistory,
  };
}

/**
 * Permanently delete all database records owned by a user during account deletion.
 */
export async function deleteUserAccountData(userId: string): Promise<void> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");

  await Promise.all([
    AnalysisModel.deleteMany({ userId: ownerObjectId }),
    JobDescriptionModel.deleteMany({ userId: ownerObjectId }),
    ResumeModel.deleteMany({ userId: ownerObjectId }),
  ]);

  await UserModel.findByIdAndDelete(ownerObjectId);
}
