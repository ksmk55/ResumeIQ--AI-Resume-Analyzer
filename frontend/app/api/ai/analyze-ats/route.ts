import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { assertValidObjectId, BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import { runAtsAnalysisSchema } from "@/lib/validations/analysis";
import { AnalysisModel, ResumeModel } from "@/models";
import { analyzeResumeAtsViaAiService } from "@/services/ai-client";
import { getOwnedResume, toAnalysisSummary } from "@/services/database";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    const authUser = await requireApiAuth();
    enforceRateLimit(request, "ai:analyze-ats", 25, 60 * 60 * 1000, authUser.id);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const parsedBody = runAtsAnalysisSchema.parse(rawBody);
    const resume = await getOwnedResume(parsedBody.resumeId, authUser.id, {
      includeExtractedText: true,
    });

    if (!resume.extractedText || resume.extractedText.trim().length < 20) {
      throw new BadRequestError(
        "Resume does not contain enough selectable text to score."
      );
    }

    const atsResult = await analyzeResumeAtsViaAiService({
      extractedText: resume.extractedText,
      fileType: resume.fileType,
      pageCount: resume.pageCount ?? 1,
      targetRole: parsedBody.targetRole || undefined,
      parsedData: resume.parsedData,
    });

    const baseTitle =
      parsedBody.title ??
      (parsedBody.targetRole
        ? `${resume.title} — ${parsedBody.targetRole} ATS Audit`
        : `${resume.title} — ATS Audit`);
    const resolvedTitle = baseTitle.slice(0, 180).trim();

    await connectToDatabase();
    const resumeObjectId = assertValidObjectId(parsedBody.resumeId, "resume");
    const ownerObjectId = assertValidObjectId(authUser.id, "user");
    const mergedWarnings = Array.from(
      new Set([
        ...(resume.securityWarnings ?? []),
        ...(atsResult.securityWarnings ?? []),
      ])
    );

    const [, analysisDoc] = await Promise.all([
      ResumeModel.findOneAndUpdate(
        { _id: resumeObjectId, userId: ownerObjectId },
        { $set: { parsedData: atsResult.parsedData } },
        { runValidators: true, returnDocument: "after" }
      ),
      AnalysisModel.create({
        userId: authUser.id,
        resumeId: parsedBody.resumeId,
        title: resolvedTitle,
        analysisType: "ats",
        overallScore: atsResult.overallScore,
        disclaimer: atsResult.disclaimer,
        scoreBreakdown: atsResult.scoreBreakdown,
        matchedSkills: atsResult.matchedSkills,
        partiallyMatchedSkills: [],
        missingSkills: [],
        extractedKeywords: atsResult.extractedKeywords,
        missingKeywords: [],
        recommendations: atsResult.recommendations.map(
          ({ section, priority, original, improved, reason }) => ({
            section,
            priority,
            original,
            improved,
            reason,
          })
        ),
        skillGaps: [],
        strengths: atsResult.strengths,
        weaknesses: atsResult.weaknesses,
        missingInformation: atsResult.missingInformation,
        securityWarnings: mergedWarnings,
      }),
    ]);

    metric("ai.analyze_ats", 1, { outcome: "success" });

    const summary = toAnalysisSummary(
      {
        _id: analysisDoc._id,
        userId: analysisDoc.userId,
        resumeId: analysisDoc.resumeId,
        jobDescriptionId: analysisDoc.jobDescriptionId,
        title: analysisDoc.title,
        analysisType: analysisDoc.analysisType,
        overallScore: analysisDoc.overallScore,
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
        createdAt: analysisDoc.createdAt ?? new Date(),
      },
      {
        fileName: resume.fileName,
        parsedData: atsResult.parsedData,
      }
    );

    return NextResponse.json(
      {
        success: true,
        data: { analysis: summary },
      },
      { status: 201 }
    );
  } catch (error) {
    metric("ai.analyze_ats", 1, { outcome: "error" });
    return handleApiError(error);
  } finally {
    metric("ai.analyze_ats.duration_ms", performance.now() - startedAt);
  }
}
