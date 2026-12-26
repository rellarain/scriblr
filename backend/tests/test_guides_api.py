"""Structure guides (the Writer as a desk, D11): the writer's own, the admin's published ones, and the one a project names."""

from pathlib import Path

from fastapi.testclient import TestClient


def beat(bid: str, name: str, at: float, to: float | None = None) -> dict:
    return {"id": bid, "name": name, "at": at, "to": to, "about": ""}


def guide(gid: str, name: str, *beats: dict, **over) -> dict:
    return {"id": gid, "name": name, "about": "", "beats": list(beats), **over}


def test_there_are_none_to_start_with(client: TestClient) -> None:
    assert client.get("/api/guides").json() == {"writer": [], "admin": []}
    assert client.get("/api/guides/admin").json() == []


def test_the_writers_own_are_kept_clean(client: TestClient) -> None:
    saved = client.put("/api/guides/writer", json={"guides": [
        guide("mine", "  My shape  ", beat("end", "The end", 1.4), beat("blank", "   ", 0.2), beat("start", "The start", -1), beat("middle", "The middle", 0.4, 0.3), beat("act", "An act", 0.4, 0.6)),
        guide("nameless", "   ", beat("a", "A", 0)),
        guide("mine", "The same id again"),
    ]})
    assert saved.status_code == 200, saved.text
    mine = saved.json()["writer"]
    # One guide: the nameless one and the second with the same id are let go.
    assert [g["id"] for g in mine] == ["mine"]
    assert mine[0]["name"] == "My shape"
    # Its beats: named, inside the book, in order (those at the same place as they were written), a stretch only when it ends after it starts.
    assert [(b["id"], b["at"], b["to"]) for b in mine[0]["beats"]] == [("start", 0, None), ("middle", 0.4, None), ("act", 0.4, 0.6), ("end", 1, None)]
    assert client.get("/api/guides").json()["writer"] == mine


def test_the_admins_are_offered_once_published(client: TestClient, app_data_root: Path) -> None:
    saved = client.put("/api/guides/admin", json={"guides": [
        guide("house", "The house shape", beat("turn", "The turn", 0.5), published=True),
        guide("draft", "Not ready", beat("x", "X", 0.1)),
    ]})
    assert saved.status_code == 200, saved.text
    assert [(g["id"], g["published"]) for g in saved.json()] == [("house", True), ("draft", False)]
    offered = client.get("/api/guides").json()
    assert [g["id"] for g in offered["admin"]] == ["house"]
    assert "published" not in offered["admin"][0]
    # The writer's own are not touched by the admin's, nor the other way.
    client.put("/api/guides/writer", json={"guides": [guide("mine", "Mine")]})
    assert [g["id"] for g in client.get("/api/guides/admin").json()] == ["house", "draft"]
    assert (app_data_root / "guides.json").exists()


def test_a_file_that_cannot_be_read_starts_again(client: TestClient, app_data_root: Path) -> None:
    app_data_root.mkdir(parents=True, exist_ok=True)
    (app_data_root / "guides.json").write_text("{ not json", encoding="utf-8")
    assert client.get("/api/guides").json() == {"writer": [], "admin": []}
    assert client.put("/api/guides/writer", json={"guides": [guide("mine", "Mine")]}).status_code == 200


def test_a_project_names_its_guide(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Tarrow"}).json()["projectId"]
    assert client.get(f"/api/projects/{pid}").json()["index"]["settings"].get("guideId") is None
    patched = client.patch(f"/api/projects/{pid}", json={"guideId": "three-acts"})
    assert patched.status_code == 200, patched.text
    assert patched.json()["settings"]["guideId"] == "three-acts"
    # Something else changed leaves it; an empty id takes it off.
    assert client.patch(f"/api/projects/{pid}", json={"description": "A road book."}).json()["settings"]["guideId"] == "three-acts"
    assert client.patch(f"/api/projects/{pid}", json={"guideId": ""}).json()["settings"]["guideId"] is None
