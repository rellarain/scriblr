"""LUI L5: a writing course's Writer project made at enrolment (off the shelves until the course is complete), and practice checked on it or on
a reading course's book."""

import pytest
from fastapi.testclient import TestClient

from app.storage import reader_store
from app.storage.reader_schema import Note

from .test_training_api import _content, _course, _draft

pytestmark = pytest.mark.usefixtures("starting_book")


def _writing_course(client: TestClient, checks: list[dict] | None = None) -> None:
    """The sample course in the writer curriculum, its first article's practice holding `checks`."""
    content = _content(client)
    course = _course()
    if checks is not None:
        course["modules"][0]["lessons"][0]["articles"][0]["practice"]["checks"] = checks
    content["courses"] = [course, {**_course("close", "Close reading")}]
    next(c for c in content["curricula"] if c["id"] == "writer")["courseIds"] = ["scenes"]
    next(c for c in content["curricula"] if c["id"] == "reader")["courseIds"] = ["close"]
    assert client.put("/api/training/content", json=_draft(content)).status_code == 200


def _check(cid: str, area: str, what: str, count: int = 1, within: str = "", fields: list[str] | None = None) -> dict:
    return {"id": cid, "area": area, "what": what, "count": count, "within": within, "fields": fields or []}


def test_enrolling_in_a_writing_course_makes_its_project_off_the_shelves(client: TestClient) -> None:
    _writing_course(client)
    client.get("/api/account")
    client.put("/api/account/plan", json={"kind": "both", "writerStep": 0, "readerStep": 0})  # 3 shelves
    progress = client.put("/api/training/enrolments/scenes").json()["progress"]
    project_id = progress["projects"]["scenes"]
    index = next(p for p in client.get("/api/projects").json() if p["projectId"] == project_id)
    assert index["title"] == "Lighthouse Exercises" and index["courseId"] == "scenes" and index["shelved"] is False
    # it takes no shelf: three projects of one's own still fit
    for i in range(3):
        assert client.post("/api/projects", json={"title": f"Mine {i}"}).status_code == 200
    assert client.get("/api/account").json()["usage"]["projects"] == 3
    # enrolling again, or leaving and coming back, keeps the same project
    client.delete("/api/training/enrolments/scenes")
    assert client.put("/api/training/enrolments/scenes").json()["progress"]["projects"]["scenes"] == project_id
    assert sum(1 for p in client.get("/api/projects").json() if p["courseId"] == "scenes") == 1
    # a reading course makes none
    assert "close" not in client.put("/api/training/enrolments/close").json()["progress"]["projects"]


def test_a_course_project_takes_a_shelf_when_shelved_and_only_with_one_free(client: TestClient) -> None:
    _writing_course(client)
    client.get("/api/account")
    client.put("/api/account/plan", json={"kind": "both", "writerStep": 0, "readerStep": 0})  # 3 shelves
    project_id = client.put("/api/training/enrolments/scenes").json()["progress"]["projects"]["scenes"]
    for i in range(3):
        client.post("/api/projects", json={"title": f"Mine {i}"})
    assert client.post(f"/api/projects/{project_id}/shelve").status_code == 403  # no shelf free
    client.put("/api/account/plan", json={"kind": "both", "writerStep": 1, "readerStep": 0})
    shelved = client.post(f"/api/projects/{project_id}/shelve")
    assert shelved.status_code == 200 and shelved.json()["shelved"] is True
    assert client.get("/api/account").json()["usage"]["projects"] == 4
    assert client.post(f"/api/projects/{project_id}/shelve").status_code == 200  # already on one


def test_a_gone_course_project_is_made_again_at_the_next_enrolment(client: TestClient) -> None:
    _writing_course(client)
    first = client.put("/api/training/enrolments/scenes").json()["progress"]["projects"]["scenes"]
    assert client.delete(f"/api/projects/{first}").status_code in (200, 204)
    again = client.put("/api/training/enrolments/scenes").json()["progress"]["projects"]["scenes"]
    assert again != first


def test_practice_is_checked_on_the_course_project_and_marked_done_when_met(client: TestClient) -> None:
    _writing_course(client, [_check("c1", "outline", "chapter", 2), _check("c2", "world", "character", 1, fields=["Goal"])])
    project_id = client.put("/api/training/enrolments/scenes").json()["progress"]["projects"]["scenes"]
    out = client.post("/api/training/practice/scenes").json()
    first = next(r for r in out["results"] if r["practiceId"] == "scenes-a1-pr")
    assert first == {"practiceId": "scenes-a1-pr", "met": False, "checks": [
        {"id": "c1", "have": 0, "need": 2, "met": False}, {"id": "c2", "have": 0, "need": 1, "met": False},
    ]}
    assert out["projectId"] == project_id and "scenes-a1-pr" not in out["state"]["progress"]["completed"]
    # two chapters and a character with a goal on the project
    outline = client.get(f"/api/projects/{project_id}").json()["outline"]
    book = outline["nodes"][0]["id"]
    outline["nodes"] += [{"id": f"ch{k}", "kind": "chapter", "parentId": book, "order": k, "title": title} for k, title in enumerate(("One", "Two"))]
    assert client.put(f"/api/projects/{project_id}/outline", json=outline).status_code == 200
    character = client.post(f"/api/projects/{project_id}/characters", json={"name": "Ada"}).json()
    profile = {**character["profile"], "goal": "To find the lamp"}
    assert client.put(f"/api/projects/{project_id}/characters/{character['id']}", json={**character, "profile": profile}).status_code == 200
    done = client.post("/api/training/practice/scenes").json()
    assert next(r for r in done["results"] if r["practiceId"] == "scenes-a1-pr")["met"] is True
    assert "scenes-a1-pr" in done["state"]["progress"]["completed"]


def test_a_reading_courses_practice_is_checked_on_its_books_notes_and_highlights(client: TestClient, app_data_root) -> None:
    content = _content(client)
    course = _course("close", "Close reading")
    course["modules"][0]["lessons"][0]["articles"][0]["practice"]["checks"] = [_check("c1", "reader", "highlight", 2, "Chapter 3")]
    content["courses"] = [course]
    next(c for c in content["curricula"] if c["id"] == "reader")["courseIds"] = ["close"]
    client.put("/api/training/content", json=_draft(content))
    client.put("/api/training/enrolments/close")
    assert client.put("/api/training/books/close", json={"bookId": "b1"}).json()["progress"]["books"] == {"close": "b1"}
    rf = reader_store.load_file(app_data_root)
    from datetime import datetime, timezone
    at = datetime(2026, 11, 2, tzinfo=timezone.utc)
    rf.notes = [
        Note(id="n1", bookId="b1", kind="highlight", chapter=3, at=at), Note(id="n2", bookId="b1", kind="highlight", chapter=3, at=at),
        Note(id="n3", bookId="b1", kind="highlight", chapter=4, at=at), Note(id="n4", bookId="b2", kind="highlight", chapter=3, at=at),
    ]
    reader_store._save(app_data_root, rf)
    out = client.post("/api/training/practice/close").json()
    assert out["bookId"] == "b1"
    assert out["results"][0]["checks"] == [{"id": "c1", "have": 2, "need": 2, "met": True}]
    assert "close-a1-pr" in out["state"]["progress"]["completed"]
    assert client.post("/api/training/practice/nope").status_code == 404


def _pf():
    """A project: a book with chapter "Three" holding two scenes, one with a moment of 120 words; plotline "Want" with a plotpoint placed on it."""
    from datetime import datetime, timezone

    from app.storage.schema import DraftChapter, DraftChapterMoment, OutlineTree, PlotTree, ProjectFile, ProjectIndex, RevisionSnapshot

    at = datetime(2026, 11, 2, tzinfo=timezone.utc)
    pf = ProjectFile(index=ProjectIndex(projectId="p", title="P", createdAt=at, updatedAt=at))
    pf.outline = OutlineTree(nodes=[
        {"id": "b", "kind": "book", "order": 0, "title": "P"},
        {"id": "c3", "kind": "chapter", "parentId": "b", "order": 0, "title": "Three"},
        {"id": "c4", "kind": "chapter", "parentId": "b", "order": 1, "title": "Four"},
        {"id": "s1", "kind": "scene", "parentId": "c3", "order": 0, "title": "S1"},
        {"id": "s2", "kind": "scene", "parentId": "c3", "order": 1, "title": "S2"},
        {"id": "s3", "kind": "scene", "parentId": "c4", "order": 0, "title": "S3"},
        {"id": "m1", "kind": "moment", "parentId": "s1", "order": 0, "title": "M1"},
        {"id": "m2", "kind": "moment", "parentId": "s3", "order": 0, "title": "M2"},
    ])
    pf.plot = PlotTree(nodes=[
        {"id": "cat", "kind": "category", "order": 0, "title": "Main"},
        {"id": "pl", "kind": "plotline", "parentId": "cat", "order": 0, "title": "Want", "keywords": ["want", "cost"]},
        {"id": "pp1", "kind": "plotpoint", "parentId": "pl", "order": 0, "title": "A", "assignedMomentId": "m1"},
        {"id": "pp2", "kind": "plotpoint", "parentId": "pl", "order": 1, "title": "B"},
    ])
    pf.drafts = {"c3": DraftChapter(chapterId="c3", updatedAt=at, moments={"m1": DraftChapterMoment(body="x", wordCount=120, updatedAt=at)}),
                 "c4": DraftChapter(chapterId="c4", updatedAt=at, moments={"m2": DraftChapterMoment(body="y", wordCount=30, updatedAt=at)})}
    pf.revisions = {"c3": [RevisionSnapshot(snapshotId="r1", chapterId="c3", createdAt=at), RevisionSnapshot(snapshotId="r2", chapterId="c3", createdAt=at, trigger="auto")]}
    return pf


def test_what_each_kind_of_check_counts_on_a_project() -> None:
    from app.storage.training_practice import count_in_project
    from app.storage.training_schema import PracticeCheck

    pf = _pf()
    count = lambda **c: count_in_project(pf, PracticeCheck(**{"id": "c", "count": 1, "within": "", "fields": [], **c}))  # noqa: E731
    assert count(area="outline", what="scene") == 3
    assert count(area="outline", what="scene", within="three") == 2  # under the node titled Three, whatever the capitals
    assert count(area="plot", what="plotpoint", within="Want") == 2
    assert count(area="plot", what="placed") == 1
    assert count(area="plot", what="keyword", fields=["Want"]) == 1
    assert count(area="plot", what="keyword", fields=["want", "stakes"]) == 0
    assert count(area="draft", what="words") == 150
    assert count(area="draft", what="words", within="Three") == 120
    assert count(area="draft", what="revision") == 1  # manual ones only
    assert count(area="draft", what="revision", within="Four") == 0
    assert count(area="world", what="character", fields=["Goal"]) == 0
