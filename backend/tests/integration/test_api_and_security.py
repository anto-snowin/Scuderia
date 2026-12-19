from __future__ import annotations

import pytest
from httpx import AsyncClient


@pytest.mark.integration
async def test_health_is_public_and_protected_routes_require_auth(client: AsyncClient) -> None:
    health = await client.get("/api/v1/health")
    assert health.status_code == 200
    body = health.json()
    assert body["reachable"] is True
    assert body["status"] == "healthy"

    unauth = await client.get("/api/v1/workflows")
    assert unauth.status_code == 401
    assert unauth.json()["error"]["code"] == "UNAUTHORIZED"


@pytest.mark.integration
async def test_agent_registration_never_leaks_secret(
    client: AsyncClient, auth_headers: dict[str, str]
) -> None:
    res = await client.post(
        "/api/v1/agents/register",
        headers=auth_headers,
        json={
            "name": "External Research Bot",
            "description": "External API research worker",
            "agent_type": "external",
            "protocol": "http_rest",
            "endpoint": "https://example.invalid/agent",
            "auth_scheme": "bearer_secret_ref",
            "credential_ref": "env://RESEARCH_TOKEN",
            "secret_value": "super-secret-value-must-never-leak",
            "capabilities": [
                {
                    "name": "research.analysis",
                    "category": "research",
                    "description": "Domain research",
                }
            ],
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert "super-secret-value-must-never-leak" not in res.text
    assert "encrypted_secret" not in data
    assert data["credential_ref"] == "env://RESEARCH_TOKEN"


@pytest.mark.integration
async def test_workflow_rejects_cycle_and_invalid_objective(
    client: AsyncClient, auth_headers: dict[str, str]
) -> None:
    bad_obj = await client.post(
        "/api/v1/workflows",
        headers=auth_headers,
        json={
            "title": "Too short",
            "objective": "hi",
            "tasks": [
                {
                    "key": "t1",
                    "title": "T1",
                    "description": "Desc",
                    "required_capabilities": ["research.analysis"],
                }
            ],
        },
    )
    assert bad_obj.status_code == 422

    cycle = await client.post(
        "/api/v1/workflows",
        headers=auth_headers,
        json={
            "title": "Cyclic DAG",
            "objective": "This DAG must fail cycle validation.",
            "tasks": [
                {
                    "key": "a",
                    "title": "Task A",
                    "description": "Desc A",
                    "required_capabilities": ["research.analysis"],
                },
                {
                    "key": "b",
                    "title": "Task B",
                    "description": "Desc B",
                    "required_capabilities": ["architecture.design"],
                },
            ],
            "dependencies": [
                {"task_key": "a", "depends_on_task_key": "b"},
                {"task_key": "b", "depends_on_task_key": "a"},
            ],
        },
    )
    assert cycle.status_code == 422
    assert cycle.json()["error"]["code"] == "WORKFLOW_CYCLE_DETECTED"
