"""Heuristic ATS compatibility scoring engine across 8 transparent dimensions."""

import re

from app.models.schemas import (
    AtsAnalyzeResponse,
    ParsedResumeData,
    RecommendationItem,
    ScoreBreakdownItem,
)
from app.services.keyword_extractor import extract_keywords
from app.services.resume_parser_nlp import parse_resume_nlp, segment_resume_sections

ATS_HEURISTIC_DISCLAIMER = (
    "Application-specific heuristic score across structure, keywords, and formatting "
    "— not a certified employer ATS score or guarantee."
)

ACTION_VERBS = {
    "accelerated",
    "achieved",
    "architected",
    "automated",
    "built",
    "consolidated",
    "created",
    "decreased",
    "delivered",
    "designed",
    "developed",
    "deployed",
    "engineered",
    "enhanced",
    "established",
    "expanded",
    "implemented",
    "improved",
    "increased",
    "integrated",
    "launched",
    "led",
    "managed",
    "migrated",
    "modernized",
    "optimized",
    "orchestrated",
    "owned",
    "pioneered",
    "reduced",
    "refactored",
    "scaled",
    "shipped",
    "simplified",
    "spearheaded",
    "streamlined",
    "tested",
}

QUANTIFIED_METRIC_RE = re.compile(
    r"(?:"
    r"\b\d+(?:\.\d+)?%"
    r"|\$\d[\d,]*(?:\.\d+)?[kKmMbB]?"
    r"|\b\d+(?:\.\d+)?[xX]\b"
    r"|\b\d[\d,]*(?:\.\d+)?\+?\s*(?:ms|sec|seconds?|minutes?|hrs?|hours?|days?|users?|customers?|clients?|requests?|req/s|rps|queries|endpoints?|services?|engineers?|team members?|projects?|tickets?|pipelines?|tb|gb|mb|k)\b"
    r")",
    re.IGNORECASE,
)

CLICHE_RE = re.compile(
    r"\b(?:hardworking|synergy|go-getter|team player|self-starter|rockstar|ninja|guru|think outside the box|passionate individual)\b",
    re.IGNORECASE,
)

FIRST_PERSON_RE = re.compile(r"\b(?:I|my|me|mine|myself)\b")
ALL_CAPS_WORD_RE = re.compile(r"\b[A-Z]{5,}\b")


def _clamp(value: int, low: int, high: int) -> int:
    return max(low, min(high, value))


def _contains_token(text: str, term: str) -> bool:
    escaped = re.escape(term.strip())
    if not escaped:
        return False
    return bool(
        re.search(rf"(?<![A-Za-z0-9_+#]){escaped}(?![A-Za-z0-9_+#])", text, re.IGNORECASE)
    )


def _collect_bullets(parsed: ParsedResumeData) -> list[str]:
    bullets: list[str] = []
    for exp in parsed.experience:
        bullets.extend(exp.highlights)
    for proj in parsed.projects:
        if proj.description:
            bullets.append(proj.description)
    return [b.strip() for b in bullets if b and b.strip()]


def _score_structure(
    sections: dict[str, list[str]],
    parsed: ParsedResumeData,
) -> tuple[ScoreBreakdownItem, list[str]]:
    detected_sections = [
        name for name, lines in sections.items() if name != "header" and len(lines) > 0
    ]
    core_hits = sum(
        [
            bool(parsed.summary or "summary" in detected_sections),
            bool(parsed.technical_skills or "skills" in detected_sections),
            bool(parsed.experience or "experience" in detected_sections),
            bool(parsed.projects or "projects" in detected_sections),
            bool(parsed.education or "education" in detected_sections),
        ]
    )

    score = _clamp(core_hits * 3, 0, 15)
    missing: list[str] = []
    if len(detected_sections) < 3:
        score = min(score, 9)
        missing.append("Use explicit section headings (Summary, Skills, Experience, Education).")

    rationale = (
        f"Detected {len(detected_sections)} labeled section(s) and {core_hits}/5 core profile pillars."
    )
    return (
        ScoreBreakdownItem(
            category="structure",
            label="Resume Structure",
            score=score,
            max_score=15,
            rationale=rationale,
        ),
        missing,
    )


def _score_completeness(
    parsed: ParsedResumeData,
) -> tuple[ScoreBreakdownItem, list[str]]:
    points = 0
    missing: list[str] = []

    if parsed.full_name:
        points += 2
    else:
        missing.append("Full name could not be clearly identified in header.")

    if parsed.email:
        points += 3
    else:
        missing.append("Professional email address missing.")

    if parsed.phone:
        points += 2
    else:
        missing.append("Phone number not detected.")

    if parsed.location:
        points += 1
    else:
        missing.append("City/region location not detected.")

    if parsed.linkedin_url:
        points += 1
    if parsed.github_url:
        points += 1
    if not parsed.linkedin_url and not parsed.github_url:
        missing.append("LinkedIn or GitHub profile URL missing.")

    if parsed.summary and len(parsed.summary.split()) >= 8:
        points += 2
    else:
        missing.append("Professional summary is missing or too brief.")

    if parsed.experience or parsed.projects:
        points += 2
    else:
        missing.append("No structured work experience or project entries detected.")

    if parsed.education:
        points += 1
    else:
        missing.append("Education background missing.")

    score = _clamp(points, 0, 15)
    rationale = (
        f"Profile includes contact essentials{' and portfolio links' if (parsed.linkedin_url or parsed.github_url) else ''}"
        f" with {len(missing)} missing element(s)."
    )
    return (
        ScoreBreakdownItem(
            category="completeness",
            label="Section Completeness",
            score=score,
            max_score=15,
            rationale=rationale,
        ),
        missing,
    )


def _score_keywords(
    text: str,
    keywords: list[str],
    parsed: ParsedResumeData,
    target_role: str | None,
) -> ScoreBreakdownItem:
    kw_count = len(keywords)
    if kw_count >= 14:
        base = 11
    elif kw_count >= 9:
        base = 9
    elif kw_count >= 5:
        base = 6
    elif kw_count >= 2:
        base = 3
    else:
        base = 1

    narrative_text = " ".join(
        [parsed.summary or ""]
        + [h for exp in parsed.experience for h in exp.highlights]
        + [p.description for p in parsed.projects]
    )

    backed_skills = sum(
        1 for skill in parsed.technical_skills if _contains_token(narrative_text, skill)
    )
    context_bonus = 2 if backed_skills >= 4 else (1 if backed_skills >= 2 else 0)

    role_bonus = 1 if kw_count >= 5 else 0
    role_note = "Evaluated keyword density and stack contextualization."
    if target_role and target_role.strip():
        role_tokens = [
            tok
            for tok in re.findall(r"[a-z0-9+#.-]{2,}", target_role.lower())
            if tok not in {"and", "the", "for", "with", "senior", "junior"}
        ]
        matched_role_tokens = [tok for tok in role_tokens if _contains_token(text, tok)]
        if role_tokens:
            ratio = len(matched_role_tokens) / len(role_tokens)
            role_bonus = 2 if ratio >= 0.6 else (1 if ratio > 0 else 0)
            role_note = f"Aligned {len(matched_role_tokens)}/{len(role_tokens)} terms with target role '{target_role.strip()}'."

    score = _clamp(base + context_bonus + role_bonus, 0, 15)
    rationale = (
        f"Extracted {kw_count} TF-IDF domain keywords ({backed_skills} technical skills backed in narrative). {role_note}"
    )
    return ScoreBreakdownItem(
        category="keywords",
        label="Keyword Relevance",
        score=score,
        max_score=15,
        rationale=rationale,
    )


def _score_skills(parsed: ParsedResumeData) -> ScoreBreakdownItem:
    tech_count = len(parsed.technical_skills)
    soft_count = len(parsed.soft_skills)

    if tech_count >= 10:
        tech_pts = 12
    elif tech_count >= 6:
        tech_pts = 9
    elif tech_count >= 3:
        tech_pts = 6
    elif tech_count >= 1:
        tech_pts = 3
    else:
        tech_pts = 0

    soft_pts = 3 if soft_count >= 2 else (1 if soft_count == 1 else 0)
    score = _clamp(tech_pts + soft_pts, 0, 15)

    rationale = (
        f"Identified {tech_count} normalized technical skill(s) and {soft_count} soft skill(s)."
    )
    return ScoreBreakdownItem(
        category="skills",
        label="Skills Coverage",
        score=score,
        max_score=15,
        rationale=rationale,
    )


def _score_experience(
    parsed: ParsedResumeData,
    bullets: list[str],
) -> ScoreBreakdownItem:
    exp_count = len(parsed.experience)
    proj_count = len(parsed.projects)

    if exp_count >= 2:
        entry_pts = 6
    elif exp_count == 1:
        entry_pts = 4
    elif proj_count >= 2:
        entry_pts = 3
    elif proj_count == 1:
        entry_pts = 2
    else:
        entry_pts = 0

    dated_entries = sum(
        1 for exp in parsed.experience if exp.start_date or exp.end_date
    )
    date_pts = 2 if dated_entries >= 1 and exp_count >= 1 else (1 if proj_count >= 1 else 0)

    quantified_hits = sum(
        1 for bullet in bullets if QUANTIFIED_METRIC_RE.search(bullet)
    )
    metric_pts = (
        4 if quantified_hits >= 3 else (3 if quantified_hits == 2 else (2 if quantified_hits == 1 else 0))
    )

    action_hits = 0
    for bullet in bullets:
        first_word = bullet.lstrip("-•* ").split(" ", 1)[0].lower().strip(",.;:")
        if first_word in ACTION_VERBS:
            action_hits += 1
    action_pts = 3 if action_hits >= 3 else (2 if action_hits >= 1 else 0)

    score = _clamp(entry_pts + date_pts + metric_pts + action_pts, 0, 15)
    rationale = (
        f"Parsed {exp_count} work role(s) and {proj_count} project(s); "
        f"{quantified_hits} quantified impact metric(s) and {action_hits} action-verb lead(s)."
    )
    return ScoreBreakdownItem(
        category="experience",
        label="Experience Relevance",
        score=score,
        max_score=15,
        rationale=rationale,
    )


def _score_education(parsed: ParsedResumeData, text: str) -> ScoreBreakdownItem:
    if parsed.education:
        top = parsed.education[0]
        points = 4
        if top.degree and top.degree != "Degree":
            points += 2
        if top.institution and top.institution not in {"Institution", "Institution Not Specified"}:
            points += 2
        if top.field_of_study or top.start_date or top.end_date:
            points += 2
        score = _clamp(points, 0, 10)
        rationale = f"Detected {len(parsed.education)} structured education entry/entries ({top.degree})."
    elif re.search(r"\b(b\.?tech|b\.?s\.?|m\.?s\.?|bachelor|master|university|college)\b", text, re.I):
        score = 4
        rationale = "Education keywords present in text, but lacked a cleanly delimited Education section."
    else:
        score = 0
        rationale = "No academic degree or institution metadata detected."

    return ScoreBreakdownItem(
        category="education",
        label="Education Info",
        score=score,
        max_score=10,
        rationale=rationale,
    )


def _score_formatting(
    text: str,
    page_count: int,
    security_warnings: list[str],
) -> ScoreBreakdownItem:
    word_count = len(text.split())
    if 220 <= word_count <= 950 and page_count <= 2:
        length_pts = 4
    elif 120 <= word_count <= 1300 and page_count <= 3:
        length_pts = 3
    elif word_count >= 60:
        length_pts = 1
    else:
        length_pts = 0

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    long_lines = sum(1 for ln in lines if len(ln.split()) > 35)
    all_caps_tokens = len(ALL_CAPS_WORD_RE.findall(text))

    layout_pts = 3
    if len(lines) < 5 or long_lines > max(2, len(lines) // 3):
        layout_pts -= 1
    if all_caps_tokens > 18:
        layout_pts -= 1

    safety_pts = 1 if len(security_warnings) == 0 else 0
    score = _clamp(length_pts + max(0, layout_pts) + safety_pts, 0, 8)
    rationale = (
        f"{word_count} words across {page_count} page(s); {len(lines)} clean line blocks"
        f"{' with security warnings flagged' if security_warnings else ''}."
    )
    return ScoreBreakdownItem(
        category="formatting",
        label="Formatting Quality",
        score=score,
        max_score=8,
        rationale=rationale,
    )


def _score_readability(text: str, bullets: list[str]) -> ScoreBreakdownItem:
    cliche_count = len(CLICHE_RE.findall(text))
    first_person_count = len(FIRST_PERSON_RE.findall(text))

    avg_bullet_words = (
        sum(len(b.split()) for b in bullets) / len(bullets)
        if bullets
        else len(text.split()) / max(1, len(text.splitlines()))
    )

    conciseness_pts = 3 if 7 <= avg_bullet_words <= 26 else (2 if avg_bullet_words <= 34 else 1)
    voice_pts = 4
    if cliche_count > 0:
        voice_pts -= min(2, cliche_count)
    if first_person_count > 2:
        voice_pts -= 2
    elif first_person_count > 0:
        voice_pts -= 1

    score = _clamp(conciseness_pts + max(0, voice_pts), 0, 7)
    rationale = (
        f"Average statement length ~{round(avg_bullet_words)} words; "
        f"{cliche_count} buzzword cliché(s) and {first_person_count} first-person pronoun(s)."
    )
    return ScoreBreakdownItem(
        category="readability",
        label="Readability & Conciseness",
        score=score,
        max_score=7,
        rationale=rationale,
    )


def _build_recommendations(
    parsed: ParsedResumeData,
    bullets: list[str],
    missing_info: list[str],
) -> list[RecommendationItem]:
    recs: list[RecommendationItem] = []

    if not parsed.summary or len(parsed.summary.split()) < 14:
        original_summary = (
            parsed.summary if parsed.summary else "No professional summary section detected."
        )
        role_hint = (
            parsed.experience[0].title
            if parsed.experience
            else "Software & Technology Candidate"
        )
        skills_preview = ", ".join(parsed.technical_skills[:4]) or "[Core Tools & Stack]"
        recs.append(
            RecommendationItem(
                section="Summary",
                priority="high",
                original=original_summary,
                improved=(
                    f"{role_hint} skilled in {skills_preview}, experienced in delivering "
                    "reliable systems and [quantified outcome or key project result]."
                ),
                reason="A concise 2-3 sentence summary anchors core skills and target role keywords near the top of the resume.",
            )
        )

    weak_bullet = next(
        (b for b in bullets if not QUANTIFIED_METRIC_RE.search(b) and len(b.split()) >= 4),
        None,
    )
    if weak_bullet:
        trimmed = weak_bullet.lstrip("-•* ").strip()
        recs.append(
            RecommendationItem(
                section="Achievement Statements",
                priority="high",
                original=trimmed,
                improved=(
                    f"{trimmed.rstrip('.')} — achieving [measurable metric, e.g. % faster latency / N users served]."
                ),
                reason="Replacing general duty descriptions with verified numeric outcomes strengthens ATS and recruiter impact without fabricating figures.",
            )
        )

    if len(parsed.technical_skills) < 6:
        recs.append(
            RecommendationItem(
                section="Technical Skills",
                priority="medium",
                original=(
                    ", ".join(parsed.technical_skills)
                    if parsed.technical_skills
                    else "Limited or ungrouped skills list."
                ),
                improved="Languages: [list verified languages] | Frameworks: [list verified frameworks] | Databases & DevOps: [list verified tools]",
                reason="Grouping verified technical skills under clear category labels improves keyword parsing accuracy.",
            )
        )

    if any("LinkedIn or GitHub" in msg or "Phone" in msg for msg in missing_info):
        recs.append(
            RecommendationItem(
                section="Grammar & Clarity",
                priority="low",
                original="Header contact metadata is incomplete.",
                improved="Full Name | City, Region | email@domain.com | +XX-XXXXXXXXXX | linkedin.com/in/username | github.com/username",
                reason="Complete, single-line contact headers ensure automated parsers capture reachable profile details cleanly.",
            )
        )

    return recs[:5]


def calculate_ats_score(
    *,
    extracted_text: str,
    parsed_data: ParsedResumeData | None = None,
    keywords: list[str] | None = None,
    page_count: int = 1,
    target_role: str | None = None,
    security_warnings: list[str] | None = None,
) -> AtsAnalyzeResponse:
    """Compute a transparent, heuristic 0-100 ATS compatibility score from resume text."""
    resolved_parsed = parsed_data if parsed_data is not None else parse_resume_nlp(extracted_text)
    resolved_keywords = (
        keywords if keywords is not None else extract_keywords(extracted_text, top_k=20)
    )
    resolved_warnings = security_warnings or []

    sections = segment_resume_sections(extracted_text)
    bullets = _collect_bullets(resolved_parsed)

    structure_item, structure_missing = _score_structure(sections, resolved_parsed)
    completeness_item, completeness_missing = _score_completeness(resolved_parsed)
    keywords_item = _score_keywords(
        extracted_text, resolved_keywords, resolved_parsed, target_role
    )
    skills_item = _score_skills(resolved_parsed)
    experience_item = _score_experience(resolved_parsed, bullets)
    education_item = _score_education(resolved_parsed, extracted_text)
    formatting_item = _score_formatting(extracted_text, page_count, resolved_warnings)
    readability_item = _score_readability(extracted_text, bullets)

    breakdown = [
        structure_item,
        completeness_item,
        keywords_item,
        skills_item,
        experience_item,
        education_item,
        formatting_item,
        readability_item,
    ]
    overall_score = _clamp(sum(item.score for item in breakdown), 0, 100)

    missing_info = [*structure_missing, *completeness_missing]
    strengths = [
        f"{item.label}: {item.score}/{item.max_score} — {item.rationale}"
        for item in breakdown
        if (item.score / item.max_score) >= 0.75
    ][:4]
    if not strengths:
        strengths.append("Document parsed cleanly into selectable UTF-8 text for downstream checks.")

    weaknesses = [
        f"{item.label} scored {item.score}/{item.max_score}: {item.rationale}"
        for item in breakdown
        if (item.score / item.max_score) < 0.6
    ][:4]

    recommendations = _build_recommendations(resolved_parsed, bullets, missing_info)

    return AtsAnalyzeResponse(
        overall_score=overall_score,
        disclaimer=ATS_HEURISTIC_DISCLAIMER,
        score_breakdown=breakdown,
        parsed_data=resolved_parsed,
        matched_skills=resolved_parsed.technical_skills,
        extracted_keywords=resolved_keywords,
        strengths=strengths,
        weaknesses=weaknesses,
        missing_information=missing_info,
        security_warnings=resolved_warnings,
        recommendations=recommendations,
    )
