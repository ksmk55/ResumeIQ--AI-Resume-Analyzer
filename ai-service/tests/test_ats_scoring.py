"""Tests for the heuristic ATS compatibility scoring engine and POST /analyze-ats."""

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app
from app.services.ats_scorer import ATS_HEURISTIC_DISCLAIMER, calculate_ats_score

STRONG_RESUME_TEXT = """
Aarav Sharma
Bengaluru, India | aarav.sharma@example.com | +1 415 555 0199
https://linkedin.com/in/aarav-sharma | https://github.com/aarav-sharma

Professional Summary
Full-Stack Software Engineer with 2+ years of experience building TypeScript, Next.js, and Python FastAPI systems with strong communication and agile delivery.

Technical Skills
TypeScript, React.js, Next.js, Node.js, Python, FastAPI, MongoDB, PostgreSQL, Docker, Scikit-learn, spaCy, Pytest, Git, Teamwork, Communication

Work Experience
Software Engineer | CloudScale Labs (Jul 2024 - Present)
- Built Next.js App Router analytics portal serving 18,000+ monthly active users.
- Reduced MongoDB query latency by 42% using compound indexes and lean projections.
- Designed Python FastAPI ingestion microservice deployed with Docker containers.

Backend Engineering Intern | FinPulse (Jan 2024 - Jun 2024)
- Automated 25+ integration tests with Pytest and CI pipelines in GitHub Actions.

Projects
DocuSort NLP Classifier: Engineered a Scikit-learn and spaCy ticket classifier in Python achieving 91% F1 across 4,000 tickets.
QueryLens Explorer: Built a PostgreSQL latency profiler in TypeScript and Docker.

Education
National Institute of Technology
B.Tech in Computer Science (2020 - 2024)

Certifications
- AWS Certified Cloud Practitioner
- MongoDB Associate Developer
""".strip()

WEAK_RESUME_TEXT = """
I am a hardworking rockstar looking for a software job.
I worked on some web apps and helped my team.
I learned basic coding in python and HTML.
""".strip()


def test_ats_scorer_weights_sum_to_100_and_avoids_inflation() -> None:
    strong = calculate_ats_score(
        extracted_text=STRONG_RESUME_TEXT,
        page_count=1,
        target_role="Full Stack Python Engineer",
    )
    weak = calculate_ats_score(
        extracted_text=WEAK_RESUME_TEXT,
        page_count=1,
    )

    assert len(strong.score_breakdown) == 8
    assert sum(item.max_score for item in strong.score_breakdown) == 100
    assert sum(item.score for item in strong.score_breakdown) == strong.overall_score
    assert sum(item.score for item in weak.score_breakdown) == weak.overall_score

    for item in strong.score_breakdown + weak.score_breakdown:
        assert 0 <= item.score <= item.max_score
        assert item.rationale

    # Strong resume should score much higher, while weak resume stays low (no inflation)
    assert strong.overall_score >= 78
    assert weak.overall_score <= 40
    assert "not a certified" in strong.disclaimer.lower()
    assert strong.disclaimer == ATS_HEURISTIC_DISCLAIMER
    assert len(weak.missing_information) >= 3
    assert len(weak.recommendations) >= 2


def test_analyze_ats_endpoint_enforces_api_key_and_validates_payload(monkeypatch) -> None:
    monkeypatch.setenv("AI_SERVICE_API_KEY", "ats-secret-key")
    get_settings.cache_clear()
    client = TestClient(create_app())

    unauth = client.post("/analyze-ats", json={"extracted_text": STRONG_RESUME_TEXT})
    assert unauth.status_code == 401

    short_payload = client.post(
        "/analyze-ats",
        headers={"X-API-Key": "ats-secret-key"},
        json={"extracted_text": "Too short"},
    )
    assert short_payload.status_code == 422

    ok_resp = client.post(
        "/analyze-ats",
        headers={"X-API-Key": "ats-secret-key"},
        json={
            "extracted_text": STRONG_RESUME_TEXT,
            "page_count": 1,
            "file_type": "pdf",
            "target_role": "Full-Stack Engineer",
        },
    )
    assert ok_resp.status_code == 200
    data = ok_resp.json()
    assert data["overall_score"] >= 78
    assert "not a certified" in data["disclaimer"].lower()
    assert "FastAPI" in data["matched_skills"]
    assert len(data["score_breakdown"]) == 8
