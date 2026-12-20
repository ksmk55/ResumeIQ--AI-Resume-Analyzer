"""Document parsing and NLP skill/profile extraction routes."""

from pathlib import PurePath
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.core.security import verify_internal_api_key
from app.models.schemas import (
    DocumentParseResponse,
    ExtractSkillsRequest,
    ExtractSkillsResponse,
    ParsedContactPreview,
    ParseTextRequest,
    ParseTextResponse,
)
from app.services.docx_parser import DOCXParseError, extract_text_from_docx
from app.services.keyword_extractor import extract_keywords
from app.services.pdf_parser import PDFParseError, extract_text_from_pdf
from app.services.resume_parser_nlp import parse_resume_nlp
from app.services.skill_extractor import extract_skills
from app.utils.text_cleaner import (
    clean_extracted_text,
    detect_prompt_injection_patterns,
)

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

router = APIRouter(tags=["Resume & NLP"])


def _process_uploaded_resume_sync(
    file_name: str,
    file_type: str,
    raw_bytes: bytes,
) -> DocumentParseResponse:
    if file_type == "pdf":
        extracted_text, page_count = extract_text_from_pdf(raw_bytes)
    else:
        extracted_text, page_count = extract_text_from_docx(raw_bytes)

    security_warnings = detect_prompt_injection_patterns(extracted_text)
    parsed_data = parse_resume_nlp(extracted_text)
    keywords = extract_keywords(extracted_text, top_k=20)

    contact_preview = ParsedContactPreview(
        full_name=parsed_data.full_name,
        email=parsed_data.email,
        phone=parsed_data.phone,
        linkedin_url=parsed_data.linkedin_url,
        github_url=parsed_data.github_url,
    )

    return DocumentParseResponse(
        file_name=file_name,
        file_type=file_type,  # type: ignore[arg-type]
        file_size_bytes=len(raw_bytes),
        page_count=page_count,
        char_count=len(extracted_text),
        word_count=len(extracted_text.split()),
        extracted_text=extracted_text,
        contact_preview=contact_preview,
        parsed_data=parsed_data,
        keywords=keywords,
        security_warnings=security_warnings,
    )


@router.post(
    "/parse-resume",
    response_model=DocumentParseResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Extract text and structured NLP profile from an uploaded PDF or DOCX resume",
)
async def parse_resume_document(
    file: UploadFile = File(...),
) -> DocumentParseResponse:
    """Validate file type/size, extract normalized text, and run NLP resume parsing."""
    try:
        raw_name = (file.filename or "resume").strip()
        file_name = PurePath(raw_name).name or "resume"
        lower_name = file_name.lower()

        if lower_name.endswith(".pdf"):
            file_type = "pdf"
        elif lower_name.endswith(".docx"):
            file_type = "docx"
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported file extension. Only .pdf and .docx files are accepted.",
            )

        raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(raw_bytes) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty.",
            )

        if len(raw_bytes) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Uploaded file exceeds the 5 MB limit.",
            )

        try:
            return await run_in_threadpool(
                _process_uploaded_resume_sync, file_name, file_type, raw_bytes
            )
        except (PDFParseError, DOCXParseError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
    finally:
        await file.close()


@router.post(
    "/parse-resume-text",
    response_model=ParseTextResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Run NLP resume profile parsing on cleaned resume text",
)
def parse_resume_text(payload: ParseTextRequest) -> ParseTextResponse:
    """Parse raw resume text into structured profile, skills, and keywords."""
    cleaned = clean_extracted_text(payload.text)
    if len(cleaned) < 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provided text must contain at least 20 characters after cleaning.",
        )

    parsed_data = parse_resume_nlp(cleaned)
    keywords = extract_keywords(cleaned, top_k=20)
    security_warnings = detect_prompt_injection_patterns(cleaned)

    return ParseTextResponse(
        parsed_data=parsed_data,
        keywords=keywords,
        security_warnings=security_warnings,
    )


@router.post(
    "/extract-skills",
    response_model=ExtractSkillsResponse,
    dependencies=[Depends(verify_internal_api_key)],
    summary="Extract normalized technical skills, soft skills, and TF-IDF keywords",
)
def extract_skills_and_keywords(
    payload: ExtractSkillsRequest,
) -> ExtractSkillsResponse:
    """Extract normalized skills and TF-IDF keywords from untrusted text."""
    cleaned = clean_extracted_text(payload.text)
    if len(cleaned) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provided text must contain at least 10 characters after cleaning.",
        )

    technical_skills, soft_skills = extract_skills(cleaned)
    keywords = extract_keywords(cleaned, top_k=payload.top_k)

    return ExtractSkillsResponse(
        technical_skills=technical_skills,
        soft_skills=soft_skills,
        keywords=keywords,
    )
