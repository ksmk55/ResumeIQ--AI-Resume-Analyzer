import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { assertValidObjectId, BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import { jobMatchSchema, parseSkillTags } from "@/lib/validations/job";
import { AnalysisModel, JobDescriptionModel, ResumeModel } from "@/models";
import { matchResumeToJobViaAiService } from "@/services/ai-client";
import { getOwnedResume, toAnalysisSummary } from "@/services/database";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    const authUser = await requireApiAuth();
    enforceRateLimit(request, "ai:match-job", 25, 60 * 60 * 1000, authUser.id);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const input = jobMatchSchema.parse(rawBody);
    const resume = await getOwnedResume(input.resumeId, authUser.id, {
      includeExtractedText: true,
    });

    if (!resume.extractedText || resume.extractedText.trim().length < 20) {
      throw new BadRequestError(
        "Selected resume does not contain enough selectable text for job matching."
      );
    }

    const requiredSkills = parseSkillTags(input.requiredSkills);
    const preferredSkills = parseSkillTags(input.preferredSkills ?? "");

    const matchResult = await matchResumeToJobViaAiService({
      extractedText: resume.extractedText,
      jobTitle: input.jobTitle,
      companyName: input.companyName,
      jobDescription: input.description,
      requiredSkills,
      preferredSkills,
      parsedData: resume.parsedData,
    });

    await connectToDatabase();
    const resumeObjectId = assertValidObjectId(input.resumeId, "resume");
    const ownerObjectId = assertValidObjectId(authUser.id, "user");

    const jobDoc = await JobDescriptionModel.create({
      userId: authUser.id,
      jobTitle: input.jobTitle,
      companyName: input.companyName,
      description: input.description,
      requiredSkills,
      preferredSkills,
    });

    const matchTitle = `${input.jobTitle} — ${input.companyName} Match`.slice(0, 180);
    const mergedWarnings = Array.from(
      new Set([
        ...(resume.securityWarnings ?? []),
        ...(matchResult.securityWarnings ?? []),
      ])
    );

    let analysisDoc;
    try {
      const [, createdAnalysis] = await Promise.all([
        ResumeModel.findOneAndUpdate(
          { _id: resumeObjectId, userId: ownerObjectId },
          { $set: { parsedData: matchResult.parsedData } },
          { runValidators: true, returnDocument: "after" }
        ),
        AnalysisModel.create({
          userId: authUser.id,
          resumeId: input.resumeId,
          jobDescriptionId: jobDoc._id,
          title: matchTitle,
          analysisType: "job_match",
          overallScore: matchResult.overallScore,
          cosineSimilarity: matchResult.cosineSimilarity,
          disclaimer: matchResult.disclaimer,
          scoreBreakdown: matchResult.scoreBreakdown,
          matchedSkills: matchResult.matchedSkills,
          partiallyMatchedSkills: matchResult.partiallyMatchedSkills,
          missingSkills: matchResult.missingSkills,
          extractedKeywords: matchResult.extractedKeywords,
          missingKeywords: matchResult.missingKeywords,
          recommendations: matchResult.recommendations.map(
            ({ section, priority, original, improved, reason }) => ({
              section,
              priority,
              original,
              improved,
              reason,
            })
          ),
          skillGaps: matchResult.skillGaps,
          strengths: matchResult.strengths,
          weaknesses: matchResult.weaknesses,
          missingInformation: matchResult.missingInformation,
          securityWarnings: mergedWarnings,
          experienceAlignment: matchResult.experienceAlignment,
          educationAlignment: matchResult.educationAlignment,
        }),
      ]);
      analysisDoc = createdAnalysis;
    } catch (err) {
      await JobDescriptionModel.findOneAndDelete({
        _id: jobDoc._id,
        userId: ownerObjectId,
      }).catch(() => undefined);
      throw err;
    }

    metric("ai.match_job", 1, { outcome: "success" });

    const summary = toAnalysisSummary(
      {
        _id: analysisDoc._id,
        userId: analysisDoc.userId,
        resumeId: analysisDoc.resumeId,
        jobDescriptionId: analysisDoc.jobDescriptionId,
        title: analysisDoc.title,
        analysisType: analysisDoc.analysisType,
        overallScore: analysisDoc.overallScore,
        cosineSimilarity:
          analysisDoc.cosineSimilarity ?? matchResult.cosineSimilarity,
        disclaimer: analysisDoc.disclaimer,
        scoreBreakdown: analysisDoc.scoreBreakdown,
        matchedSkills: analysisDoc.matchedSkills,
        partiallyMatchedSkills: analysisDoc.partiallyMatchedSkills,
        missingSkills: analysisDoc.missingSkills,
        extractedKeywords: analysisDoc.extractedKeywords,
        missingKeywords: analysisDoc.missingKeywords,
        recommendations: analysisDoc.recommendations,
        skillGaps: analysisDoc.skillGaps,
        strengths: analysisDoc.strengths,
        weaknesses: analysisDoc.weaknesses,
        missingInformation: analysisDoc.missingInformation,
        securityWarnings: analysisDoc.securityWarnings,
        experienceAlignment: analysisDoc.experienceAlignment,
        educationAlignment: analysisDoc.educationAlignment,
        createdAt: analysisDoc.createdAt ?? new Date(),
      },
      {
        fileName: resume.fileName,
        parsedData: matchResult.parsedData,
      },
      {
        jobTitle: jobDoc.jobTitle,
        companyName: jobDoc.companyName,
      }
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          analysis: summary,
          cosineSimilarity: matchResult.cosineSimilarity,
          jobDescriptionId: jobDoc._id.toString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    metric("ai.match_job", 1, { outcome: "error" });
    return handleApiError(error);
  } finally {
    metric("ai.match_job.duration_ms", performance.now() - startedAt);
  }
}
