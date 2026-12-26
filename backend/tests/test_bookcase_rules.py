"""The Writer as a bookcase (B1): a version 11 project brought to it, word for word; its marks, notes, checklists and word goals."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import bookcase_rules, export_content, project_store as store
from app.storage.schema import PROJECT_FILE_VERSION, OutlineNode, Planner, ProjectFile
from app.storage.word_goals import book_goal


def _node(id_: str, kind: str, parent: str | None, order: int = 0, **extra) -> dict:
    return {"id": id_, "kind": kind, "parentId": parent, "order": order, "title": id_, **extra}


def _point(id_: str, line: str, placements: list[dict], **extra) -> dict:
    return {"id": id_, "kind": "plotpoint", "parentId": line, "order": 0, "title": id_, "fieldId": "f1", "placements": placements, **extra}


OUTLINE = [
    _node("book", "book", None, plotlineIds=["line"], previewFormat={"fontSize": 20, "paragraphIndentSpaces": 4}),
    _node("arc", "arc", "book"),
    _node("ch1", "chapter", "arc", 0, synopsis="The ferry comes in."),
    _node("act", "act", "ch1"),
    _node("s1", "scene", "act", 0, title="", action="Mara counts the slates.", location="The Wharf"),
    _node("m1", "moment", "s1", 0, title="Slates", synopsis="She counts them twice.", draftRef="m1"),
    _node("m2", "moment", "s1", 1, draftRef="m2"),
    _node("s2", "scene", "act", 1, title="The stair", action="It is long. " * 12, location="Nowhere in particular"),
    # A chapter with nothing but its free draft, one with a free draft beside its outline.
    _node("ch2", "chapter", "arc", 1), _node("ch2-free", "moment", "ch2", freeDraft=True, draftRef="ch2-free"),
    _node("ch3", "chapter", "book", 5), _node("s3", "scene", "ch3"), _node("ch3-free", "moment", "ch3", 1, freeDraft=True, draftRef="ch3-free"),
]
PLOT = [
    {"id": "places", "kind": "category", "parentId": None, "order": 0, "title": "Places", "element": "setting"},
    {"id": "wharf", "kind": "plotline", "parentId": "places", "order": 0, "title": "the wharf"},
    {"id": "cat", "kind": "category", "parentId": None, "order": 1, "title": "Main plots", "customFieldDefs": [{"id": "f1", "name": "Beats"}]},
    {"id": "line", "kind": "plotline", "parentId": "cat", "order": 0, "title": "The theft"},
    {"id": "other", "kind": "plotline", "parentId": "cat", "order": 1, "title": "Mara and Idris"},
    _point("p1", "line", [{"id": "a", "targetId": "m1", "paragraphIndex": 1, "sentenceIndex": 1, "awareness": "back"}, {"id": "b", "targetId": "ch2-free"}]),
    # on a scene with moments in it, on its first moment too: one place
    _point("p2", "other", [{"id": "c", "targetId": "s1"}, {"id": "d", "targetId": "m1"}, {"id": "e", "targetId": "s3"}]),
    _point("p3", "other", [{"id": "g", "targetId": "gone"}]),
]
M1 = "Mara counted the slates.\n\nThere were eleven. Then the gap."
DRAFTS = {
    "ch1": {"m1": M1, "m2": "She waited."},
    "ch2": {"ch2-free": "The whole of chapter two. It is free."},
    "ch3": {"ch3-free": "Loose words."},
}
PLANNER = {
    "phases": [{"id": "ph", "title": "Drafting", "start": "2026-01-01", "end": "2026-02-01"}],
    "milestones": [
        {"id": "mi", "title": "Act one done", "result": "A clean first act", "date": "2026-01-20", "phaseId": "ph", "done": True, "doneOn": "2026-01-19"},
        {"id": "mj", "title": "Half way", "phaseId": None, "order": 1},
    ],
    "items": [{"id": "it", "label": "Read it aloud", "milestoneId": "mi"}, {"id": "st1", "label": "Mine"}],
    "processes": [{"id": "pr", "title": "Revise a chapter", "phaseIds": ["ph"], "groups": [{"id": "g", "ordered": True, "steps": [{"id": "st1", "label": "Read"}, {"id": "st2", "label": "Cut", "estimateMinutes": 20}]}]}],
    "exercises": [{"id": "ex", "title": "A room", "description": "Describe a room by what is missing", "durationMinutes": 10, "perWeek": 2, "timesDone": 3, "lastDone": "2026-01-05"}],
}


def _drafts() -> dict:
    now = "2026-01-01T00:00:00Z"
    return {
        ch: {"chapterId": ch, "updatedAt": now, "moments": {m: {"body": b, "wordCount": len(b.split()), "updatedAt": now} for m, b in moments.items()}}
        for ch, moments in DRAFTS.items()
    }


def _old_project(storage_root: Path, version: int = 11, **sections) -> tuple[str, Path]:
    """A project's file as the Writer before the bookcase wrote it."""
    pid = store.create_project(storage_root, "Old").projectId
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = version
    raw["outline"]["nodes"] = OUTLINE
    raw["plot"]["nodes"] = PLOT
    raw["drafts"] = _drafts()
    raw["planner"] = PLANNER
    raw["index"]["manifest"]["draftMoments"] = [m for moments in DRAFTS.values() for m in moments]
    raw.update(sections)
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache_drop(storage_root, pid)
    return pid, path


def _read(storage_root: Path, pid: str) -> ProjectFile:
    return store.read_project(storage_root, pid, lambda pf: pf)


def test_a_project_keeps_every_word_and_node_and_the_file_it_was(storage_root: Path) -> None:
    pid, path = _old_project(storage_root)
    old = path.read_text(encoding="utf-8")
    pf = _read(storage_root, pid)

    assert {ch: {m: d.body for m, d in c.moments.items()} for ch, c in pf.drafts.items()} == DRAFTS
    assert {(n.id, n.kind, n.parentId) for n in pf.outline.nodes} == {(n["id"], n["kind"], n["parentId"]) for n in OUTLINE}
    assert {n["id"] for n in PLOT} <= {n.id for n in pf.plot.nodes}
    # Every word said of a scene or a moment is still said somewhere in the outline.
    said = "\n".join(f"{n.title}\n{n.synopsis}" for n in pf.outline.nodes)
    for node in OUTLINE:
        for key in ("synopsis", "action"):
            assert node.get(key, "").strip() in said

    stored = json.loads(path.read_text(encoding="utf-8"))
    assert stored["schemaVersion"] == PROJECT_FILE_VERSION
    assert path.with_name("project.json.v11.bak").read_text(encoding="utf-8") == old

    # Read again, and brought up again by hand: nothing more changes.
    store._cache_drop(storage_root, pid)
    again = _read(storage_root, pid)
    assert again.model_dump(mode="json") == pf.model_dump(mode="json")
    again.schemaVersion = 11
    bookcase_rules.upgrade_project(again)
    again.schemaVersion = pf.schemaVersion
    assert again.model_dump(mode="json") == pf.model_dump(mode="json")


def test_the_words_of_a_text_are_counted_as_they_are_now(storage_root: Path) -> None:
    drafts = _drafts()
    body = "# The quay\n\nShe waited.\n\n***\n\nNobody \u2014 nobody at all \u2014 came."
    drafts["ch1"]["moments"]["m2"] = {"body": body, "wordCount": len(body.split()), "updatedAt": "2026-01-01T00:00:00Z"}
    pid, _ = _old_project(storage_root, drafts=drafts)
    text = _read(storage_root, pid).drafts["ch1"].moments["m2"]
    assert (text.body, len(body.split()), text.wordCount) == (body, 13, 9)


def test_scenes_and_moments_have_titles_only_and_places_are_linked(storage_root: Path) -> None:
    pid, _ = _old_project(storage_root)
    nodes = {n.id: n for n in _read(storage_root, pid).outline.nodes}
    assert nodes["s1"].title == "Mara counts the slates."
    assert all(not nodes[i].action and not nodes[i].synopsis for i in ("s1", "m1", "m2", "s2", "s3"))
    assert nodes["act"].synopsis.startswith("Slates: She counts them twice.\n\nThe stair: It is long.")
    assert nodes["ch1"].synopsis == "The ferry comes in."
    assert (nodes["s1"].placeIds, nodes["s1"].location) == (["wharf"], "")
    # A name no place has becomes a place of its own (Setting as a tree of places, ST3: Places to sort goes).
    place = next(n for n in _read(storage_root, pid).plot.nodes if n.id in nodes["s2"].placeIds)
    assert (place.kind, place.title, place.parentId, nodes["s2"].location) == ("place", "Nowhere in particular", None, "")


def test_placements_are_on_chapters_and_lowest_levels_and_pins_are_marks(storage_root: Path) -> None:
    pid, _ = _old_project(storage_root)
    pf = _read(storage_root, pid)
    points = {n.id: [(p.targetId, p.awareness, p.paragraphIndex, p.sentenceIndex) for p in n.placements] for n in pf.plot.nodes if n.kind == "plotpoint"}
    # (Who knows of it is said in the desk's words since version 18: "back" was the reader alone.)
    assert points["p1"] == [("m1", None, None, None), ("ch2", None, None, None)]
    first = next(n for n in pf.plot.nodes if n.id == "p1").placements[0]
    assert (first.readerKnows, first.charactersKnow) == (True, False)
    assert points["p2"] == [("m1", None, None, None), ("s3", None, None, None)]
    assert points["p3"] == [("gone", None, None, None)]
    pin = next(m for m in pf.marks if m.kind == "pin")
    assert (pin.plotpointId, pin.chapterId, pin.momentId, M1[pin.start:pin.end], pin.snippet) == ("p1", "ch1", "m1", "Then the gap.", "Then the gap.")
    # The plotline that does not come down from the book is the chapter's own now.
    nodes = {n.id: n for n in pf.outline.nodes}
    assert nodes["ch1"].plotlineIds == ["other"] and nodes["ch2"].plotlineIds == [] and nodes["ch3"].plotlineIds == ["other"]


def test_the_cast_and_the_items_of_a_scene_are_plotpoints(storage_root: Path) -> None:
    pid, _ = _old_project(
        storage_root,
        characters={"c1": {"id": "c1", "name": "Mara", "appearances": ["s1", "ch2", "ch2", "nowhere"]}, "c2": {"id": "c2", "name": "Idris"}},
        items={"i1": {"id": "i1", "name": "The key", "holdings": [{"id": "h1", "holders": [], "at": ""}, {"id": "h2", "holders": ["char:c1"], "at": "s3"}]}},
    )
    nodes = _read(storage_root, pid).plot.nodes
    lines = {n.characterId or n.itemId: n for n in nodes if n.characterId or n.itemId}
    here = {n.parentId: [p.targetId for p in n.placements] for n in nodes if n.title == "Appears here"}
    assert here == {lines["c1"].id: ["m1", "ch2"], lines["i1"].id: ["s3"]}
    point = next(n for n in nodes if n.parentId == lines["c1"].id)
    assert point.fieldId in {d.id for d in lines["c1"].customFieldDefs}


def test_the_plan_is_checklists(storage_root: Path) -> None:
    pid, _ = _old_project(storage_root)
    planner = _read(storage_root, pid).planner
    assert not planner.milestones and not planner.processes and not planner.exercises
    lists = {c.id: c for c in planner.checklists}
    assert [(c.name, c.reusable, c.ordered, c.phaseId) for c in planner.checklists] == [
        ("Drafting", False, False, "ph"), ("Milestones", False, False, None), ("Revise a chapter", True, True, "ph"), ("Writing exercises", False, False, None)]
    by_list: dict[str | None, list] = {}
    for item in planner.items:
        by_list.setdefault(lists[item.listId].name if item.listId else None, []).append(item)
    assert [(i.label, i.dueDate, i.doneOn, i.notes) for i in by_list["Drafting"]] == [("Read it aloud", None, None, ""), ("Act one done", "2026-01-20", "2026-01-19", "A clean first act")]
    assert [i.label for i in by_list[None]] == ["Mine"]
    assert [(i.label, i.estimateMinutes) for i in by_list["Revise a chapter"]] == [("Read", None), ("Cut", 20)]
    exercise = by_list["Writing exercises"][0]
    assert (exercise.label, exercise.exercise, exercise.estimateMinutes, exercise.perWeek, exercise.timesDone, exercise.lastDone) == ("A room", True, 10, 2, 3, "2026-01-05")
    assert len({i.id for i in planner.items}) == len(planner.items)


def test_footnotes_become_marks_and_are_exported_where_they_were(storage_root: Path) -> None:
    footnotes = [
        {"id": "n1", "paragraph": 1, "sentence": 0, "title": "Eleven", "text": "The top row is laid last."},
        {"id": "n2", "paragraph": 2, "sentence": 0, "title": "Hidden", "text": "", "published": False},
        {"id": "n3", "paragraph": 9, "sentence": 0, "title": "Nowhere", "text": ""},
    ]
    flags = [{"id": "x", "paragraph": 0, "sentence": 0, "flagKey": "k"}]
    pid, _ = _old_project(storage_root, chapterNotes={"ch1": {"footnotes": footnotes, "flags": flags}})
    pf = _read(storage_root, pid)
    marks = {m.id: m for m in pf.marks if m.kind == "footnote"}
    assert (marks["fn_n1"].snippet, marks["fn_n1"].text, marks["fn_n1"].published) == ("There were eleven.", "Eleven. The top row is laid last.", True)
    assert (marks["fn_n2"].momentId, marks["fn_n2"].published) == ("m2", False)
    assert [f.id for f in pf.chapterNotes["ch1"].footnotes] == ["n3"] and len(pf.chapterNotes["ch1"].flags) == 1
    chapter = export_content.collect(storage_root, pid, "chapter", "ch1").books[0].chapters[0]
    assert [(f.number, f.title, f.text) for f in chapter.footnotes] == [(1, "", "Eleven. The top row is laid last.")]
    assert chapter.paragraphs[1].sentences[0] == ("There were eleven. ", [1])


def test_the_project_takes_its_first_books_formatting_and_a_new_one_has_no_book(storage_root: Path) -> None:
    pid, _ = _old_project(storage_root)
    fmt = _read(storage_root, pid).index.settings.draftFormat
    assert fmt is not None and (fmt.fontSize, fmt.paragraphIndentSpaces) == (20, 4)
    new = _read(storage_root, store.create_project(storage_root, "New").projectId)
    assert new.outline.nodes == [] and new.index.settings.outlineLevels == ["book", "chapter"] and new.schemaVersion == PROJECT_FILE_VERSION


def test_a_project_with_no_formatting_is_printed_as_its_page_looks(client: TestClient, storage_root: Path) -> None:
    pid = store.create_project(storage_root, "Plain").projectId
    client.put(f"/api/projects/{pid}/outline", json={"nodes": [_node("b", "book", None), _node("c", "chapter", "b")]})
    look = lambda: export_content.collect(storage_root, pid, "book", "b").books[0].format  # noqa: E731
    assert (look().textAlign, look().paragraphIndentSpaces) == ("left", 6)
    client.patch(f"/api/projects/{pid}", json={"draftFormat": {"textAlign": "justify", "paragraphIndentSpaces": 2}})
    assert (look().textAlign, look().paragraphIndentSpaces) == ("justify", 2)


def test_a_file_that_is_damaged_is_not_brought_up(storage_root: Path) -> None:
    pid, _ = _old_project(storage_root, plot={"nodes": "not a list"})
    pf, errors = store._load_project_file(storage_root, pid)
    assert "plot" in errors and not pf.planner.checklists and pf.planner.milestones


def test_plotlines_come_down_until_they_are_switched_off() -> None:
    nodes = [OutlineNode.model_validate(n) for n in (
        _node("b", "book", None, plotlineIds=["x", "y"]), _node("a", "arc", "b", plotlineIds=["z"], plotlineOffIds=["x"]), _node("c", "chapter", "a", plotlineIds=["x"], plotlineOffIds=["y"]))]
    outline = bookcase_rules.Outline(nodes)
    assert [bookcase_rules.relevant_plotlines(outline, n) for n in nodes] == [["x", "y"], ["y", "z"], ["z", "x"]]


def test_a_books_goal_is_its_chapters_sum_once_each_has_one() -> None:
    def book(goal: int | None, count: int | None) -> OutlineNode:
        return OutlineNode.model_validate(_node("b", "book", None, wordCountGoal=goal, chapterCountTarget=count))

    def chapters(*goals: int | None) -> list[OutlineNode]:
        return [OutlineNode.model_validate(_node(f"c{i}", "chapter", "b", i, wordCountGoal=g)) for i, g in enumerate(goals)]

    assert book_goal(book(9000, 3), chapters(1000, None, 2000)) == 9000
    assert book_goal(book(9000, 3), chapters(1000, 4000, 2000)) == 7000
    assert book_goal(book(9000, 4), chapters(1000, 4000, 2000)) == 9000  # a planned chapter has none yet
    assert book_goal(book(9000, 1), chapters(1000, 4000)) == 5000  # more chapters than planned
    assert book_goal(book(None, None), []) == 0


def test_marks_follow_their_text(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Marks"}).json()["projectId"]
    base = f"/api/projects/{pid}"
    client.put(f"{base}/outline", json={"nodes": [_node("book", "book", None), _node("ch", "chapter", "book"), _node("m", "moment", "ch")]})
    client.put(f"{base}/plot", json={"nodes": [{"id": "l", "kind": "plotline", "parentId": None, "order": 0, "title": "L"}, {"id": "p", "kind": "plotpoint", "parentId": "l", "order": 0, "title": "P"}]})
    put = lambda body: client.put(f"{base}/draft/chapter/ch/moment/m", json={"outlineNodeId": "m", "body": body})  # noqa: E731
    put("One slate. Two slates.")
    at = {"chapterId": "ch", "momentId": "m", "start": 11, "end": 22}

    pin = client.post(f"{base}/marks", json={"kind": "pin", "plotpointId": "p", **at}).json()
    assert pin["snippet"] == "Two slates."
    # The same pin again takes the first one's place; what is not whole is refused.
    pin = client.post(f"{base}/marks", json={"kind": "pin", "plotpointId": "p", **at}).json()
    client.post(f"{base}/marks", json={"kind": "reaction", "value": 2, **at})
    note = client.post(f"{base}/marks", json={"kind": "note", "text": "Which two?", **at}).json()
    for wrong, status in (({"kind": "pin"}, 422), ({"kind": "pin", "plotpointId": "no"}, 404), ({"kind": "note", "text": " "}, 422), ({"kind": "reaction"}, 422), ({"kind": "note", "text": "x", "end": 99}, 422), ({"kind": "note", "text": "x", "start": 22}, 422)):
        assert client.post(f"{base}/marks", json={**at, **wrong}).status_code == status
    assert len(client.get(f"{base}/marks").json()) == 3

    put("Zero. One slate. Two slates.")
    assert {(m["start"], m["end"], m["stale"]) for m in client.get(f"{base}/marks").json()} == {(17, 28, False)}
    put("Zero. One slate.")
    assert all(m["stale"] for m in client.get(f"{base}/marks").json())
    put("Two slates. Zero.")
    assert {(m["start"], m["stale"]) for m in client.get(f"{base}/marks").json()} == {(0, False)}

    done = client.patch(f"{base}/marks/{note['id']}", json={"resolved": True, "text": "Two."}).json()
    assert done["resolvedAt"] and done["text"] == "Two."
    put("Zero. Two slates.")
    assert client.patch(f"{base}/marks/{note['id']}", json={"resolved": False}).json()["start"] == 6  # back on its text
    assert client.delete(f"{base}/marks/{pin['id']}").status_code == 204
    assert client.delete(f"{base}/marks/{pin['id']}").status_code == 404
    assert len(client.get(f"{base}/marks").json()) == 2


def test_notes_are_kept_in_their_order(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Notes"}).json()["projectId"]
    url = f"/api/projects/{pid}/notes"
    assert client.get(url).json() == {"notes": []}
    sent = client.put(url, json={"notes": [{"id": "b", "title": "Second thoughts"}, {"id": "a", "body": "First"}]})
    assert sent.status_code == 200
    assert [(n["id"], n["order"]) for n in client.get(url).json()["notes"]] == [("b", 0), ("a", 1)]
    assert client.put(url, json={"notes": [{"id": "a"}, {"id": "a"}]}).status_code == 422


def test_settings_take_the_drafts_formatting(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Settings"}).json()["projectId"]
    saved = client.patch(f"/api/projects/{pid}", json={"draftFormat": {"paragraphIndentSpaces": 6}, "smartTyping": False}).json()["settings"]
    assert saved["draftFormat"]["paragraphIndentSpaces"] == 6 and saved["smartTyping"] is False and saved["spelling"] is True


def test_the_plan_takes_checklists(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Lists"}).json()["projectId"]
    planner = client.get(f"/api/projects/{pid}/planner").json()
    planner["checklists"] = [{"id": "l", "name": "This week"}]
    planner["items"] = [{"id": "i", "label": "Draft", "listId": "l", "order": 0}]
    assert client.put(f"/api/projects/{pid}/planner", json=planner).status_code == 200
    assert Planner.model_validate(client.get(f"/api/projects/{pid}/planner").json()).items[0].listId == "l"
    planner["checklists"] *= 2
    assert client.put(f"/api/projects/{pid}/planner", json=planner).status_code == 422
