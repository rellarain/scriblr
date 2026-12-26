"""The desk's memory of a project (the Writer as a desk, D2): where the writing stopped and the line left for next time."""

from fastapi.testclient import TestClient


def _project(client: TestClient) -> str:
    return client.post("/api/projects", json={"title": "Tarrow"}).json()["projectId"]


def test_a_project_starts_with_no_place_and_no_line(client: TestClient) -> None:
    pid = _project(client)
    resp = client.get(f"/api/projects/{pid}/desk")
    assert resp.status_code == 200
    assert resp.json() == {"stoppedAt": None, "next": ""}


def test_the_place_is_kept_and_read_back(client: TestClient) -> None:
    pid = _project(client)
    resp = client.patch(f"/api/projects/{pid}/desk", json={"stoppedAt": {"nodeId": "scene_1", "offset": 412}})
    assert resp.status_code == 200
    stopped = resp.json()["stoppedAt"]
    assert (stopped["nodeId"], stopped["offset"]) == ("scene_1", 412) and stopped["at"]
    assert client.get(f"/api/projects/{pid}/desk").json()["stoppedAt"]["offset"] == 412

    # In the project's own text (before there is a book): no node.
    stopped = client.patch(f"/api/projects/{pid}/desk", json={"stoppedAt": {"offset": 7}}).json()["stoppedAt"]
    assert (stopped["nodeId"], stopped["offset"]) == (None, 7)


def test_a_change_names_only_what_it_changes(client: TestClient) -> None:
    pid = _project(client)
    client.patch(f"/api/projects/{pid}/desk", json={"stoppedAt": {"nodeId": "s1", "offset": 3}, "next": "The Factor finds the seal is missing"})

    after = client.patch(f"/api/projects/{pid}/desk", json={"next": "Mara counts the slates again"}).json()
    assert after["next"] == "Mara counts the slates again" and after["stoppedAt"]["nodeId"] == "s1"

    after = client.patch(f"/api/projects/{pid}/desk", json={"stoppedAt": {"nodeId": "s2", "offset": 0}}).json()
    assert after["next"] == "Mara counts the slates again" and after["stoppedAt"]["nodeId"] == "s2"

    # `stoppedAt: null` forgets the place; the line stays. An empty line clears it.
    after = client.patch(f"/api/projects/{pid}/desk", json={"stoppedAt": None}).json()
    assert after == {"stoppedAt": None, "next": "Mara counts the slates again"}
    assert client.patch(f"/api/projects/{pid}/desk", json={"next": ""}).json()["next"] == ""
    assert client.patch(f"/api/projects/{pid}/desk", json={}).json() == {"stoppedAt": None, "next": ""}


def test_keeping_the_place_is_not_an_edit_of_the_project(client: TestClient) -> None:
    pid = _project(client)
    before = client.get(f"/api/projects/{pid}").json()["index"]["updatedAt"]
    client.patch(f"/api/projects/{pid}/desk", json={"stoppedAt": {"nodeId": "s1", "offset": 3}})
    assert client.get(f"/api/projects/{pid}").json()["index"]["updatedAt"] == before


def test_what_cannot_be_a_place_is_refused(client: TestClient) -> None:
    pid = _project(client)
    assert client.patch(f"/api/projects/{pid}/desk", json={"stoppedAt": {"nodeId": "s1", "offset": -1}}).status_code == 422
    assert client.patch(f"/api/projects/{pid}/desk", json={"next": "x" * 501}).status_code == 422
    assert client.get("/api/projects/prj_nowhere/desk").status_code == 404
    assert client.patch("/api/projects/prj_nowhere/desk", json={"next": "x"}).status_code == 404
