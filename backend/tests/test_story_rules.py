"""The four consoles' data rules (R1): plotpoints only on scenes and moments, no plotlines on a series, pins on sentences, and
revision flags on plot and outline nodes."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import project_store as store
from app.storage.schema import PROJECT_FILE_VERSION, OutlineNode, PlotPlacement


def _node(id_: str, kind: str, parent: str | None, order: int = 0, **extra) -> dict:
    return {"id": id_, "kind": kind, "parentId": parent, "order": order, "title": id_, **extra}


def _point(id_: str, placements: list[dict]) -> dict:
    return {"id": id_, "kind": "plotpoint", "parentId": "line", "order": 0, "title": id_, "fieldId": "f1", "placements": placements}


def _write_old_file(storage_root: Path, pid: str, outline: list[dict], plot: list[dict]) -> Path:
    """The project's file as an earlier build wrote it (version 10), with the given outline and plot nodes."""
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 10
    raw["outline"]["nodes"] = outline
    raw["plot"]["nodes"] = plot
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache_drop(storage_root, pid)
    return path


OUTLINE = [
    _node("book", "book", None), _node("ch", "chapter", "book"),
    _node("act1", "act", "ch", 0), _node("s2", "scene", "act1", 1), _node("s1", "scene", "act1", 0), _node("m1", "moment", "s1"),
    _node("act2", "act", "ch", 1),
]
PLOT = [
    {"id": "line", "kind": "plotline", "parentId": None, "order": 0, "title": "Line"},
    # on the chapter: to its first scene (act 1's scene 1, by order); on an act with no scene: a new scene in it
    _point("p1", [{"id": "a", "targetId": "ch"}, {"id": "b", "targetId": "act2"}]),
    # on a moment with a paragraph pin: kept, the pin on that paragraph's first sentence
    _point("p2", [{"id": "c", "targetId": "m1", "paragraphIndex": 2}]),
    # on the chapter and already on its first scene: one placement left
    _point("p3", [{"id": "d", "targetId": "s1"}, {"id": "e", "targetId": "ch"}]),
]


def test_placements_on_chapters_and_acts_move_to_their_first_scene_and_are_written_back(storage_root: Path) -> None:
    pid = store.create_project(storage_root, "Moves").projectId
    path = _write_old_file(storage_root, pid, OUTLINE, PLOT)

    plot = store.load_plot(storage_root, pid)
    outline = store.load_outline(storage_root, pid)
    points = {n.id: n for n in plot.nodes}
    made = [n for n in outline.nodes if n.parentId == "act2" and n.kind == "scene"]
    assert len(made) == 1 and made[0].title == ""
    assert [p.targetId for p in points["p1"].placements] == ["s1", made[0].id]
    assert [(p.targetId, p.paragraphIndex, p.sentenceIndex) for p in points["p2"].placements] == [("m1", 2, 0)]
    assert [p.id for p in points["p3"].placements] == ["d"]

    # Written back once, in the new format, the earlier file kept beside it.
    stored = json.loads(path.read_text(encoding="utf-8"))
    assert stored["schemaVersion"] == PROJECT_FILE_VERSION
    assert (path.with_name("project.json.v10.bak")).exists()
    targets = {t["targetId"] for n in stored["plot"]["nodes"] for t in n.get("placements", [])}
    assert not targets & {"ch", "act1", "act2"}

    # Read again: nothing more moves, no second scene is made.
    store._cache_drop(storage_root, pid)
    again = store.load_outline(storage_root, pid)
    assert len([n for n in again.nodes if n.parentId == "act2"]) == 1


def test_a_series_takes_no_plotlines() -> None:
    assert OutlineNode.model_validate(_node("s", "series", None, plotlineIds=["l1"])).plotlineIds == []
    # An arc does, since the Writer as a bookcase.
    assert OutlineNode.model_validate(_node("a", "arc", "b", plotlineIds=["l1"])).plotlineIds == ["l1"]
    assert OutlineNode.model_validate(_node("b", "book", None, plotlineIds=["l1"])).plotlineIds == ["l1"]
    assert OutlineNode.model_validate(_node("c", "chapter", "b", plotlineIds=["l1"])).plotlineIds == ["l1"]


def test_a_pin_is_on_a_sentence() -> None:
    assert PlotPlacement(id="p", targetId="m", paragraphIndex=1).sentenceIndex == 0
    assert PlotPlacement(id="p", targetId="m", paragraphIndex=1, sentenceIndex=3).sentenceIndex == 3
    assert PlotPlacement(id="p", targetId="m").sentenceIndex is None


def test_a_book_and_the_project_keep_free_drafts(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Free drafts"}).json()["projectId"]
    nodes = [_node("book", "book", None), _node("bookFree", "moment", "book", freeDraft=True), _node("projFree", "moment", None, 1, freeDraft=True)]
    assert client.put(f"/api/projects/{pid}/outline", json={"nodes": nodes}).status_code == 200
    kept = {n["id"]: (n["parentId"], n["freeDraft"]) for n in client.get(f"/api/projects/{pid}/outline").json()["nodes"]}
    assert kept == {"book": (None, False), "bookFree": ("book", True), "projFree": (None, True)}
    # The book's free draft is kept under the book's id, the project's under its own.
    for key, moment, body in (("book", "bookFree", "The book, freely."), ("projFree", "projFree", "# One\nThe project, freely.")):
        put = client.put(f"/api/projects/{pid}/draft/chapter/{key}/moment/{moment}", json={"outlineNodeId": moment, "body": body})
        assert put.status_code == 200, put.text
        assert client.get(f"/api/projects/{pid}/draft/chapter/{key}/moment/{moment}").json()["body"] == body


def test_a_flag_on_a_plot_or_an_outline_node(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Node flags"}).json()["projectId"]
    client.put(f"/api/projects/{pid}/outline", json={"nodes": [_node("book", "book", None)]})
    made = client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "node", "type": "review", "note": "Is the title right?", "tree": "outline", "nodeId": "book"})
    assert made.status_code == 200, made.text
    flag = made.json()
    assert (flag["scope"], flag["tree"], flag["nodeId"], flag["note"]) == ("node", "outline", "book", "Is the title right?")
    assert [f["id"] for f in client.get(f"/api/projects/{pid}/revision-flags").json()] == [flag["id"]]
    # A node that is not there, a node flag without its node, and a passage or project flag naming a node are refused.
    assert client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "node", "type": "review", "tree": "plot", "nodeId": "nope"}).status_code == 404
    assert client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "node", "type": "review"}).status_code == 422
    assert client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "project", "type": "review", "tree": "plot", "nodeId": "book"}).status_code == 422
