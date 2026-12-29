"""The Writer as a desk (D1): the desk's fields are in the file and unread by the bookcase, and a version 17 project is brought to the desk's
rules by an upgrade that nothing runs yet."""

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.storage import desk_rules, project_store as store
from app.storage.schema import (
    DESK_FILE_VERSION,
    PROJECT_FILE_VERSION,
    BookMatter,
    DraftMark,
    OutlineNode,
    PageSetup,
    PlotPlacement,
    PreviewFormat,
    ProjectFile,
    RevisionPass,
    StoppedAt,
)

NOW = "2026-01-01T00:00:00Z"


def _node(id_: str, kind: str, parent: str | None, order: int = 0, **extra) -> dict:
    return {"id": id_, "kind": kind, "parentId": parent, "order": order, "title": id_, **extra}


def _mark(id_: str, kind: str, **extra) -> dict:
    return {"id": id_, "kind": kind, "chapterId": "ch1", "momentId": "s1", "start": 2, "end": 9, "snippet": "counted", "createdAt": NOW, **extra}


OUTLINE = [
    _node("book", "book", None),
    _node("ch1", "chapter", "book", 0, status="outlined"),
    _node("s1", "scene", "ch1", 0, synopsis="She counts them twice."),
    _node("ch2", "chapter", "book", 1, status="idea"),
    _node("ch3", "chapter", "book", 2, status="revised"),
    _node("ch4", "chapter", "book", 3),
]
PLOT = [
    {"id": "cat", "kind": "category", "parentId": None, "order": 0, "title": "Main plots", "customFieldDefs": [{"id": "f1", "name": "Beats"}]},
    {"id": "sub", "kind": "subcategory", "parentId": "cat", "order": 0, "title": "The guild"},
    {"id": "clu", "kind": "cluster", "parentId": "sub", "order": 0, "title": "Clerks"},
    {"id": "line", "kind": "plotline", "parentId": "clu", "order": 0, "title": "The theft"},
    {
        "id": "p1", "kind": "plotpoint", "parentId": "line", "order": 0, "title": "The gap", "fieldId": "f1",
        "placements": [
            {"id": "a", "targetId": "s1", "awareness": "back"},
            {"id": "b", "targetId": "ch2", "awareness": "mid"},
            {"id": "c", "targetId": "ch3", "awareness": "off"},
            {"id": "d", "targetId": "ch4"},
        ],
    },
]
MARKS = [
    _mark("m-pin", "pin", plotpointId="p1"),
    _mark("m-note", "note", text="Is this the first time we see the coat?", resolvedAt=NOW),
    _mark("m-foot", "footnote", text="A slate is a tally of salt."),
    _mark("m-love", "reaction", value=3),
    _mark("m-hate", "reaction", value=-3),
    _mark("m-like", "reaction", value=1),
]
NOTES = [
    {"id": "n2", "title": "", "body": "Her mother's trade", "order": 1, "createdAt": NOW, "updatedAt": NOW, "became": ""},
    {"id": "n1", "title": "A room", "body": "Describe it by what is missing", "order": 0, "createdAt": NOW, "updatedAt": NOW, "became": "a plotpoint"},
]
FLAGS = [{"id": "f-old", "scope": "node", "type": "simplify", "note": "Two arrivals", "tree": "outline", "nodeId": "ch1", "createdAt": NOW}]


def _bookcase_project(storage_root: Path, **sections) -> tuple[str, Path]:
    """A project's file as the bookcase wrote it (version 17)."""
    pid = store.create_project(storage_root, "Tarrow").projectId
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["outline"]["nodes"] = OUTLINE
    raw["plot"]["nodes"] = raw["plot"]["nodes"] + PLOT
    raw["marks"] = MARKS
    raw["notes"] = NOTES
    raw["revisionFlags"] = FLAGS
    raw["schemaVersion"] = 17
    raw.update(sections)
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache_drop(storage_root, pid)
    return pid, path


def _copy(storage_root: Path, pid: str) -> ProjectFile:
    """The project as its file has it, before the store has brought it to the desk (the rules are run on it here, by hand)."""
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    return ProjectFile.model_validate(json.loads(path.read_text(encoding="utf-8")))


def test_a_bookcase_file_is_as_it_was_until_it_is_read(storage_root: Path) -> None:
    pid, _ = _bookcase_project(storage_root)
    pf = _copy(storage_root, pid)

    assert PROJECT_FILE_VERSION >= 18 and DESK_FILE_VERSION == 18
    by_id = {n.id: n for n in pf.outline.nodes}
    assert (by_id["ch1"].status, by_id["ch2"].status, by_id["ch3"].status, by_id["ch4"].status) == ("outlined", "idea", "revised", None)
    point = next(n for n in pf.plot.nodes if n.id == "p1")
    assert [p.awareness for p in point.placements] == ["back", "mid", "off", None]
    assert [(p.readerKnows, p.charactersKnow, p.knownBy) for p in point.placements] == [(None, None, [])] * 4
    assert [m.kind for m in pf.marks] == ["pin", "note", "footnote", "reaction", "reaction", "reaction"]
    assert [n.id for n in pf.notes] == ["n2", "n1"] and [f.id for f in pf.revisionFlags] == ["f-old"]
    assert not pf._desk_upgraded


def test_reading_a_bookcase_file_brings_it_to_the_desk_once_and_keeps_the_file_as_it_was(storage_root: Path) -> None:
    pid, path = _bookcase_project(storage_root)
    before = path.read_text(encoding="utf-8")

    pf = store.read_project(storage_root, pid, lambda pf: pf.model_copy(deep=True))
    by_id = {n.id: n for n in pf.outline.nodes}
    assert (by_id["ch1"].status, by_id["ch2"].status, by_id["ch3"].status) == ("sketched", "empty", "revised")
    assert "note" not in [m.kind for m in pf.marks] and pf.notes == []
    # The notes and the jottings are flags now, beside the one there was.
    assert "f-old" in [f.id for f in pf.revisionFlags] and len(pf.revisionFlags) == 4

    # Written back once at the current version, with the file as it was kept beside it.
    written = path.read_text(encoding="utf-8")
    assert json.loads(written)["schemaVersion"] == PROJECT_FILE_VERSION
    kept = path.with_name("project.json.v17.bak")
    assert kept.exists() and kept.read_text(encoding="utf-8") == before
    # A second reading changes nothing more.
    store._cache_drop(storage_root, pid)
    again = store.read_project(storage_root, pid, lambda pf: (len(pf.revisionFlags), len(pf.notes)))
    assert again == (4, 0) and path.read_text(encoding="utf-8") == written and kept.read_text(encoding="utf-8") == before


def test_the_plot_keeps_its_categories_subcategories_and_clusters(storage_root: Path) -> None:
    pid, _ = _bookcase_project(storage_root)
    pf = _copy(storage_root, pid)
    desk_rules.upgrade_project(pf)

    kinds = {n.id: (n.kind, n.parentId) for n in pf.plot.nodes}
    assert kinds["cat"] == ("category", None) and kinds["sub"] == ("subcategory", "cat")
    assert kinds["clu"] == ("cluster", "sub") and kinds["line"] == ("plotline", "clu") and kinds["p1"] == ("plotpoint", "line")


def test_the_upgrade_says_everything_in_the_desks_words(storage_root: Path) -> None:
    pid, _ = _bookcase_project(storage_root)
    pf = _copy(storage_root, pid)

    assert desk_rules.upgrade_project(pf) is True
    assert pf._desk_upgraded

    by_id = {n.id: n for n in pf.outline.nodes}
    assert (by_id["ch1"].status, by_id["ch2"].status, by_id["ch3"].status, by_id["ch4"].status) == ("sketched", "empty", "revised", None)
    assert by_id["s1"].synopsis == "She counts them twice."

    point = next(n for n in pf.plot.nodes if n.id == "p1")
    assert [(p.id, p.awareness, p.readerKnows, p.charactersKnow) for p in point.placements] == [
        ("a", None, True, False), ("b", None, False, True), ("c", None, False, False), ("d", None, None, None),
    ]

    marks = {m.id: m for m in pf.marks}
    assert set(marks) == {"m-pin", "m-foot", "m-love", "m-hate", "m-like"}
    assert (marks["m-love"].value, marks["m-hate"].value, marks["m-like"].value) == (2, -2, 1)

    flags = {f.id: f for f in pf.revisionFlags}
    assert list(flags) == ["f-old", "m-note", "n1", "n2"]  # the passage's note, then the jottings in their order
    note = flags["m-note"]
    assert (note.scope, note.type, note.note, note.chapterId, note.momentId, note.start, note.end, note.snippet) == (
        "passage", "review", "Is this the first time we see the coat?", "ch1", "s1", 2, 9, "counted")
    assert note.resolvedAt is not None
    jotting = flags["n1"]
    assert (jotting.scope, jotting.type, jotting.title, jotting.note, jotting.became) == ("project", "review", "A room", "Describe it by what is missing", "a plotpoint")
    assert flags["n2"].note == "Her mother's trade" and flags["n2"].resolvedAt is None
    assert pf.notes == []


def test_the_upgrade_can_be_run_again_and_leaves_a_desk_file_alone(storage_root: Path) -> None:
    pid, _ = _bookcase_project(storage_root)
    pf = _copy(storage_root, pid)
    desk_rules.upgrade_project(pf)
    once = pf.model_dump(mode="json")

    assert desk_rules.upgrade_project(pf) is False  # still an old file by its number, with nothing left to change
    assert pf.model_dump(mode="json") == once

    pf.schemaVersion = DESK_FILE_VERSION
    pf.outline.nodes[1].status = "idea"
    pf._desk_upgraded = False
    assert desk_rules.upgrade_project(pf) is False
    assert pf.outline.nodes[1].status == "idea" and not pf._desk_upgraded


def test_a_note_whose_id_a_flag_already_has_is_kept_under_its_own(storage_root: Path) -> None:
    clash = [{"id": "m-note", "scope": "project", "type": "add", "note": "A flag that was here first", "createdAt": NOW}]
    pid, _ = _bookcase_project(storage_root, revisionFlags=clash)
    pf = _copy(storage_root, pid)

    assert desk_rules.upgrade_project(pf) is True
    flags = {f.id: f for f in pf.revisionFlags}
    assert list(flags) == ["m-note", "m-note-2", "n1", "n2"]
    assert flags["m-note"].note == "A flag that was here first"
    assert flags["m-note-2"].note == "Is this the first time we see the coat?"


def test_what_is_said_outright_is_kept_over_the_old_awareness() -> None:
    assert desk_rules.knows("back") == (True, False)
    assert desk_rules.knows(None) == (True, True)
    assert desk_rules.knows("off", reader=True) == (True, False)
    assert desk_rules.knows("front", characters=False) == (True, False)
    assert [desk_rules.reaction(v) for v in (-3, -2, -1, 1, 2, 3)] == [-2, -2, -1, 1, 2, 2]
    assert [desk_rules.unit_status(s) for s in ("idea", "outlined", "drafted", "revised", "done", None)] == ["empty", "sketched", "drafted", "revised", "done", None]


def test_a_project_that_cannot_read_its_outline_is_left_for_later(storage_root: Path) -> None:
    pid, _ = _bookcase_project(storage_root)
    pf = _copy(storage_root, pid)
    pf._unreadable["outline"] = ({"nodes": "broken"}, pf.outline)

    assert desk_rules.upgrade_project(pf) is False
    assert not pf._desk_upgraded and [n.id for n in pf.notes] == ["n2", "n1"]


def test_the_desks_memory_of_a_project_is_kept_in_its_file(storage_root: Path) -> None:
    pid = store.create_project(storage_root, "Tarrow").projectId
    assert store.read_project(storage_root, pid, lambda pf: (pf.desk.stoppedAt, pf.desk.next)) == (None, "")

    def stop(pf: ProjectFile) -> None:
        pf.desk.stoppedAt = StoppedAt(nodeId="s1", offset=412)
        pf.desk.next = "The Factor finds the seal is missing"

    store.mutate(storage_root, pid, stop)
    store._cache_drop(storage_root, pid)
    stopped, nxt = store.read_project(storage_root, pid, lambda pf: (pf.desk.stoppedAt, pf.desk.next))
    assert (stopped.nodeId, stopped.offset, nxt) == ("s1", 412, "The Factor finds the seal is missing")
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    assert json.loads(path.read_text(encoding="utf-8"))["schemaVersion"] == PROJECT_FILE_VERSION


def test_a_desk_section_that_cannot_be_read_does_not_stop_the_project(storage_root: Path) -> None:
    pid = store.create_project(storage_root, "Tarrow").projectId
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["desk"] = {"stoppedAt": {"offset": -4}}
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache_drop(storage_root, pid)

    assert store.load_index(storage_root, pid).title == "Tarrow"


def test_the_desks_fields_take_what_they_should_and_refuse_the_rest() -> None:
    node = OutlineNode(id="s", kind="scene", order=0, title="The letter", status="sketched", loose=True)
    assert (node.status, node.loose) == ("sketched", True)
    assert OutlineNode(id="c", kind="chapter", order=0, title="One", status="outlined").status == "outlined"
    with pytest.raises(ValidationError):
        OutlineNode(id="c", kind="chapter", order=0, title="One", status="finished")

    placement = PlotPlacement(id="a", targetId="s", readerKnows=False, charactersKnow=True, knownBy=["mara"])
    assert (placement.readerKnows, placement.charactersKnow, placement.knownBy, placement.awareness) == (False, True, ["mara"], None)

    for kind in ("placeholder", "setup", "payoff"):
        mark = DraftMark(id="m", kind=kind, chapterId="c", momentId="s", start=0, end=4, pairId="other")
        assert (mark.kind, mark.pairId) == (kind, "other")
    with pytest.raises(ValidationError):
        DraftMark(id="m", kind="doodle", chapterId="c", momentId="s")

    a_pass = RevisionPass(id="p", name="Mara's voice", start="2026-01-01", kinds=["review", "change"], phases=["draft"], plotIds=["mara"], doneIds=["s1", "s2"])
    assert (a_pass.phases, a_pass.plotIds, a_pass.doneIds) == (["draft"], ["mara"], ["s1", "s2"])
    with pytest.raises(ValidationError):
        RevisionPass(id="p", start="2026-01-01", phases=["proof"])

    fmt = PreviewFormat(page=PageSetup(size="6x9", marginInside=0.75, runningLeft="author"), matter=BookMatter(titlePage=True, dedication=True, dedicationText="For J."))
    assert (fmt.page.size, fmt.page.chapterSink, fmt.page.pageNumber, fmt.matter.dedicationText) == ("6x9", "third", "foot-centre", "For J.")
    assert PreviewFormat().page is None and PreviewFormat().matter is None
    with pytest.raises(ValidationError):
        PageSetup(marginInside=9)
    with pytest.raises(ValidationError):
        PageSetup(size="tabloid")
