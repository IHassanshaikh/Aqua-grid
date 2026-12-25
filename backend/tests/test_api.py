from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "AquaGrid API"
    assert body["version"]
    assert body["timestamp"]


def test_root_points_to_docs_and_health() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["health"] == "/api/v1/health"


def test_unknown_route_returns_404() -> None:
    assert client.get("/api/v1/does-not-exist").status_code == 404
