"""ATS heuristic compatibility scoring and job matching routes."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.security import verify_internal_api_key
from app.models.schemas import (
    AtsAnalyzeRequest,
    AtsAnalyzeResponse,
    JobMatchRequest,
    JobMatchResponse,
    RecommendationsRequest,
    RecommendationsResponse,
)
from app.services.ats_scorer import calculate_ats_score
from app.services.job_matcher import match_resume_to_job
from app.services.llm_recommender import generate_ai_recommendations
from app.utils.text_cleaner import (
    clean_extracted_text,
    detect_prompt_injection_patterns,
)

router = APIRouter(tags=["ATS Scoring"])


@router.post(
    "/analyze-ats",
    response_model=AtsAnalyzeResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Compute transparent heuristic ATS compatibility score for a resume",
)
def analyze_resume_ats(payload: AtsAnalyzeRequest) -> AtsAnalyzeResponse:
    """Clean untrusted resume text and run weighted 8-category ATS evaluation."""
    cleaned = clean_extracted_text(payload.extracted_text)
    if len(cleaned) < 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resume text is insufficient for ATS scoring after normalization.",
        )

    combined_warnings = list(
        dict.fromkeys(
            [*payload.security_warnings, *detect_prompt_injection_patterns(cleaned)]
        )
    )

    return calculate_ats_score(
        extracted_text=cleaned,
        parsed_data=payload.parsed_data,
        page_count=payload.page_count,
        target_role=payload.target_role,
        security_warnings=combined_warnings,
    )


@router.post(
    "/match-job",
    response_model=JobMatchResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Compare resume against a target job description using TF-IDF & NLP",
)
def match_resume_job_description(payload: JobMatchRequest) -> JobMatchResponse:
    """Compute TF-IDF cosine similarity, skill gaps, and compatibility scores."""
    cleaned_resume = clean_extracted_text(payload.extracted_text)
    cleaned_jd = clean_extracted_text(payload.job_description)

    if len(cleaned_resume) < 20 or len(cleaned_jd) < 50:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both resume text and job description must contain sufficient selectable text.",
        )

    return match_resume_to_job(
        resume_text=cleaned_resume,
        job_title=payload.job_title,
        company_name=payload.company_name,
        job_description=cleaned_jd,
        required_skills=payload.required_skills,
        preferred_skills=payload.preferred_skills,
        parsed_data=payload.parsed_data,
    )


@router.post(
    "/generate-recommendations",
    response_model=RecommendationsResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Generate side-by-side AI resume improvements and portfolio skill-gap projects",
)
async def generate_recommendations_route(
    payload: RecommendationsRequest,
) -> RecommendationsResponse:
    """Invoke configured LLM provider (Gemini/OpenAI) with heuristic fallback."""
    cleaned_resume = clean_extracted_text(payload.extracted_text)
    if len(cleaned_resume) < 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resume text is insufficient for AI recommendation generation.",
        )

    cleaned_jd = (
        clean_extracted_text(payload.job_description)
        if payload.job_description
        else None
    )

    return await generate_ai_recommendations(
        extracted_text=cleaned_resume,
        parsed_data=payload.parsed_data,
        analysis_type=payload.analysis_type,
        job_title=payload.job_title,
        company_name=payload.company_name,
        job_description=cleaned_jd,
        missing_skills=payload.missing_skills,
        missing_keywords=payload.missing_keywords,
        weaknesses=payload.weaknesses,
    )
