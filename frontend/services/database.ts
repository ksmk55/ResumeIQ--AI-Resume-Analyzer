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
import {
  deleteStoredResumeFile,
  deleteUserUploadsDirectory,
} from "@/services/storage";
import type {
  AnalysisSummary,
  DashboardAnalyticsData,
  ParsedResumeData,
  ResumeOption,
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
  pagination: PaginationParams,
  options: { search?: string } = {}
): Promise<PaginatedResult<IResume & { _id: string }>> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");
  const filter: Record<string, unknown> = { userId: ownerObjectId };
  if (options.search && options.search.trim().length > 0) {
    const safeRegex = { $regex: escapeRegExp(options.search.trim()), $options: "i" };
    filter.$or = [{ title: safeRegex }, { fileName: safeRegex }];
  }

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
 * Fetch lightweight resume selector options for ATS / Job Match dropdowns without heavy parsedData.
 */
export async function listUserResumeOptions(
  userId: string,
  limit = 100
): Promise<ResumeOption[]> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");
  const docs = await ResumeModel.find({ userId: ownerObjectId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .select("title fileName fileType createdAt")
    .lean();

  return docs.map((doc) => ({
    id: doc._id.toString(),
    title: doc.title,
    fileName: doc.fileName,
    fileType: doc.fileType,
    createdAt: doc.createdAt.toISOString(),
  }));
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
 * Delete a saved job description owned by the requester and detach references from analyses.
 */
export async function deleteOwnedJob(
  jobId: string,
  userId: string
): Promise<{ deleted: true; id: string }> {
  await getOwnedJob(jobId, userId);
  const jobObjectId = assertValidObjectId(jobId, "job description");
  const ownerObjectId = assertValidObjectId(userId, "user");

  await Promise.all([
    AnalysisModel.updateMany(
      { userId: ownerObjectId, jobDescriptionId: jobObjectId },
      { $set: { jobDescriptionId: null } }
    ),
    JobDescriptionModel.findOneAndDelete({
      _id: jobObjectId,
      userId: ownerObjectId,
    }),
  ]);

  return { deleted: true, id: jobId };
}

/**
 * List analyses owned by the authenticated user with search, type filter, sorting, and pagination.
 */
export async function listUserAnalyses(
  userId: string,
  pagination: PaginationParams,
  filters: AnalysisQueryFilters = {},
  options: { compact?: boolean } = {}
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

  const query = AnalysisModel.find(mongoFilter)
    .sort(sortOrder)
    .skip(pagination.skip)
    .limit(pagination.limit);

  if (options.compact) {
    query.select(
      "-recommendations -skillGaps -extractedKeywords -missingKeywords -weaknesses -missingInformation"
    );
  }

  const [items, total] = await Promise.all([
    query.lean(),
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

export const EMPTY_PARSED_DATA: ParsedResumeData = {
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
  resume?: { fileName?: string; parsedData?: ParsedResumeData } | null,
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
    ...(typeof doc.cosineSimilarity === "number"
      ? { cosineSimilarity: doc.cosineSimilarity }
      : {}),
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
    ...(doc.securityWarnings?.length
      ? { securityWarnings: doc.securityWarnings }
      : {}),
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
  userId: string,
  analysisType?: "ats" | "job_match"
): Promise<AnalysisSummary | null> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");
  const filter: Record<string, unknown> = { userId: ownerObjectId };
  if (analysisType) {
    filter.analysisType = analysisType;
  }

  const latest = await AnalysisModel.findOne(filter)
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
  filters: AnalysisQueryFilters = {},
  options: { includeParsedData?: boolean; compact?: boolean } = {}
): Promise<PaginatedResult<AnalysisSummary>> {
  const includeParsedData = options.includeParsedData ?? true;
  const result = await listUserAnalyses(userId, pagination, filters, {
    compact: options.compact,
  });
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
      .select(includeParsedData ? "fileName parsedData" : "fileName")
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
  await AnalysisModel.findOneAndDelete({
    _id: objectId,
    userId: assertValidObjectId(userId, "user"),
  });
  return { deleted: true, id: analysisId };
}

interface DashboardAggregateFacetResult {
  overall: Array<{ totalAnalyses: number; avgAll: number | null }>;
  atsStats: Array<{
    count: number;
    avgScore: number | null;
    firstScore: number;
    lastScore: number;
  }>;
  matchStats: Array<{ count: number; highestScore: number | null }>;
  recentHistory: Array<{
    title: string;
    analysisType: "ats" | "job_match";
    overallScore: number;
    createdAt: Date;
  }>;
}

/**
 * Aggregate live KPIs, score progression chart series, and recent analyses for a user's dashboard
 * without loading unbounded historical analysis documents into application memory.
 */
export async function getDashboardAnalytics(
  userId: string
): Promise<DashboardAnalyticsData> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");

  const [totalResumes, recentResult, facetRows] = await Promise.all([
    ResumeModel.countDocuments({ userId: ownerObjectId }),
    listUserAnalysisSummaries(
      userId,
      { page: 1, limit: 5, skip: 0 },
      { sort: "date-desc" },
      { includeParsedData: false, compact: true }
    ),
    AnalysisModel.aggregate<DashboardAggregateFacetResult>([
      { $match: { userId: ownerObjectId } },
      { $sort: { createdAt: 1 } },
      {
        $facet: {
          overall: [
            {
              $group: {
                _id: null,
                totalAnalyses: { $sum: 1 },
                avgAll: { $avg: "$overallScore" },
              },
            },
          ],
          atsStats: [
            { $match: { analysisType: "ats" } },
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                avgScore: { $avg: "$overallScore" },
                firstScore: { $first: "$overallScore" },
                lastScore: { $last: "$overallScore" },
              },
            },
          ],
          matchStats: [
            { $match: { analysisType: "job_match" } },
            {
              $group: {
                _id: null,
                count: { $sum: 1 },
                highestScore: { $max: "$overallScore" },
              },
            },
          ],
          recentHistory: [
            { $sort: { createdAt: -1 } },
            { $limit: 12 },
            { $sort: { createdAt: 1 } },
            {
              $project: {
                _id: 0,
                title: 1,
                analysisType: 1,
                overallScore: 1,
                createdAt: 1,
              },
            },
          ],
        },
      },
    ]),
  ]);

  const stats = facetRows[0];
  const overall = stats?.overall[0];
  const ats = stats?.atsStats[0];
  const matches = stats?.matchStats[0];
  const historyRows = stats?.recentHistory ?? [];

  const totalAnalyses = overall?.totalAnalyses ?? 0;
  const averageRaw =
    ats && ats.count > 0 ? ats.avgScore : (overall?.avgAll ?? null);
  const averageAtsScore =
    typeof averageRaw === "number" ? Math.round(averageRaw) : null;

  const scoreDelta =
    ats && ats.count >= 2 ? ats.lastScore - ats.firstScore : null;

  const totalJobMatches = matches?.count ?? 0;
  const highestMatchScore =
    typeof matches?.highestScore === "number" ? matches.highestScore : null;

  const scoreHistory: ScoreHistoryPoint[] = historyRows.map((item) => ({
    date: item.createdAt.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      timeZone: "UTC",
    }),
    atsScore: item.analysisType === "ats" ? item.overallScore : null,
    matchScore: item.analysisType === "job_match" ? item.overallScore : null,
    label: item.title,
  }));

  return {
    totalResumes,
    totalAnalyses,
    averageAtsScore,
    scoreDelta,
    totalJobMatches,
    highestMatchScore,
    recentAnalyses: recentResult.items,
    scoreHistory,
  };
}

/**
 * Permanently delete all database records AND stored resume binaries owned by a user during account deletion.
 */
export async function deleteUserAccountData(userId: string): Promise<void> {
  await connectToDatabase();
  const ownerObjectId = assertValidObjectId(userId, "user");

  const storedResumes = await ResumeModel.find({ userId: ownerObjectId })
    .select("fileUrl storagePublicId")
    .lean();

  await Promise.all([
    AnalysisModel.deleteMany({ userId: ownerObjectId }),
    JobDescriptionModel.deleteMany({ userId: ownerObjectId }),
    ResumeModel.deleteMany({ userId: ownerObjectId }),
  ]);

  await UserModel.findByIdAndDelete(ownerObjectId);

  await Promise.allSettled(
    storedResumes.map((resume) =>
      deleteStoredResumeFile({
        fileUrl: resume.fileUrl,
        storagePublicId: resume.storagePublicId,
      })
    )
  );
  await deleteUserUploadsDirectory(userId);
}
