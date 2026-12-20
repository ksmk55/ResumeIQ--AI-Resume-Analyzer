"""Structured resume parsing combining section segmentation, regex, and spaCy NER."""

import re

from app.models.schemas import (
    EducationItem,
    ExperienceItem,
    ParsedResumeData,
    ProjectItem,
)
from app.services.keyword_extractor import get_nlp_pipeline
from app.services.skill_extractor import extract_skills

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(
    r"(?:(?<!\d)\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{3,4}(?!\d)"
)
LINKEDIN_RE = re.compile(
    r"(?:https?://)?(?:www\.)?linkedin\.com/in/[A-Za-z0-9_.-]+/?", re.IGNORECASE
)
GITHUB_RE = re.compile(
    r"(?:https?://)?(?:www\.)?github\.com/[A-Za-z0-9_.-]+/?", re.IGNORECASE
)
LOCATION_RE = re.compile(
    r"\b([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?,\s*(?:[A-Z]{2}|[A-Z][a-zA-Z]+))\b"
)
DATE_RANGE_RE = re.compile(
    r"((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})\s*(?:[-–—]|to)\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}|Present|Current)",
    re.IGNORECASE,
)

SECTION_ALIASES: dict[str, tuple[str, ...]] = {
    "summary": (
        "summary",
        "professional summary",
        "profile",
        "about me",
        "objective",
        "career objective",
    ),
    "skills": (
        "skills",
        "technical skills",
        "core competencies",
        "technologies",
        "tech stack",
    ),
    "experience": (
        "experience",
        "work experience",
        "professional experience",
        "employment",
        "employment history",
        "career history",
    ),
    "projects": (
        "projects",
        "key projects",
        "personal projects",
        "selected projects",
    ),
    "education": (
        "education",
        "academic background",
        "qualifications",
    ),
    "certifications": (
        "certifications",
        "certificates",
        "licenses",
        "licenses & certifications",
    ),
}

DEGREE_RE = re.compile(
    r"\b(B\.?Tech|M\.?Tech|B\.?S\.?|M\.?S\.?|B\.?E\.?|M\.?E\.?|B\.?Sc|M\.?Sc|Ph\.?D|Bachelor(?:'s)?|Master(?:'s)?|MBA|Associate)\b",
    re.IGNORECASE,
)


def _normalize_url(raw: str | None) -> str | None:
    if not raw:
        return None
    trimmed = raw.strip().rstrip("/")
    if not trimmed.lower().startswith(("http://", "https://")):
        return f"https://{trimmed}"
    return trimmed


def _extract_valid_phone(text: str) -> str | None:
    for match in PHONE_RE.finditer(text):
        candidate = match.group(0).strip()
        digits = [ch for ch in candidate if ch.isdigit()]
        if 10 <= len(digits) <= 15:
            return candidate
    return None


def _normalize_heading(line: str) -> str:
    return re.sub(r"[:\-\s|]+$", "", line.strip()).lower()


def _detect_section(line: str) -> str | None:
    cleaned = _normalize_heading(line)
    if not cleaned or len(cleaned) > 40:
        return None
    for canonical, aliases in SECTION_ALIASES.items():
        if cleaned in aliases:
            return canonical
    return None


def _segment_sections(text: str) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {"header": []}
    current = "header"

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        section_name = _detect_section(line)
        if section_name:
            current = section_name
            sections.setdefault(current, [])
            continue
        sections.setdefault(current, []).append(line)

    return sections


def _extract_header_identity(header_lines: list[str]) -> tuple[str | None, str | None]:
    """Run spaCy NER once over header lines to extract candidate name and location."""
    nlp, has_model = get_nlp_pipeline()
    header_text = "\n".join(header_lines[:6])
    doc = nlp(header_text) if has_model and header_text else None

    full_name: str | None = None
    if doc is not None:
        for ent in doc.ents:
            if ent.label_ == "PERSON":
                candidate = ent.text.strip()
                if 2 <= len(candidate) <= 60 and "@" not in candidate:
                    full_name = candidate
                    break

    if not full_name:
        for line in header_lines[:3]:
            if (
                2 <= len(line) <= 60
                and "@" not in line
                and "http" not in line.lower()
                and not any(ch.isdigit() for ch in line)
            ):
                full_name = line
                break

    location: str | None = None
    loc_match = LOCATION_RE.search(header_text)
    if loc_match:
        location = loc_match.group(1)
    elif doc is not None:
        gpe = [ent.text.strip() for ent in doc.ents if ent.label_ in {"GPE", "LOC"}]
        if gpe:
            location = ", ".join(dict.fromkeys(gpe[:2]))

    return full_name, location


def _parse_education(lines: list[str]) -> list[EducationItem]:
    if not lines:
        return []

    items: list[EducationItem] = []
    current_institution = ""
    current_degree = ""
    current_field: str | None = None
    start_date: str | None = None
    end_date: str | None = None

    def flush() -> None:
        nonlocal current_institution, current_degree, current_field, start_date, end_date
        if current_institution or current_degree:
            items.append(
                EducationItem(
                    institution=current_institution or "Institution",
                    degree=current_degree or "Degree",
                    field_of_study=current_field,
                    start_date=start_date,
                    end_date=end_date,
                )
            )
        current_institution = ""
        current_degree = ""
        current_field = None
        start_date = None
        end_date = None

    for line in lines:
        date_match = DATE_RANGE_RE.search(line)
        line_clean = DATE_RANGE_RE.sub("", line).strip(" |,-–—")
        degree_match = DEGREE_RE.search(line_clean)

        if degree_match:
            if current_degree:
                flush()
            current_degree = degree_match.group(0)
            in_split = re.split(r"\bin\b", line_clean, maxsplit=1, flags=re.IGNORECASE)
            if len(in_split) == 2:
                current_field = in_split[1].strip(" ,-|")
            if date_match:
                start_date, end_date = date_match.group(1), date_match.group(2)
        elif not current_institution and line_clean:
            current_institution = line_clean
            if date_match:
                start_date, end_date = date_match.group(1), date_match.group(2)
        elif date_match and not start_date:
            start_date, end_date = date_match.group(1), date_match.group(2)

    flush()
    return items


def _parse_experience(lines: list[str]) -> list[ExperienceItem]:
    if not lines:
        return []

    items: list[ExperienceItem] = []
    current_title = ""
    current_company = ""
    start_date: str | None = None
    end_date: str | None = None
    highlights: list[str] = []

    def flush() -> None:
        nonlocal current_title, current_company, start_date, end_date, highlights
        if current_title or current_company or highlights:
            items.append(
                ExperienceItem(
                    company=current_company or "Organization",
                    title=current_title or "Role",
                    start_date=start_date,
                    end_date=end_date,
                    highlights=highlights,
                )
            )
        current_title = ""
        current_company = ""
        start_date = None
        end_date = None
        highlights = []

    for raw in lines:
        is_bullet = raw.startswith(("-", "•", "*", "▪"))
        cleaned = raw.lstrip("-•*▪ ").strip()
        if not cleaned:
            continue

        if is_bullet:
            highlights.append(cleaned)
            continue

        date_match = DATE_RANGE_RE.search(cleaned)
        without_date = DATE_RANGE_RE.sub("", cleaned).strip(" |,-–—()")
        looks_like_role_separator = (
            len(without_date) <= 85
            and not without_date.endswith(".")
            and (" at " in without_date.lower() or " | " in cleaned or " - " in without_date)
        )

        if date_match or looks_like_role_separator:
            if current_title or highlights:
                flush()
            if date_match:
                start_date, end_date = date_match.group(1), date_match.group(2)

            parts = re.split(r"\s+(?:at|@|\||[-–—])\s+", without_date, maxsplit=1)
            if len(parts) == 2:
                current_title = parts[0].strip()
                current_company = parts[1].strip()
            else:
                current_title = without_date
        elif not current_company and current_title and len(without_date) < 60:
            current_company = without_date
        else:
            highlights.append(cleaned)

    flush()
    return items


def _parse_projects(lines: list[str]) -> list[ProjectItem]:
    if not lines:
        return []

    projects: list[ProjectItem] = []
    current_name = ""
    desc_parts: list[str] = []

    def flush() -> None:
        nonlocal current_name, desc_parts
        if current_name:
            description = " ".join(desc_parts).strip() or current_name
            tech_skills, _ = extract_skills(f"{current_name} {description}")
            projects.append(
                ProjectItem(
                    name=current_name,
                    description=description,
                    technologies=tech_skills,
                )
            )
        current_name = ""
        desc_parts = []

    for raw in lines:
        is_bullet = raw.startswith(("-", "•", "*", "▪"))
        cleaned = raw.lstrip("-•*▪ ").strip()
        if not cleaned:
            continue

        if not is_bullet and (":" in cleaned or "|" in cleaned or len(cleaned.split()) <= 6):
            if current_name and desc_parts:
                flush()
            if ":" in cleaned:
                name_part, desc_part = cleaned.split(":", 1)
                candidate_name = name_part.strip()
                if not candidate_name:
                    if not current_name:
                        current_name = "Project"
                    if desc_part.strip():
                        desc_parts.append(desc_part.strip())
                    continue
                current_name = candidate_name
                if desc_part.strip():
                    desc_parts.append(desc_part.strip())
            else:
                if current_name:
                    flush()
                current_name = cleaned.split("|")[0].strip() or "Project"
        else:
            if not current_name:
                current_name = "Project"
            desc_parts.append(cleaned)

    flush()
    return projects


def _parse_certifications(lines: list[str]) -> list[str]:
    certs: list[str] = []
    for line in lines:
        cleaned = line.lstrip("-•*▪ ").strip()
        if cleaned:
            certs.append(cleaned)
    return certs


def segment_resume_sections(text: str) -> dict[str, list[str]]:
    """Split resume text into normalized structural sections."""
    return _segment_sections(text)


def parse_resume_nlp(text: str) -> ParsedResumeData:
    """Parse extracted resume text into structured profile, skills, and sections."""
    sections = _segment_sections(text)
    header_lines = sections.get("header", [])
    full_name, location = _extract_header_identity(header_lines)

    email_match = EMAIL_RE.search(text)
    linkedin_match = LINKEDIN_RE.search(text)
    github_match = GITHUB_RE.search(text)

    summary_lines = sections.get("summary", [])
    summary_text = " ".join(summary_lines).strip() if summary_lines else None

    technical_skills, soft_skills = extract_skills(text)

    return ParsedResumeData(
        full_name=full_name,
        email=email_match.group(0) if email_match else None,
        phone=_extract_valid_phone(text),
        location=location,
        linkedin_url=_normalize_url(linkedin_match.group(0)) if linkedin_match else None,
        github_url=_normalize_url(github_match.group(0)) if github_match else None,
        summary=summary_text,
        technical_skills=technical_skills,
        soft_skills=soft_skills,
        education=_parse_education(sections.get("education", [])),
        experience=_parse_experience(sections.get("experience", [])),
        projects=_parse_projects(sections.get("projects", [])),
        certifications=_parse_certifications(sections.get("certifications", [])),
    )
