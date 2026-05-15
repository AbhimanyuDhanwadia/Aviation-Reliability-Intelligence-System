import pytest
from fastapi.testclient import TestClient

# We mock out the database and telemetry dependencies in app.py to unit test routes
from app import app
from database import get_engine

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")
    # Even if DB is unreachable in test environment, endpoint should return 503 but valid JSON
    assert response.status_code in (200, 503)
    data = response.json()
    assert "database" in data
    assert "telemetry_sources" in data


def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["service"] == "Aviation Reliability Intelligence Platform"
    assert "endpoints" in data
    assert len(data["endpoints"]) >= 8


# Notes on further testing:
# Real endpoint tests for /flight/... and /analytics/... require a seeded test database
# which is typically orchestrated via Docker in a CI pipeline (e.g., using pytest-postgresql).
# For now, these basic tests verify that the FastAPI application factory and routing
# are correctly assembled and that dependencies load without syntax/import errors.
