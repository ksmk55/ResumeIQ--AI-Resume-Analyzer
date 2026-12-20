"""Shared Pydantic v2 schemas for the ResumeIQ AI microservice."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Structured health check response returned by GET /health."""

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    timestamp: datetime
    capabilities: dict[str, bool] = Field(default_factory=dict)


class ServiceInfoResponse(BaseModel):
    """Service metadata returned by GET /."""

    name: str
    version: str
    docs_url: str | None = None


class ParsedContactPreview(BaseModel):
    """Baseline contact metadata extracted during document parsing."""

    full_name: str | None = None
    email: str | None = None
    phone: str | None = None
    linkedin_url: str | None = None
    github_url: str | None = None


class EducationItem(BaseModel):
    """Parsed education entry."""

    institution: str
    degree: str
    field_of_study: str | None = None
    start_date: str | None = None
    end_date: str | None = None


class ExperienceItem(BaseModel):
    """Parsed work experience entry."""

    company: str
    title: str
    start_date: str | None = None
    end_date: str | None = None
    highlights: list[str] = Field(default_factory=list)


class ProjectItem(BaseModel):
    """Parsed portfolio or academic project entry."""

    name: str
    description: str
    technologies: list[str] = Field(default_factory=list)


class ParsedResumeData(BaseModel):
    """Complete structured resume profile extracted via NLP & regex rules."""

    full_name: str | None = None
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    linkedin_url: str | None = None
    github_url: str | None = None
    summary: str | None = None
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)


class DocumentParseResponse(BaseModel):
    """Structured document extraction & NLP response returned by POST /parse-resume."""

    file_name: str
    file_type: Literal["pdf", "docx"]
    file_size_bytes: int
    page_count: int
    char_count: int
    word_count: int
    extracted_text: str
    contact_preview: ParsedContactPreview
    parsed_data: ParsedResumeData
    keywords: list[str] = Field(default_factory=list)
    security_warnings: list[str] = Field(default_factory=list)


class ExtractSkillsRequest(BaseModel):
    """Input payload for POST /extract-skills."""

    text: str = Field(min_length=10, max_length=150_000)
    top_k: int = Field(default=20, ge=1, le=50)


class ExtractSkillsResponse(BaseModel):
    """Extracted skills and TF-IDF keywords returned by POST /extract-skills."""

    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)


class ParseTextRequest(BaseModel):
    """Input payload for POST /parse-resume-text."""

    text: str = Field(min_length=20, max_length=150_000)


class ParseTextResponse(BaseModel):
    """Structured NLP resume parsing result returned by POST /parse-resume-text."""

    parsed_data: ParsedResumeData
    keywords: list[str] = Field(default_factory=list)
    security_warnings: list[str] = Field(default_factory=list)


ScoreCategory = Literal[
    "structure",
    "completeness",
    "keywords",
    "skills",
    "experience",
    "education",
    "formatting",
    "readability",
]

RecommendationSection = Literal[
    "Summary",
    "Technical Skills",
    "Work Experience",
    "Projects",
    "Achievement Statements",
    "Keywords",
    "Grammar & Clarity",
]

RecommendationPriority = Literal["high", "medium", "low"]


class ScoreBreakdownItem(BaseModel):
    """Weighted ATS compatibility category score and transparent rationale."""

    category: ScoreCategory
    label: str
    score: int = Field(ge=0)
    max_score: int = Field(ge=1)
    rationale: str


class RecommendationItem(BaseModel):
    """Structured side-by-side improvement recommendation."""

    section: RecommendationSection
    priority: RecommendationPriority
    original: str
    improved: str
    reason: str


class AtsAnalyzeRequest(BaseModel):
    """Input payload for POST /analyze-ats."""

    extracted_text: str = Field(min_length=20, max_length=150_000)
    parsed_data: ParsedResumeData | None = None
    page_count: int = Field(default=1, ge=1, le=50)
    file_type: Literal["pdf", "docx"] = "pdf"
    target_role: str | None = Field(default=None, max_length=120)
    security_warnings: list[str] = Field(default_factory=list)


class AtsAnalyzeResponse(BaseModel):
    """Transparent heuristic ATS evaluation returned by POST /analyze-ats."""

    overall_score: int = Field(ge=0, le=100)
    disclaimer: str
    score_breakdown: list[ScoreBreakdownItem]
    parsed_data: ParsedResumeData
    matched_skills: list[str] = Field(default_factory=list)
    extracted_keywords: list[str] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    security_warnings: list[str] = Field(default_factory=list)
    recommendations: list[RecommendationItem] = Field(default_factory=list)


class AlignmentItem(BaseModel):
    """Experience or education alignment score with explanation."""

    score: int = Field(ge=0, le=100)
    summary: str


class SkillGapItem(BaseModel):
    """Structured missing skill gap guidance."""

    skill: str
    priority: Literal["required", "preferred"]
    transferable_from: str | None = None
    learning_topics: list[str] = Field(default_factory=list)
    practical_project: str


class JobMatchRequest(BaseModel):
    """Input payload for POST /match-job."""

    extracted_text: str = Field(min_length=20, max_length=150_000)
    parsed_data: ParsedResumeData | None = None
    job_title: str = Field(min_length=2, max_length=120)
    company_name: str = Field(min_length=2, max_length=120)
    job_description: str = Field(min_length=50, max_length=25_000)
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)


class JobMatchResponse(BaseModel):
    """Structured job compatibility score and gap analysis returned by POST /match-job."""

    overall_score: int = Field(ge=0, le=100)
    cosine_similarity: float = Field(ge=0.0, le=1.0)
    disclaimer: str
    score_breakdown: list[ScoreBreakdownItem]
    parsed_data: ParsedResumeData
    matched_skills: list[str] = Field(default_factory=list)
    partially_matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    extracted_keywords: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    experience_alignment: AlignmentItem
    education_alignment: AlignmentItem
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    security_warnings: list[str] = Field(default_factory=list)
    skill_gaps: list[SkillGapItem] = Field(default_factory=list)
    recommendations: list[RecommendationItem] = Field(default_factory=list)


class RecommendationsRequest(BaseModel):
    """Input payload for POST /generate-recommendations."""

    extracted_text: str = Field(min_length=20, max_length=150_000)
    parsed_data: ParsedResumeData | None = None
    analysis_type: Literal["ats", "job_match"] = "ats"
    job_title: str | None = Field(default=None, max_length=120)
    company_name: str | None = Field(default=None, max_length=120)
    job_description: str | None = Field(default=None, max_length=25_000)
    missing_skills: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)


class RecommendationsResponse(BaseModel):
    """Structured AI improvement & skill gap suggestions from POST /generate-recommendations."""

    provider: Literal["openai", "gemini", "heuristic"]
    model: str
    recommendations: list[RecommendationItem] = Field(default_factory=list)
    skill_gaps: list[SkillGapItem] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    security_warnings: list[str] = Field(default_factory=list)
