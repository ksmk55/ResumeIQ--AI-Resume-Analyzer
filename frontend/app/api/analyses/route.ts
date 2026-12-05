import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/session";
import { handleApiError } from "@/lib/db/errors";
import { parsePaginationParams } from "@/lib/db/pagination";
import {
  listUserAnalysisSummaries,
  type AnalysisQueryFilters,
} from "@/services/database";

const ALLOWED_TYPES = new Set(["ats", "job_match"]);
const ALLOWED_SORTS = new Set([
  "date-desc",
  "date-asc",
  "score-desc",
  "score-asc",
]);

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireApiAuth();
    const params = request.nextUrl.searchParams;
    const pagination = parsePaginationParams(params);

    const rawType = params.get("type");
    const rawSort = params.get("sort");
    const rawSearch = params.get("search") ?? undefined;
    const rawDays = params.get("days");
    const parsedDays = rawDays ? Number.parseInt(rawDays, 10) : NaN;

    const filters: AnalysisQueryFilters = {
      search: rawSearch,
      analysisType:
        rawType && ALLOWED_TYPES.has(rawType)
          ? (rawType as AnalysisQueryFilters["analysisType"])
          : undefined,
      sort:
        rawSort && ALLOWED_SORTS.has(rawSort)
          ? (rawSort as AnalysisQueryFilters["sort"])
          : "date-desc",
      ...(Number.isFinite(parsedDays) && parsedDays > 0
        ? { days: Math.min(parsedDays, 365) }
        : {}),
    };

    const result = await listUserAnalysisSummaries(
      authUser.id,
      pagination,
      filters
    );

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
