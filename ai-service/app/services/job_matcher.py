"""Job description matching engine using Scikit-learn TF-IDF, cosine similarity, and NLP."""

import math
import re

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.models.schemas import (
    AlignmentItem,
    JobMatchResponse,
    ParsedResumeData,
    RecommendationItem,
    ScoreBreakdownItem,
    SkillGapItem,
)
from app.services.ats_scorer import (
    _collect_bullets,
    _score_completeness,
    _score_formatting,
    _score_readability,
    _score_structure,
)
from app.services.keyword_extractor import (
    RESUME_STOP_WORDS,
    TECH_TOKEN_PATTERN,
    extract_keywords,
    get_nlp_pipeline,
)
from app.services.resume_parser_nlp import parse_resume_nlp, segment_resume_sections
from app.services.skill_extractor import (
    extract_skills,
    get_related_skills,
    normalize_skill_name,
)
from app.utils.text_cleaner import detect_prompt_injection_patterns

JOB_MATCH_DISCLAIMER = (
    "Application-specific job compatibility estimate combining TF-IDF cosine similarity, "
    "keyword/skill coverage, and heuristic profile alignment — not a certified ATS guarantee."
)

YEARS_REQUIRED_RE = re.compile(
    r"\b(\d{1,2})\s*\+?\s*(?:to\s*\d{1,2}\s*)?years?(?:\s+of)?\s+(?:software|industry|relevant|professional|engineering|development|hands-on)?\s*experience\b",
    re.IGNORECASE,
)

EDUCATION_REQ_RE = re.compile(
    r"\b(b\.?s\.?|m\.?s\.?|b\.?tech|m\.?tech|ph\.?d|doctorate|bachelor(?:'s)?|master(?:'s)?|computer science|software engineering|information technology)\b",
    re.IGNORECASE,
)


def _clamp(value: int, low: int, high: int) -> int:
    return max(low, min(high, value))


def _contains_token(text: str, term: str) -> bool:
    escaped = re.escape(term.strip())
    if not escaped:
        return False
    return bool(
        re.search(rf"(?<![A-Za-z0-9_+#]){escaped}(?![A-Za-z0-9_+#])", text, re.IGNORECASE)
    )


def _dedupe_normalized_skills(skills: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for raw in skills:
        normalized = normalize_skill_name(raw)
        if not normalized:
            continue
        key = normalized.lower()
        if key not in seen:
            seen.add(key)
            result.append(normalized)
    return result


def compute_tfidf_cosine_similarity(resume_text: str, job_text: str) -> float:
    """Compute Scikit-learn TF-IDF cosine similarity between resume and job description."""
    if not resume_text.strip() or not job_text.strip():
        return 0.0

    try:
        vectorizer = TfidfVectorizer(
            ngram_range=(1, 2),
            stop_words=list(RESUME_STOP_WORDS),
            token_pattern=TECH_TOKEN_PATTERN,
            sublinear_tf=True,
        )
        matrix = vectorizer.fit_transform([resume_text, job_text])
        score = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
        if not math.isfinite(score):
            return 0.0
        return max(0.0, min(1.0, score))
    except ValueError:
        return 0.0


def _compute_lemma_jaccard(resume_doc, job_doc, has_model: bool) -> float:
    """Compute lemmatized content-word similarity via spaCy tokenizer/lemmatizer."""

    def content_tokens(doc) -> set[str]:
        tokens: set[str] = set()
        for tok in doc:
            val = (tok.lemma_ if has_model and tok.lemma_ else tok.text).lower().strip()
            if (
                len(val) >= 3
                and val not in RESUME_STOP_WORDS
                and not tok.is_punct
                and not tok.is_space
            ):
                tokens.add(val)
        return tokens

    r_tokens = content_tokens(resume_doc)
    j_tokens = content_tokens(job_doc)
    if not r_tokens or not j_tokens:
        return 0.0
    return len(r_tokens & j_tokens) / len(j_tokens)


def _match_skills(
    resume_text: str,
    parsed: ParsedResumeData,
    required_skills: list[str],
    preferred_skills: list[str],
    jd_text: str,
) -> tuple[list[str], list[str], list[str], dict[str, str], dict[str, str]]:
    """Classify target JD skills into matched, partial, and missing lists."""
    jd_detected_tech, _ = extract_skills(jd_text)

    normalized_required = _dedupe_normalized_skills(required_skills)
    req_keys = {s.lower() for s in normalized_required}

    normalized_preferred = [
        s
        for s in _dedupe_normalized_skills([*preferred_skills, *jd_detected_tech])
        if s.lower() not in req_keys
    ]

    priority_by_skill: dict[str, str] = {
        s.lower(): "required" for s in normalized_required
    }
    for s in normalized_preferred:
        priority_by_skill[s.lower()] = "preferred"

    target_skills = [*normalized_required, *normalized_preferred]
    if not target_skills:
        target_skills = _dedupe_normalized_skills(jd_detected_tech)
        for s in target_skills:
            priority_by_skill[s.lower()] = "required"

    resume_skill_set = {
        normalize_skill_name(s).lower()
        for s in [*parsed.technical_skills, *parsed.soft_skills]
    }
    narrative_text = " ".join(
        [
            parsed.summary or "",
            *[h for exp in parsed.experience for h in exp.highlights],
            *[f"{p.name} {p.description} {' '.join(p.technologies)}" for p in parsed.projects],
        ]
    )

    matched: list[str] = []
    partial: list[str] = []
    missing: list[str] = []
    transferable_map: dict[str, str] = {}

    for skill in target_skills:
        key = skill.lower()
        if key in resume_skill_set or _contains_token(resume_text, skill):
            matched.append(skill)
            continue

        related_hit = next(
            (rel for rel in get_related_skills(skill) if rel.lower() in resume_skill_set),
            None,
        )
        if related_hit or _contains_token(narrative_text, skill):
            partial.append(skill)
            if related_hit:
                transferable_map[key] = related_hit
        else:
            missing.append(skill)

    return matched, partial, missing, priority_by_skill, transferable_map


def _evaluate_experience_alignment(
    parsed: ParsedResumeData,
    job_title: str,
    job_description: str,
) -> AlignmentItem:
    exp_count = len(parsed.experience)
    proj_count = len(parsed.projects)

    req_years_match = YEARS_REQUIRED_RE.search(job_description)
    required_years = int(req_years_match.group(1)) if req_years_match else None

    role_tokens = [
        tok
        for tok in re.findall(r"[a-z0-9+#.-]{2,}", job_title.lower())
        if tok not in {"and", "the", "for", "with", "senior", "junior", "engineer", "developer"}
    ]
    resume_role_text = " ".join(
        [exp.title.lower() for exp in parsed.experience]
        + [parsed.summary.lower() if parsed.summary else ""]
    )
    role_overlap = (
        sum(1 for tok in role_tokens if _contains_token(resume_role_text, tok)) / len(role_tokens)
        if role_tokens
        else 0.5
    )

    if exp_count >= 2:
        score = 62 + round(role_overlap * 28)
    elif exp_count == 1:
        score = 46 + round(role_overlap * 24)
    elif proj_count >= 2:
        score = 32 + round(role_overlap * 18)
    else:
        score = 15

    if required_years and required_years >= 4 and exp_count < 2:
        score = min(score, 48)
    elif required_years and required_years >= 2 and exp_count == 0:
        score = min(score, 32)

    score = _clamp(score, 0, 100)
    years_note = (
        f" Posting requests ~{required_years}+ years of experience."
        if required_years
        else ""
    )
    summary = (
        f"Detected {exp_count} work experience role(s) and {proj_count} project(s) "
        f"against '{job_title}'.{years_note}"
    )
    return AlignmentItem(score=score, summary=summary)


def _evaluate_education_alignment(
    parsed: ParsedResumeData,
    job_description: str,
) -> AlignmentItem:
    jd_degrees = [m.lower() for m in EDUCATION_REQ_RE.findall(job_description)]
    has_edu = len(parsed.education) > 0

    if not has_edu:
        score = 35 if not jd_degrees else 20
        return AlignmentItem(
            score=score,
            summary="No formal education entry parsed from resume to verify academic requirements.",
        )

    top = parsed.education[0]
    edu_text = f"{top.degree} {top.field_of_study or ''} {top.institution}".lower()
    is_tech_degree = any(
        k in edu_text
        for k in ("computer", "software", "engineering", "b.tech", "b.s", "m.s", "m.tech", "b.e", "ph.d", "phd")
    )
    requires_phd = any(k in jd_degrees for k in ("ph.d", "phd", "doctorate"))
    requires_masters = any("master" in k or k in ("m.s", "m.s.", "m.tech") for k in jd_degrees)
    has_phd = "ph.d" in edu_text or "phd" in edu_text or "doctorate" in edu_text
    has_masters = has_phd or "master" in edu_text or "m.s" in edu_text or "m.tech" in edu_text

    if requires_phd and not has_phd:
        score = 55 if is_tech_degree else 40
    elif requires_masters and not has_masters:
        score = 74 if is_tech_degree else 58
    elif is_tech_degree:
        score = 92
    else:
        score = 76 if not jd_degrees else 64

    return AlignmentItem(
        score=score,
        summary=f"Parsed {top.degree}"
        f"{f' in {top.field_of_study}' if top.field_of_study else ''}"
        f" from {top.institution}.",
    )


def match_resume_to_job(
    *,
    resume_text: str,
    job_title: str,
    company_name: str,
    job_description: str,
    required_skills: list[str] | None = None,
    preferred_skills: list[str] | None = None,
    parsed_data: ParsedResumeData | None = None,
) -> JobMatchResponse:
    """Compare resume against job posting with TF-IDF cosine similarity and skill taxonomy."""
    resolved_parsed = parsed_data if parsed_data is not None else parse_resume_nlp(resume_text)
    req_list = required_skills or []
    pref_list = preferred_skills or []

    matched_skills, partial_skills, missing_skills, priority_by_skill, transferable_map = (
        _match_skills(resume_text, resolved_parsed, req_list, pref_list, job_description)
    )

    nlp, has_model = get_nlp_pipeline()
    resume_doc = nlp(resume_text[:40_000])
    job_doc = nlp(job_description[:40_000])

    cosine_score = compute_tfidf_cosine_similarity(resume_text, job_description)
    lemma_jaccard = _compute_lemma_jaccard(resume_doc, job_doc, has_model)
    jd_keywords = extract_keywords(job_description, top_k=20, doc=job_doc)

    resume_skill_keys = {s.lower() for s in resolved_parsed.technical_skills}
    matched_keywords: list[str] = []
    missing_keywords: list[str] = []
    for kw in jd_keywords:
        normalized_kw = normalize_skill_name(kw).lower()
        if _contains_token(resume_text, kw) or normalized_kw in resume_skill_keys:
            matched_keywords.append(kw)
        else:
            missing_keywords.append(kw)

    total_weight = 0.0
    earned_weight = 0.0
    for skill in [*matched_skills, *partial_skills, *missing_skills]:
        weight = 2.0 if priority_by_skill.get(skill.lower()) == "required" else 1.0
        total_weight += weight
        if skill in matched_skills:
            earned_weight += weight
        elif skill in partial_skills:
            earned_weight += weight * 0.5

    skills_ratio = earned_weight / total_weight if total_weight > 0 else 0.0
    skills_points = _clamp(round(skills_ratio * 25), 0, 25)

    kw_ratio = len(matched_keywords) / len(jd_keywords) if jd_keywords else 0.0
    combined_keyword_signal = min(
        1.0, cosine_score * 0.50 + kw_ratio * 0.35 + lemma_jaccard * 0.15
    )
    keywords_points = _clamp(round(combined_keyword_signal * 25), 0, 25)

    exp_alignment = _evaluate_experience_alignment(resolved_parsed, job_title, job_description)
    edu_alignment = _evaluate_education_alignment(resolved_parsed, job_description)

    experience_points = _clamp(round((exp_alignment.score / 100) * 20), 0, 20)
    education_points = _clamp(round((edu_alignment.score / 100) * 10), 0, 10)

    sections = segment_resume_sections(resume_text)
    bullets = _collect_bullets(resolved_parsed)
    security_warnings = detect_prompt_injection_patterns(f"{resume_text}\n{job_description}")

    struct_raw, struct_missing = _score_structure(sections, resolved_parsed)
    comp_raw, comp_missing = _score_completeness(resolved_parsed)
    fmt_raw = _score_formatting(resume_text, 1, security_warnings)
    read_raw = _score_readability(resume_text, bullets)

    structure_item = ScoreBreakdownItem(
        category="structure",
        label="Resume Structure",
        score=_clamp(round((struct_raw.score / struct_raw.max_score) * 8), 0, 8),
        max_score=8,
        rationale=struct_raw.rationale,
    )
    completeness_item = ScoreBreakdownItem(
        category="completeness",
        label="Section Completeness",
        score=_clamp(round((comp_raw.score / comp_raw.max_score) * 5), 0, 5),
        max_score=5,
        rationale=comp_raw.rationale,
    )
    formatting_item = ScoreBreakdownItem(
        category="formatting",
        label="Formatting Quality",
        score=_clamp(round((fmt_raw.score / fmt_raw.max_score) * 4), 0, 4),
        max_score=4,
        rationale=fmt_raw.rationale,
    )
    readability_item = ScoreBreakdownItem(
        category="readability",
        label="Readability & Conciseness",
        score=_clamp(round((read_raw.score / read_raw.max_score) * 3), 0, 3),
        max_score=3,
        rationale=read_raw.rationale,
    )

    breakdown = [
        ScoreBreakdownItem(
            category="skills",
            label="Skills Coverage",
            score=skills_points,
            max_score=25,
            rationale=(
                f"Matched {len(matched_skills)} skill(s) cleanly and {len(partial_skills)} partially "
                f"out of {len(matched_skills) + len(partial_skills) + len(missing_skills)} target skills."
            ),
        ),
        ScoreBreakdownItem(
            category="keywords",
            label="Keyword & TF-IDF Relevance",
            score=keywords_points,
            max_score=25,
            rationale=(
                f"TF-IDF cosine similarity {cosine_score:.2f}; matched {len(matched_keywords)}/{len(jd_keywords)} JD keywords."
            ),
        ),
        ScoreBreakdownItem(
            category="experience",
            label="Experience Alignment",
            score=experience_points,
            max_score=20,
            rationale=exp_alignment.summary,
        ),
        ScoreBreakdownItem(
            category="education",
            label="Education Info",
            score=education_points,
            max_score=10,
            rationale=edu_alignment.summary,
        ),
        structure_item,
        completeness_item,
        formatting_item,
        readability_item,
    ]

    overall_score = _clamp(sum(item.score for item in breakdown), 0, 100)

    ordered_missing = sorted(
        missing_skills,
        key=lambda s: 0 if priority_by_skill.get(s.lower()) == "required" else 1,
    )
    required_partial = [
        s for s in partial_skills if priority_by_skill.get(s.lower()) == "required"
    ]
    gap_candidates: list[str] = []
    seen_gaps: set[str] = set()
    for skill in [*ordered_missing, *required_partial]:
        if skill.lower() not in seen_gaps:
            seen_gaps.add(skill.lower())
            gap_candidates.append(skill)

    skill_gaps: list[SkillGapItem] = []
    for skill in gap_candidates[:6]:
        prio = "required" if priority_by_skill.get(skill.lower()) == "required" else "preferred"
        transferable = transferable_map.get(skill.lower()) or next(
            (rel for rel in get_related_skills(skill) if rel in resolved_parsed.technical_skills),
            None,
        )
        skill_gaps.append(
            SkillGapItem(
                skill=skill,
                priority=prio,  # type: ignore[arg-type]
                transferable_from=transferable,
                learning_topics=[
                    f"Core concepts, API design, and configuration patterns for {skill}",
                    f"Testing, debugging, and production workflows using {skill}",
                ],
                practical_project=(
                    f"Build a small end-to-end sample module integrating {skill} alongside "
                    f"{transferable or 'your existing stack'} with documented README benchmarks."
                ),
            )
        )

    recommendations: list[RecommendationItem] = []
    if missing_skills:
        recommendations.append(
            RecommendationItem(
                section="Technical Skills",
                priority="high",
                original=", ".join(resolved_parsed.technical_skills[:6]) or "No target stack listed.",
                improved=(
                    f"Keep verified skills ({', '.join(matched_skills[:5]) or '[Core Stack]'}) prominent; "
                    f"only add missing tools ({', '.join(ordered_missing[:4])}) once backed by real projects."
                ),
                reason=f"Role '{job_title}' explicitly emphasizes these missing competencies.",
            )
        )

    if missing_keywords:
        recommendations.append(
            RecommendationItem(
                section="Keywords",
                priority="high",
                original=resolved_parsed.summary or "Professional summary does not mirror role terminology.",
                improved=(
                    f"Tailor summary and bullets to reflect verified work in {', '.join(missing_keywords[:5])} "
                    f"where directly supported by your background at {company_name}."
                ),
                reason="Aligning authentic terminology with JD keywords raises TF-IDF lexical relevance.",
            )
        )

    if resolved_parsed.experience:
        first_bullet = (
            resolved_parsed.experience[0].highlights[0]
            if resolved_parsed.experience[0].highlights
            else f"{resolved_parsed.experience[0].title} at {resolved_parsed.experience[0].company}"
        )
        recommendations.append(
            RecommendationItem(
                section="Work Experience",
                priority="medium",
                original=first_bullet,
                improved=(
                    f"{first_bullet.rstrip('.')} — directly highlighting impact relevant to {job_title} "
                    "([quantified metric or scale])."
                ),
                reason="Tailoring lead achievements to the target role clarifies transferability.",
            )
        )

    strengths = [
        f"Matched {len(matched_skills)} target skill(s): {', '.join(matched_skills[:6])}."
        if matched_skills
        else "Resume parsed cleanly for automated keyword evaluation.",
        f"TF-IDF cosine similarity: {round(cosine_score * 100)}% lexical overlap with {company_name} posting.",
    ]
    if exp_alignment.score >= 70:
        strengths.append(exp_alignment.summary)

    weaknesses: list[str] = []
    if missing_skills:
        weaknesses.append(
            f"Missing {len(missing_skills)} target skill(s): {', '.join(ordered_missing[:5])}."
        )
    if missing_keywords:
        weaknesses.append(
            f"Missing key JD terms: {', '.join(missing_keywords[:5])}."
        )
    if exp_alignment.score < 60:
        weaknesses.append(exp_alignment.summary)

    missing_info = [*struct_missing, *comp_missing]
    if missing_skills:
        missing_info.append(
            f"Target competencies absent from resume: {', '.join(ordered_missing[:4])}"
        )

    return JobMatchResponse(
        overall_score=overall_score,
        cosine_similarity=round(cosine_score, 4),
        disclaimer=JOB_MATCH_DISCLAIMER,
        score_breakdown=breakdown,
        parsed_data=resolved_parsed,
        matched_skills=matched_skills,
        partially_matched_skills=partial_skills,
        missing_skills=missing_skills,
        extracted_keywords=matched_keywords[:16],
        missing_keywords=missing_keywords[:12],
        experience_alignment=exp_alignment,
        education_alignment=edu_alignment,
        strengths=strengths,
        weaknesses=weaknesses,
        missing_information=missing_info,
        security_warnings=security_warnings,
        skill_gaps=skill_gaps,
        recommendations=recommendations,
    )
