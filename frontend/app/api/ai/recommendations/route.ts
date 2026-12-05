import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import { generateRecommendationsSchema } from "@/lib/validations/analysis";
import { AnalysisModel } from "@/models";
import { generateAiRecommendationsViaAiService } from "@/services/ai-client";
import {
  getOwnedAnalysis,
  getOwnedJob,
  getOwnedResume,
  toAnalysisSummary,
} from "@/services/database";

export async function POST(request: NextRequest) {
  const startedAt = performance.now();
  let providerTag = "unknown";

  try {
    const authUser = await requireApiAuth();
    enforceRateLimit(request, "ai:recommendations", 20, 60 * 60 * 1000);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const { analysisId } = generateRecommendationsSchema.parse(rawBody);
    const analysis = await getOwnedAnalysis(analysisId, authUser.id);
    const resume = await getOwnedResume(analysis.resumeId.toString(), authUser.id, {
      includeExtractedText: true,
    });

    if (!resume.extractedText || resume.extractedText.trim().length < 20) {
      throw new BadRequestError(
        "Resume text is insufficient to generate AI recommendations."
      );
    }

    const job = analysis.jobDescriptionId
      ? await getOwnedJob(analysis.jobDescriptionId.toString(), authUser.id).catch(
          () => null
        )
      : null;

    const aiResult = await generateAiRecommendationsViaAiService({
      extractedText: resume.extractedText,
      analysisType: analysis.analysisType,
      jobTitle: job?.jobTitle,
      companyName: job?.companyName,
      jobDescription: job?.description,
      missingSkills: analysis.missingSkills,
      missingKeywords: analysis.missingKeywords,
      weaknesses: analysis.weaknesses,
    });
    providerTag = aiResult.provider;

    const recommendationDocs = aiResult.recommendations.map(
      ({ section, priority, original, improved, reason }) => ({
        section,
        priority,
        original,
        improved,
        reason,
      })
    );

    const mergedStrengths = Array.from(
      new Set([...(analysis.strengths ?? []), ...aiResult.strengths])
    ).slice(0, 6);

    await connectToDatabase();
    const updatedDoc = await AnalysisModel.findByIdAndUpdate(
      analysisId,
      {
        $set: {
          recommendations: recommendationDocs,
          ...(aiResult.skillGaps.length > 0 ? { skillGaps: aiResult.skillGaps } : {}),
          ...(mergedStrengths.length > 0 ? { strengths: mergedStrengths } : {}),
        },
      },
      { new: true }
    ).lean();

    const persistedDoc = updatedDoc ?? {
      ...analysis,
      recommendations: recommendationDocs,
      skillGaps:
        aiResult.skillGaps.length > 0 ? aiResult.skillGaps : analysis.skillGaps,
      strengths: mergedStrengths,
    };

    metric("ai.recommendations", 1, {
      outcome: "success",
      provider: providerTag,
    });

    const summary = toAnalysisSummary(
      { ...persistedDoc, _id: analysisId },
      { fileName: resume.fileName, parsedData: resume.parsedData },
      job ? { jobTitle: job.jobTitle, companyName: job.companyName } : null
    );

    return NextResponse.json({
      success: true,
      data: {
        analysis: summary,
        provider: aiResult.provider,
        model: aiResult.model,
        securityWarnings: aiResult.securityWarnings,
      },
    });
  } catch (error) {
    metric("ai.recommendations", 1, {
      outcome: "error",
      provider: providerTag,
    });
    return handleApiError(error);
  } finally {
    metric("ai.recommendations.duration_ms", performance.now() - startedAt);
  }
}
