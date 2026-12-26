"""Where a text is kept (storage/draft_homes.py): a node moved to another chapter takes its texts along, a text stranded before comes home, and a
loose scene (the desk, D3) keeps its words to itself."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import draft_homes, project_store as store
from app.storage.schema import DraftChapter, DraftChapterMoment, DraftMark, OutlineNode, ProjectFile, RevisionFlag, utcnow


def _node(id_: str, kind: str, parent: str | None, order: int = 0, **extra) -> dict:
    return {"id": id_, "kind": kind, "parentId": parent, "order": order, "title": id_, **extra}


BOOK = [
    _node("b1", "book", None),
    _node("c1", "chapter", "b1", 0),
    _node("c2", "chapter", "b1", 1),
    _node("s1", "scene", "c1", 0),
    _node("s1t", "moment", "s1", -1, freeDraft=True),
    _node("s2", "scene", "c1", 1),
    _node("s2t", "moment", "s2", -1, freeDraft=True),
]


def _project(client: TestClient, nodes: list[dict]) -> str:
    pid = client.post("/api/projects", json={"title": "Tarrow"}).json()["projectId"]
    _put_outline(client, pid, nodes)
    return pid


def _put_outline(client: TestClient, pid: str, nodes: list[dict]) -> None:
    outline = client.get(f"/api/projects/{pid}/outline").json()
    outline["nodes"] = nodes
    assert client.put(f"/api/projects/{pid}/outline", json=outline).status_code == 200


def _write(client: TestClient, pid: str, chapter: str, moment: str, body: str) -> None:
    assert client.put(f"/api/projects/{pid}/draft/chapter/{chapter}/moment/{moment}", json={"outlineNodeId": moment, "body": body}).status_code == 200


def _texts(client: TestClient, pid: str, *chapters: str) -> dict[str, dict[str, str]]:
    found = client.get(f"/api/projects/{pid}/drafts?" + "&".join(f"chapter={c}" for c in chapters)).json()
    return {d["chapterId"]: {m: v["body"] for m, v in d["moments"].items()} for d in found}


def _moved(nodes: list[dict], node_id: str, parent: str, **patch) -> list[dict]:
    return [{**n, "parentId": parent, **patch} if n["id"] == node_id else n for n in nodes]


def test_where_a_text_is_kept() -> None:
    by_id = {n["id"]: OutlineNode(**n) for n in [
        *BOOK,
        _node("own", "moment", "b1", -1, freeDraft=True),          # the book's own text
        _node("loose", "scene", "b1", 9, loose=True),
        _node("looset", "moment", "loose", -1, freeDraft=True),
        _node("free", "moment", None, -1, freeDraft=True),         # the project's own text
        _node("m1", "moment", "s2", 0),
    ]}
    assert draft_homes.home_of(by_id, "s1t") == "c1"
    assert draft_homes.home_of(by_id, "m1") == "c1"
    assert draft_homes.home_of(by_id, "own") == "b1"
    assert draft_homes.home_of(by_id, "looset") == "loose"
    assert draft_homes.home_of(by_id, "free") == "free"
    assert draft_homes.home_of(by_id, "gone") == "gone"


def test_a_scene_moved_to_another_chapter_takes_its_text_and_what_is_marked_on_it(client: TestClient, storage_root: Path) -> None:
    pid = _project(client, BOOK)
    _write(client, pid, "c1", "s1t", "The rain had not stopped for three days.")
    _write(client, pid, "c1", "s2t", "North of the tollhouse.")
    mark = client.post(f"/api/projects/{pid}/marks", json={"kind": "note", "chapterId": "c1", "momentId": "s1t", "start": 4, "end": 8, "text": "which rain"}).json()
    flag = client.post(f"/api/projects/{pid}/revision-flags", json={"scope": "passage", "type": "change", "chapterId": "c1", "momentId": "s1t", "start": 0, "end": 3}).json()

    _put_outline(client, pid, _moved(BOOK, "s1", "c2"))

    assert _texts(client, pid, "c1", "c2") == {"c1": {"s2t": "North of the tollhouse."}, "c2": {"s1t": "The rain had not stopped for three days."}}
    marks = client.get(f"/api/projects/{pid}/marks").json()
    assert [(m["id"], m["chapterId"]) for m in marks] == [(mark["id"], "c2")]
    flags = client.get(f"/api/projects/{pid}/revision-flags").json()
    assert [(f["id"], f["chapterId"]) for f in flags] == [(flag["id"], "c2")]
    # Its words are its new chapter's.
    words = client.get(f"/api/projects/{pid}/analytics").json()["nodeWordCounts"]
    assert (words["c1"], words["c2"], words["b1"]) == (4, 8, 12)


def test_a_text_stranded_by_an_earlier_move_comes_home_when_texts_are_read(client: TestClient, storage_root: Path) -> None:
    pid = _project(client, _moved(BOOK, "s1", "c2"))

    def strand(pf: ProjectFile) -> None:
        # As a build before this left it: the scene is in chapter 2, its words still filed under chapter 1.
        pf.drafts["c1"] = DraftChapter(chapterId="c1", updatedAt=utcnow(), moments={"s1t": DraftChapterMoment(body="Still here.", wordCount=2, updatedAt=utcnow())})
        pf.index.manifest.draftMoments.append("s1t")
        pf.marks.append(DraftMark(id="m1", kind="note", chapterId="c1", momentId="s1t", start=0, end=5))
        pf.revisionFlags.append(RevisionFlag(id="f1", scope="passage", type="review", chapterId="c1", momentId="s1t", start=0, end=5))

    store.mutate(storage_root, pid, strand)
    assert store.read_project(storage_root, pid, draft_homes.has_strays) is True

    assert _texts(client, pid, "c2") == {"c2": {"s1t": "Still here."}}
    assert store.read_project(storage_root, pid, draft_homes.has_strays) is False
    assert store.read_project(storage_root, pid, lambda pf: (pf.marks[0].chapterId, pf.revisionFlags[0].chapterId, "s1t" in pf.drafts["c1"].moments)) == ("c2", "c2", False)


def test_a_text_saved_under_the_chapter_its_node_left_is_filed_where_it_is_now(client: TestClient) -> None:
    pid = _project(client, BOOK)
    _write(client, pid, "c1", "s1t", "First.")
    _put_outline(client, pid, _moved(BOOK, "s1", "c2"))
    # (The page had it open under chapter 1 and saves it so.)
    _write(client, pid, "c1", "s1t", "First, and more.")
    assert _texts(client, pid, "c1", "c2") == {"c1": {}, "c2": {"s1t": "First, and more."}}


def test_nothing_is_overwritten(client: TestClient, storage_root: Path) -> None:
    pid = _project(client, _moved(BOOK, "s1", "c2"))
    _write(client, pid, "c2", "s1t", "Written again in its new chapter.")

    def strand(pf: ProjectFile) -> None:
        pf.drafts["c1"] = DraftChapter(chapterId="c1", updatedAt=utcnow(), moments={"s1t": DraftChapterMoment(body="The old words.", wordCount=3, updatedAt=utcnow())})

    store.mutate(storage_root, pid, strand)
    assert _texts(client, pid, "c1", "c2") == {"c1": {"s1t": "The old words."}, "c2": {"s1t": "Written again in its new chapter."}}

    # A blank at home gives way to the words that were left behind.
    _write(client, pid, "c2", "s1t", "   ")
    assert _texts(client, pid, "c1", "c2") == {"c1": {}, "c2": {"s1t": "The old words."}}


def test_a_text_whose_node_is_gone_is_left_where_it_is(storage_root: Path) -> None:
    pid = store.create_project(storage_root, "Tarrow").projectId

    def orphan(pf: ProjectFile) -> None:
        pf.drafts["old"] = DraftChapter(chapterId="old", updatedAt=utcnow(), moments={"gone": DraftChapterMoment(body="Kept.", wordCount=1, updatedAt=utcnow())})

    store.mutate(storage_root, pid, orphan)
    assert draft_homes.settle_project(storage_root, pid) == set()
    assert store.read_project(storage_root, pid, lambda pf: pf.drafts["old"].moments["gone"].body) == "Kept."


def test_a_loose_scene_keeps_its_words_to_itself_until_it_is_put_into_a_chapter(client: TestClient) -> None:
    loose = [*BOOK, _node("s9", "scene", "b1", 9, loose=True), _node("s9t", "moment", "s9", -1, freeDraft=True)]
    pid = _project(client, loose)
    _write(client, pid, "c1", "s1t", "One two three.")
    _write(client, pid, "s9", "s9t", "A loose scene of five words")

    words = client.get(f"/api/projects/{pid}/analytics").json()
    assert (words["nodeWordCounts"]["s9"], words["nodeWordCounts"]["b1"]) == (6, 3)
    assert words["totals"]["totalWordCount"] == 9  # everything written
    shelf = client.get(f"/api/projects/{pid}/shelf").json()
    assert (shelf["progress"]["b1"]["words"]["done"], shelf["words"]["done"]) == (3, 9)
    assert _texts(client, pid, "s9") == {"s9": {"s9t": "A loose scene of five words"}}

    # Put into a chapter, it is a scene like any other: its text is the chapter's, and its words the book's.
    _put_outline(client, pid, _moved(loose, "s9", "c2", loose=False))
    assert _texts(client, pid, "s9", "c2") == {"s9": {}, "c2": {"s9t": "A loose scene of five words"}}
    words = client.get(f"/api/projects/{pid}/analytics").json()["nodeWordCounts"]
    assert (words["c2"], words["b1"]) == (6, 9)
    assert client.get(f"/api/projects/{pid}/shelf").json()["progress"]["b1"]["words"]["done"] == 9
