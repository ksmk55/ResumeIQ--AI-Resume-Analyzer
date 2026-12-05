"""Tests for NLP skill extraction, TF-IDF keywords, and structured resume parsing."""

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app
from app.services.keyword_extractor import extract_keywords
from app.services.resume_parser_nlp import parse_resume_nlp
from app.services.skill_extractor import extract_skills

SAMPLE_RESUME_TEXT = """
Aarav Sharma
Bengaluru, India | aarav.sharma@example.com | +1 415 555 0199
https://linkedin.com/in/aarav-sharma | https://github.com/aarav-sharma

Professional Summary
Full-stack software engineer building TypeScript, Next.js, and Python FastAPI services with strong communication and agile delivery.

Technical Skills
TypeScript, React.js, NextJS, Python, FastAPI, MongoDB, PostgreSQL, Docker, Scikit-learn, spaCy, Pytest

Work Experience
Software Engineer | CloudScale Labs (Jul 2024 - Present)
- Built Next.js App Router dashboard serving 18,000 monthly active users.
- Engineered FastAPI NLP document parsing pipeline using Docker and MongoDB.

Backend Engineering Intern | FinPulse (Jan 2024 - Jun 2024)
- Wrote automated integration tests with Pytest and REST APIs.

Projects
DocuSort Classifier: Built a Scikit-learn and spaCy NLP classifier in Python.

Education
National Institute of Technology
B.Tech in Computer Science (2020 - 2024)

Certifications
- AWS Certified Cloud Practitioner
- MongoDB Associate Developer
""".strip()


def test_skill_extractor_normalizes_aliases_and_avoids_false_positives() -> None:
    technical, soft = extract_skills(
        "Built ReactJS and NextJS apps with Mongo and Scikit Learn, plus strong teamwork. Google search was used to learn."
    )

    assert "React" in technical
    assert "Next.js" in technical
    assert "MongoDB" in technical
    assert "Scikit-learn" in technical
    # "Google" must NOT match the "Go" programming language
    assert "Go" not in technical
    assert "Collaboration" in soft


def test_keyword_extractor_returns_ranked_domain_terms() -> None:
    keywords = extract_keywords(SAMPLE_RESUME_TEXT, top_k=15)
    lowered = [kw.lower() for kw in keywords]

    assert len(keywords) >= 5
    assert any("fastapi" in kw or "typescript" in kw or "python" in kw for kw in lowered)


def test_parse_resume_nlp_extracts_all_profile_sections() -> None:
    parsed = parse_resume_nlp(SAMPLE_RESUME_TEXT)

    assert parsed.full_name == "Aarav Sharma"
    assert parsed.email == "aarav.sharma@example.com"
    assert parsed.location is not None and "Bengaluru" in parsed.location
    assert parsed.linkedin_url == "https://linkedin.com/in/aarav-sharma"
    assert parsed.github_url == "https://github.com/aarav-sharma"
    assert parsed.summary is not None and "Full-stack software engineer" in parsed.summary
    assert "TypeScript" in parsed.technical_skills
    assert "Next.js" in parsed.technical_skills
    assert "FastAPI" in parsed.technical_skills
    assert "Communication" in parsed.soft_skills
    assert len(parsed.education) >= 1
    assert parsed.education[0].degree.lower().startswith("b.tech")
    assert len(parsed.experience) == 2
    assert parsed.experience[0].company == "CloudScale Labs"
    assert len(parsed.projects) >= 1
    assert "Python" in parsed.projects[0].technologies
    assert len(parsed.certifications) == 2


def test_extract_skills_and_parse_resume_text_endpoints(monkeypatch) -> None:
    monkeypatch.setenv("AI_SERVICE_API_KEY", "nlp-key")
    get_settings.cache_clear()
    client = TestClient(create_app())

    skills_resp = client.post(
        "/extract-skills",
        headers={"X-API-Key": "nlp-key"},
        json={"text": SAMPLE_RESUME_TEXT, "top_k": 10},
    )
    assert skills_resp.status_code == 200
    skills_data = skills_resp.json()
    assert "FastAPI" in skills_data["technical_skills"]
    assert len(skills_data["keywords"]) <= 10

    parse_resp = client.post(
        "/parse-resume-text",
        headers={"X-API-Key": "nlp-key"},
        json={"text": SAMPLE_RESUME_TEXT},
    )
    assert parse_resp.status_code == 200
    parse_data = parse_resp.json()
    assert parse_data["parsed_data"]["email"] == "aarav.sharma@example.com"
    assert len(parse_data["parsed_data"]["experience"]) == 2
    get_settings.cache_clear()
