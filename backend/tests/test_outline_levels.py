"""A level of the outline switched off (Project settings): what is in it goes up, and nothing is lost."""

from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.storage import project_store as store
from app.storage.schema import (
    DraftChapter,
    DraftChapterMoment,
    DraftMark,
    ItemDoc,
    ItemHolding,
    OutlineNode,
    PlanItem,
    PlotNode,
    PlotPlacement,
    RevisionFlag,
)

NOW = datetime(2026, 12, 20, tzinfo=timezone.utc)


def _node(node_id: str, kind: str, parent: str | None, order: int = 0, title: str = "", **more) -> OutlineNode:
    return OutlineNode(id=node_id, kind=kind, parentId=parent, order=order, title=title, createdAt=NOW, **more)


def _free(node_id: str, parent: str | None) -> OutlineNode:
    return _node(node_id, "moment", parent, -1, freeDraft=True)


@pytest.fixture
def make(storage_root: Path):
    """A project of these nodes; `texts` is {chapter: {moment: words}}, `points` {plotpoint: [targets]}."""

    def build(nodes: list[OutlineNode], texts: dict[str, dict[str, str]] | None = None, points: dict[str, list[str]] | None = None, also=None) -> str:
        pid = store.create_project(storage_root, "Nine Small Fires").projectId

        def fill(pf) -> None:
            pf.outline.nodes = nodes
            pf.index.settings.outlineLevels = ["series", "book", "arc", "chapter", "act", "scene", "moment"]
            for cid, moments in (texts or {}).items():
                pf.drafts[cid] = DraftChapter(chapterId=cid, updatedAt=NOW, moments={m: DraftChapterMoment(body=t, wordCount=len(t.split()), updatedAt=NOW) for m, t in moments.items()})
                pf.index.manifest.draftMoments += list(moments)
            for pid_, targets in (points or {}).items():
                pf.plot.nodes.append(PlotNode(id=pid_, kind="plotpoint", parentId=None, order=0, title=pid_, placements=[PlotPlacement(id=f"{pid_}@{t}", targetId=t) for t in targets]))
            if also:
                also(pf)

        store.mutate(storage_root, pid, fill)
        return pid

    return build


def _off(client: TestClient, pid: str, kind: str) -> dict:
    answer = client.post(f"/api/projects/{pid}/outline/levels/{kind}/off")
    assert answer.status_code == 200, answer.text
    return answer.json()


def _bodies(root: Path, pid: str) -> dict[str, dict[str, str]]:
    return {cid: {m: t.body for m, t in c.moments.items()} for cid, c in store.load_project(root, pid).drafts.items() if c.moments}


def _tree(body: dict) -> list[tuple[str, str, str | None]]:
    return [(n["id"], n["kind"], n["parentId"]) for n in body["outline"]["nodes"] if not n["freeDraft"]]


BOOK = [_node("b", "book", None, title="Ash"), _node("c", "chapter", "b", title="One")]


def test_the_scenes_of_a_chapter_are_joined_in_it_with_what_is_on_their_words(client: TestClient, storage_root: Path, make) -> None:
    nodes = [*BOOK, _node("s1", "scene", "c", 0, "The gate", placeIds=["pier"], time={"system": "standard", "values": {"day": 3}}), _free("f1", "s1"), _node("s2", "scene", "c", 1, "The lamps", location="The old pier"), _free("f2", "s2"), _node("s3", "scene", "c", 2)]

    def also(pf) -> None:
        pf.marks.append(DraftMark(id="n", kind="note", chapterId="c", momentId="f2", start=0, end=3, snippet="She", text="Who?"))
        pf.revisionFlags += [
            RevisionFlag(id="r", scope="passage", type="review", chapterId="c", momentId="f2", start=4, end=11, snippet="counted"),
            RevisionFlag(id="on", scope="node", type="change", tree="outline", nodeId="s1", note="Longer"),
        ]
        pf.planner.items.append(PlanItem(id="i", label="Fix the gate", targetNodeId="s1", targetTree="outline"))

    pid = make(nodes, {"c": {"f1": "The gate stood open.", "f2": "She counted the lamps."}}, {"p": ["s1", "s2"], "q": ["s2"]}, also)
    body = _off(client, pid, "scene")

    assert _tree(body) == [("b", "book", None), ("c", "chapter", "b")]
    free = next(n["id"] for n in body["outline"]["nodes"] if n["freeDraft"])
    assert _bodies(storage_root, pid) == {"c": {free: "The gate stood open.\n\nShe counted the lamps."}}
    assert [c["chapterId"] for c in body["drafts"]] == ["c"]
    pf = store.load_project(storage_root, pid)
    mark, flag = pf.marks[0], next(f for f in pf.revisionFlags if f.id == "r")
    assert (mark.momentId, mark.start, mark.snippet) == (free, 22, "She")
    assert (flag.momentId, flag.start, flag.snippet, flag.stale) == (free, 26, "counted", False)
    # The plotpoints are on the chapter, once each; the revision on a scene and what is planned about it too.
    assert {p.id: [x.targetId for x in p.placements] for p in pf.plot.nodes if p.kind == "plotpoint"} == {"p": ["c"], "q": ["c"]}
    assert next(f for f in pf.revisionFlags if f.id == "on").nodeId == "c"
    assert pf.planner.items[0].targetNodeId == "c"
    chapter = next(n for n in pf.outline.nodes if n.id == "c")
    assert (chapter.placeIds, [m.model_dump() for m in chapter.times]) == (["pier"], [{"system": "standard", "values": {"day": 3}}])
    assert chapter.synopsis == "Scenes: The gate, The lamps (The old pier)."
    assert "scene" not in body["project"]["settings"]["outlineLevels"]
    assert pf.scrap == [] or not getattr(pf.scrap, "entries", pf.scrap)


def test_what_is_in_an_act_takes_its_place_and_an_empty_one_beside_them_becomes_a_scene(client: TestClient, storage_root: Path, make) -> None:
    nodes = [
        *BOOK, _node("a1", "act", "c", 0, "Setup", synopsis="They arrive."), _node("s1", "scene", "a1", 0), _free("f1", "s1"), _node("s2", "scene", "a1", 1),
        _node("a2", "act", "c", 1, "The turn", synopsis="It burns."), _free("fa", "a2"), _node("a3", "act", "c", 2, "After"), _node("s3", "scene", "a3", 0),
    ]
    pid = make(nodes, {"c": {"f1": "One.", "fa": "Two."}}, {"p": ["a2", "s3"]})
    body = _off(client, pid, "act")
    rows = sorted((n for n in body["outline"]["nodes"] if n["parentId"] == "c"), key=lambda n: n["order"])
    assert [(n["id"], n["kind"], n["title"]) for n in rows] == [("s1", "scene", ""), ("s2", "scene", ""), ("a2", "scene", "The turn"), ("s3", "scene", "")]
    # No text moved: each is still in the free draft of its node.
    assert _bodies(storage_root, pid) == {"c": {"f1": "One.", "fa": "Two."}}
    assert body["drafts"] == []
    pf = store.load_project(storage_root, pid)
    assert [x.targetId for x in next(p for p in pf.plot.nodes if p.id == "p").placements] == ["a2", "s3"]
    chapter = next(n for n in pf.outline.nodes if n.id == "c")
    assert chapter.synopsis == "Setup: They arrive.\n\nThe turn: It burns.\n\nAfter"


def test_a_scene_beside_moments_becomes_one_and_its_text_is_its_own(client: TestClient, storage_root: Path, make) -> None:
    nodes = [*BOOK, _node("s1", "scene", "c", 0, "First"), _node("m1", "moment", "s1", 0), _node("m2", "moment", "s1", 1), _free("loose", "s1"), _node("s2", "scene", "c", 1, "Second"), _free("f2", "s2")]
    pid = make(nodes, {"c": {"m1": "One.", "m2": "Two.", "f2": "Three.", "loose": "Left over."}}, {"p": ["s1"]})
    body = _off(client, pid, "scene")
    assert _tree(body) == [("b", "book", None), ("c", "chapter", "b"), ("m1", "moment", "c"), ("m2", "moment", "c"), ("s2", "moment", "c")]
    home = next(n["id"] for n in body["outline"]["nodes"] if n["freeDraft"])
    assert _bodies(storage_root, pid) == {"c": {"m1": "One.", "m2": "Two.", "s2": "Three.", home: "Left over."}}
    pf = store.load_project(storage_root, pid)
    assert [x.targetId for x in next(p for p in pf.plot.nodes if p.id == "p").placements] == ["m1"]


def test_moments_go_up_into_their_scene(client: TestClient, storage_root: Path, make) -> None:
    nodes = [*BOOK, _node("s1", "scene", "c", 0, "First"), _node("m1", "moment", "s1", 0, "Door"), _node("m2", "moment", "s1", 1, "Stair"), _node("s2", "scene", "c", 1), _free("f2", "s2")]
    pid = make(nodes, {"c": {"m1": "One.", "m2": "Two.", "f2": "Three."}}, {"p": ["m2"]})
    body = _off(client, pid, "moment")
    assert _tree(body) == [("b", "book", None), ("c", "chapter", "b"), ("s1", "scene", "c"), ("s2", "scene", "c")]
    home = next(n["id"] for n in body["outline"]["nodes"] if n["freeDraft"] and n["parentId"] == "s1")
    assert _bodies(storage_root, pid) == {"c": {home: "One.\n\nTwo.", "f2": "Three."}}
    pf = store.load_project(storage_root, pid)
    assert [x.targetId for x in next(p for p in pf.plot.nodes if p.id == "p").placements] == ["s1"]
    assert next(n for n in pf.outline.nodes if n.id == "c").synopsis == "Moments: Door, Stair."


def test_the_chapters_of_an_arc_have_its_plotlines(client: TestClient, storage_root: Path, make) -> None:
    nodes = [
        _node("b", "book", None, plotlineIds=["l1", "l2"]), _node("c0", "chapter", "b", 0),
        _node("r", "arc", "b", 1, "Part One", plotlineIds=["l3", "l4"], plotlineOffIds=["l2"]),
        _node("c1", "chapter", "r", 0, plotlineOffIds=["l4"]), _node("c2", "chapter", "r", 1, plotlineIds=["l2"]), _free("f1", "c1"),
    ]
    pid = make(nodes, {"c1": {"f1": "One."}})
    body = _off(client, pid, "arc")
    chapters = {n["id"]: n for n in body["outline"]["nodes"] if n["kind"] == "chapter"}
    assert [(c, chapters[c]["parentId"], chapters[c]["order"]) for c in ("c0", "c1", "c2")] == [("c0", "b", 0), ("c1", "b", 1), ("c2", "b", 2)]
    assert (chapters["c1"]["plotlineIds"], chapters["c1"]["plotlineOffIds"]) == (["l3"], ["l2"])
    assert (chapters["c2"]["plotlineIds"], chapters["c2"]["plotlineOffIds"]) == (["l2", "l3", "l4"], [])
    assert _bodies(storage_root, pid) == {"c1": {"f1": "One."}}
    assert next(n for n in body["outline"]["nodes"] if n["id"] == "b")["synopsis"] == "Arcs: Part One."


def test_an_arc_written_in_becomes_a_chapter_beside_others_and_the_books_text_when_alone(client: TestClient, storage_root: Path, make) -> None:
    beside = make([_node("b", "book", None), _node("c", "chapter", "b", 0), _node("r", "arc", "b", 1, "Late"), _free("f", "r")], {"r": {"f": "Words."}})
    assert _tree(_off(client, beside, "arc")) == [("b", "book", None), ("c", "chapter", "b"), ("r", "chapter", "b")]
    assert _bodies(storage_root, beside) == {"r": {"f": "Words."}}
    alone = make([_node("b", "book", None), _node("r", "arc", "b", 0), _free("f", "r"), _node("q", "arc", "b", 1), _free("g", "q")], {"r": {"f": "Words."}, "q": {"g": "More."}})
    body = _off(client, alone, "arc")
    home = next(n["id"] for n in body["outline"]["nodes"] if n["freeDraft"])
    assert _bodies(storage_root, alone) == {"b": {home: "Words.\n\nMore."}}


def test_the_books_of_a_series_stand_in_its_place(client: TestClient, storage_root: Path, make) -> None:
    nodes = [_node("b0", "book", None, 0), _node("s", "series", None, 1, "The Ember Cycle", synopsis="Three books."), _node("b1", "book", "s", 0), _node("b2", "book", "s", 1), _node("b3", "book", None, 2), _node("t", "series", None, 3)]
    pid = make(nodes)
    body = _off(client, pid, "series")
    assert sorted((n["order"], n["id"], n["parentId"]) for n in body["outline"]["nodes"]) == [(0, "b0", None), (1, "b1", None), (2, "b2", None), (3, "b3", None)]
    assert body["project"]["settings"]["description"] == "The Ember Cycle: Three books."
    # Again, with nothing of it left: only the switch.
    assert _off(client, pid, "series")["project"]["settings"]["description"] == "The Ember Cycle: Three books."


def test_a_description_that_is_full_leaves_a_note(client: TestClient, storage_root: Path, make) -> None:
    pid = make([_node("s", "series", None, title="Long", synopsis="x" * 1990), _node("b1", "book", "s")], also=lambda pf: setattr(pf.index.settings, "description", "y" * 100))
    assert _off(client, pid, "series")["project"]["settings"]["description"] == "y" * 100
    note = store.load_project(storage_root, pid).notes[0]
    assert note.body.startswith("Long: x") and note.title == "Series, switched off"


def test_points_of_the_story_follow(client: TestClient, storage_root: Path, make) -> None:
    nodes = [*BOOK, _node("a1", "act", "c", 0), _node("s1", "scene", "a1", 0), _node("m1", "moment", "s1", 0), _node("s2", "scene", "c", 1)]

    def also(pf) -> None:
        pf.items["i"] = ItemDoc(id="i", name="Lamp", createdAt=NOW, updatedAt=NOW, holdings=[ItemHolding(id="h1", holders=[], at="s1"), ItemHolding(id="h2", holders=[], at="s2"), ItemHolding(id="h3", holders=[], at="c")])

    pid = make(nodes, also=also)
    _off(client, pid, "scene")
    # (A point of the story is a chapter or a scene: one on a scene with moments, or on one that is a moment now, is its chapter's.)
    assert [h.at for h in store.load_project(storage_root, pid).items["i"].holdings] == ["c", "c", "c"]


def test_a_chapter_put_back_leaves_texts_without_a_row_in_the_scratchpad(client: TestClient, storage_root: Path, make) -> None:
    nodes = [*BOOK, _node("s1", "scene", "c", 0, "The gate"), _free("f1", "s1"), _node("s2", "scene", "c", 1), _free("f2", "s2")]
    pid = make(nodes, {"c": {"f1": "One.", "f2": "Two."}})
    _off(client, pid, "scene")
    versions = [client.get(f"/api/projects/{pid}/revisions/c/{r['snapshotId']}").json() for r in client.get(f"/api/projects/{pid}/revisions/c").json()]
    kept = next(v for v in versions if "f1" in v["moments"])
    client.post(f"/api/projects/{pid}/revisions/c/{kept['snapshotId']}/revert")
    entries = store.load_scrap_registry(storage_root, pid).entries
    assert sorted((e.momentId, e.wordCount, e.lastChapterTitle, e.lastBookTitle) for e in entries) == [("f1", 1, "One", "Ash"), ("f2", 1, "One", "Ash")]


def test_books_and_chapters_stay(client: TestClient, make) -> None:
    pid = make(list(BOOK))
    assert client.post(f"/api/projects/{pid}/outline/levels/chapter/off").status_code == 422
    assert client.post(f"/api/projects/{pid}/outline/levels/verse/off").status_code == 422
