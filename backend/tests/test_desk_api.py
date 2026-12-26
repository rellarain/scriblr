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


# ---- the desk's passes (D8): a named filter over the notes, with a done mark for each scene


def _outline(client: TestClient, pid: str) -> None:
    node = lambda i, kind, parent, order=0: {"id": i, "kind": kind, "parentId": parent, "order": order, "title": i}  # noqa: E731
    resp = client.put(f"/api/projects/{pid}/outline", json={"schemaVersion": 2, "nodes": [node("b1", "book", None), node("c1", "chapter", "b1"), node("s1", "scene", "c1"), node("s2", "scene", "c1", 1)]})
    assert resp.status_code == 200, resp.text


def test_passes_are_read_and_replaced_on_their_own(client: TestClient) -> None:
    pid = _project(client)
    _outline(client, pid)
    assert client.get(f"/api/projects/{pid}/desk/passes").json() == []

    voice = {"id": "pass_1", "name": "Voice", "start": "2026-12-26", "kinds": ["change", "simplify"], "phases": ["draft"], "doneIds": ["s1"]}
    resp = client.put(f"/api/projects/{pid}/desk/passes", json={"passes": [voice]})
    assert resp.status_code == 200, resp.text
    kept = resp.json()[0]
    assert (kept["name"], kept["kinds"], kept["phases"], kept["doneIds"], kept["goals"], kept["end"]) == ("Voice", ["change", "simplify"], ["draft"], ["s1"], [], None)
    assert client.get(f"/api/projects/{pid}/desk/passes").json() == resp.json()
    # They are the planner's passes: the rest of the planner is as it was.
    planner = client.get(f"/api/projects/{pid}/planner").json()
    assert [p["id"] for p in planner["passes"]] == ["pass_1"] and planner["goals"] == []


def test_a_pass_lets_go_of_ticks_for_scenes_that_are_gone(client: TestClient) -> None:
    pid = _project(client)
    _outline(client, pid)
    one = {"id": "pass_1", "name": "Continuity", "start": "2026-12-26", "doneIds": ["s1", "s1", "nope", "s2"], "plotIds": ["gone"]}
    kept = client.put(f"/api/projects/{pid}/desk/passes", json={"passes": [one]}).json()[0]
    assert kept["doneIds"] == ["s1", "s2"] and kept["plotIds"] == []
    assert client.put(f"/api/projects/{pid}/desk/passes", json={"passes": []}).json() == []


def test_a_jotted_note_keeps_its_title_and_what_it_became(client: TestClient) -> None:
    pid = _project(client)
    made = client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": "review", "note": "Is the ferry too early?", "title": "The ferry"}).json()
    assert (made["title"], made["became"], made["scope"], made["type"]) == ("The ferry", "", "project", "review")
    after = client.patch(f"/api/projects/{pid}/revision-flags/{made['id']}", json={"became": "A plotpoint of Mara"}).json()
    assert (after["title"], after["became"], after["note"]) == ("The ferry", "A plotpoint of Mara", "Is the ferry too early?")
    after = client.patch(f"/api/projects/{pid}/revision-flags/{made['id']}", json={"title": "", "type": "add"}).json()
    assert (after["title"], after["became"], after["type"]) == ("", "A plotpoint of Mara", "add")
