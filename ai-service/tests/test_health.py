"""Tests for the FastAPI root and health endpoints."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_health_endpoint_returns_ok() -> None:
    app = create_app()
    client = TestClient(app)

    response = client.get("/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "ResumeIQ AI Service"
    assert payload["version"] == "0.1.0"
    assert payload["capabilities"]["fastapi"] is True
    assert "timestamp" in payload


def test_root_endpoint_returns_service_metadata() -> None:
    app = create_app()
    client = TestClient(app)

    response = client.get("/")

    assert response.status_code == 200
    payload = response.json()
    assert payload["name"] == "ResumeIQ AI Service"
    assert payload["version"] == "0.1.0"


def test_cors_blocks_unlisted_origin() -> None:
    app = create_app()
    client = TestClient(app)

    response = client.options(
        "/health",
        headers={
            "Origin": "https://malicious.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert "access-control-allow-origin" not in response.headers
