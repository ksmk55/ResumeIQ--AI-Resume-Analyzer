import { metric } from "@vercel/functions";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { assertValidObjectId, BadRequestError } from "@/lib/db/ownership";
import { connectToDatabase } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rate-limit";
import { ResumeModel } from "@/models";
import { parseResumeTextViaAiService } from "@/services/ai-client";
import { getOwnedResume } from "@/services/database";

const parseResumeBodySchema = z.object({
  resumeId: z.string().trim().min(1, "resumeId is required"),
});

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    const authUser = await requireApiAuth();
    enforceRateLimit(request, "ai:parse-resume", 30, 60 * 60 * 1000, authUser.id);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }

    const { resumeId } = parseResumeBodySchema.parse(rawBody);
    const resume = await getOwnedResume(resumeId, authUser.id, {
      includeExtractedText: true,
    });

    if (!resume.extractedText || resume.extractedText.trim().length < 20) {
      throw new BadRequestError(
        "Resume does not contain sufficient extracted text to parse."
      );
    }

    const nlpResult = await parseResumeTextViaAiService(resume.extractedText);

    await connectToDatabase();
    const resumeObjectId = assertValidObjectId(resumeId, "resume");
    const ownerObjectId = assertValidObjectId(authUser.id, "user");
    await ResumeModel.findOneAndUpdate(
      { _id: resumeObjectId, userId: ownerObjectId },
      {
        $set: {
          parsedData: nlpResult.parsedData,
          securityWarnings: nlpResult.securityWarnings,
        },
      },
      { runValidators: true, returnDocument: "after" }
    );

    metric("ai.parse_resume", 1, { outcome: "success" });

    return NextResponse.json({
      success: true,
      data: {
        resumeId,
        parsedData: nlpResult.parsedData,
        keywords: nlpResult.keywords,
        securityWarnings: nlpResult.securityWarnings,
      },
    });
  } catch (error) {
    metric("ai.parse_resume", 1, { outcome: "error" });
    return handleApiError(error);
  } finally {
    metric("ai.parse_resume.duration_ms", performance.now() - startedAt);
  }
}
