"""Tests for TF-IDF + cosine similarity job matching and POST /match-job."""

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app
from app.services.job_matcher import match_resume_to_job

FULLSTACK_RESUME = """
Aarav Sharma
Bengaluru, India | aarav.sharma@example.com
https://linkedin.com/in/aarav-sharma

Professional Summary
Full-Stack Software Engineer building Next.js, TypeScript, React, Python, and FastAPI web applications backed by MongoDB and Docker.

Technical Skills
TypeScript, React, Next.js, Python, FastAPI, MongoDB, Docker, Git, REST APIs

Work Experience
Software Engineer | CloudScale Labs (Jul 2024 - Present)
- Built Next.js TypeScript analytics portal serving 18,000+ monthly users.
- Engineered FastAPI Python microservice with Docker deployment.

Education
National Institute of Technology
B.Tech in Computer Science (2020 - 2024)
""".strip()

MATCHING_JD = """
Seeking a Full-Stack Engineer to build TypeScript, Next.js, and React user interfaces paired with Python FastAPI backend services, MongoDB data pipelines, PostgreSQL reporting, and Redis caching in Docker. 1+ years of software engineering experience preferred.
""".strip()

UNRELATED_JD = """
Executive Pastry Chef needed for artisan sourdough bakery and French patisserie kitchen. Manage morning croissant lamination, chocolate tempering, seasonal dessert menus, food safety inspections, and inventory procurement with 5+ years of culinary experience.
""".strip()


def test_job_matcher_scores_realistically_with_cosine_similarity_and_gaps() -> None:
    good_match = match_resume_to_job(
        resume_text=FULLSTACK_RESUME,
        job_title="Full-Stack Engineer",
        company_name="Northstar Cloud",
        job_description=MATCHING_JD,
        required_skills=["ReactJS", "Next.js", "Python", "FastAPI", "Redis"],
        preferred_skills=["PostgreSQL", "Kubernetes"],
    )
    bad_match = match_resume_to_job(
        resume_text=FULLSTACK_RESUME,
        job_title="Executive Pastry Chef",
        company_name="Artisan Bakery",
        job_description=UNRELATED_JD,
        required_skills=["Pastry", "Chocolate Tempering", "Food Safety"],
        preferred_skills=["Sourdough"],
    )

    assert sum(item.max_score for item in good_match.score_breakdown) == 100
    assert sum(item.score for item in good_match.score_breakdown) == good_match.overall_score
    assert sum(item.score for item in bad_match.score_breakdown) == bad_match.overall_score

    # Canonical alias "ReactJS" matches "React"
    assert "React" in good_match.matched_skills
    assert "FastAPI" in good_match.matched_skills
    # MongoDB gives transferable context toward Redis/PostgreSQL
    assert "PostgreSQL" in good_match.partially_matched_skills or "PostgreSQL" in good_match.matched_skills
    # Realistic differentiation without inflation
    assert good_match.cosine_similarity > bad_match.cosine_similarity
    assert good_match.overall_score >= 65
    assert bad_match.overall_score <= 35
    assert len(bad_match.skill_gaps) >= 3


def test_match_job_endpoint_auth_and_response(monkeypatch) -> None:
    monkeypatch.setenv("AI_SERVICE_API_KEY", "job-secret-key")
    get_settings.cache_clear()
    client = TestClient(create_app())

    unauth = client.post(
        "/match-job",
        json={
            "extracted_text": FULLSTACK_RESUME,
            "job_title": "Full-Stack Engineer",
            "company_name": "Northstar Cloud",
            "job_description": MATCHING_JD,
        },
    )
    assert unauth.status_code == 401

    ok_resp = client.post(
        "/match-job",
        headers={"X-API-Key": "job-secret-key"},
        json={
            "extracted_text": FULLSTACK_RESUME,
            "job_title": "Full-Stack Engineer",
            "company_name": "Northstar Cloud",
            "job_description": MATCHING_JD,
            "required_skills": ["TypeScript", "Python", "Redis"],
            "preferred_skills": ["Kubernetes", "AWS"],
        },
    )
    assert ok_resp.status_code == 200
    data = ok_resp.json()
    assert data["overall_score"] >= 60
    assert data["cosine_similarity"] > 0.05
    assert "TypeScript" in data["matched_skills"]
    assert "Redis" in data["partially_matched_skills"] or "Redis" in data["missing_skills"]
    assert "Kubernetes" in data["partially_matched_skills"]
    assert "AWS" in data["missing_skills"]
    assert len(data["score_breakdown"]) == 8
