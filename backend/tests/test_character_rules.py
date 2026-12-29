"""The character's sheet (R3): the Character element's built-in areas, a plotpoint's trait, a form's changes, a relationship kept on both
characters, and a version 18 project brought to version 19 (its old texts as plotpoints of their areas, nothing cut)."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import character_areas as areas
from app.storage import character_rules as rules
from app.storage import project_store as store
from app.storage.plot_elements import sync_element_nodes
from app.storage.schema import PROJECT_FILE_VERSION, SHEET_FILE_VERSION, CharacterDoc, CharacterState, PlotCustomFieldDef, PlotNode, ProjectSettings

LONG = ("She grew up on the quay at Harrow, the third child of a chandler. " * 6).strip() + "\n\nAt fourteen she ran. Nobody followed."


def _char(cid: str, name: str, order: int = 0, **extra) -> dict:
    return {"id": cid, "name": name, "order": order, **extra}


ADA = _char(
    "chr_ada", "Ada Marsh",
    profile={
        "role": "Navigator", "age": "29", "aliases": "Marsh, the navigator; Red", "summary": "A navigator who trusts her own reckoning too far.",
        "goal": "To be the first to chart the northern passage.", "background": LONG, "hair": "Auburn, always tied back", "voice": "Low",
        "fields": [{"id": "f1", "label": "Superstitions", "value": "Never whistles on deck."}],
    },
    possessions=[{"id": "p1", "name": "Brass sextant", "description": "Her mother's."}],
    arc=[{"id": "a1", "name": "Learns to ask", "note": "She lets Bram check her figures.", "at": "ch2"}],
    events=[{"id": "e1", "when": "Year 1188", "title": "Born at Harrow", "note": ""}],
    relationships=[{"id": "r1", "targetId": "chr_sela", "kind": "family", "family": "parent", "label": "mother", "description": "Never forgave her."}],
    states=[{"id": "s1", "at": "ch2", "mood": "wary", "creatorLook": {"parts": {"hair": ["hair.crop"]}}}],
)
SELA = _char("chr_sela", "Sela Marsh", 1)
BRAM = _char("chr_bram", "Bram Quill", 2, relationships=[{"id": "r1", "targetId": "chr_ada", "kind": "ally", "label": "navigator"}])
OUTLINE = [
    {"id": "book", "kind": "book", "parentId": None, "order": 0, "title": "Book"},
    {"id": "ch1", "kind": "chapter", "parentId": "book", "order": 0, "title": "One"},
    {"id": "ch2", "kind": "chapter", "parentId": "book", "order": 1, "title": "Two"},
]


def _old_project(storage_root: Path) -> tuple[str, Path]:
    """A project's file as version 18 wrote it."""
    pid = store.create_project(storage_root, "Tarrow").projectId
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["outline"]["nodes"] = OUTLINE
    raw["characters"] = {c["id"]: c for c in (ADA, SELA, BRAM)}
    raw["schemaVersion"] = 18
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache_drop(storage_root, pid)
    return pid, path


def _points(pf, cid: str, area: str) -> list[PlotNode]:
    line = next(n for n in pf.plot.nodes if n.characterId == cid)
    return sorted((n for n in pf.plot.nodes if n.kind == "plotpoint" and n.parentId == line.id and n.fieldId == areas.field_id(area)), key=lambda n: n.order)


def test_the_character_element_has_the_built_in_areas_first_and_locked() -> None:
    nodes, _ = sync_element_nodes([])
    el = next(n for n in nodes if n.id == areas.CHARACTER_NODE_ID)
    assert [s.name for s in el.customFieldSets] == [name for _, name in areas.SETS] and all(s.locked for s in el.customFieldSets)
    assert [d.id for d in el.customFieldDefs] == [areas.field_id(a.id) for a in areas.AREAS] and all(d.locked for d in el.customFieldDefs)
    by = {d.id: d for d in el.customFieldDefs}
    # A look's area says which part of a look it is; an area of words says nothing.
    assert by[areas.field_id("eyes")].shows == "eyes" and by[areas.field_id("role")].shows is None
    assert "shows" not in by[areas.field_id("role")].model_dump() and by[areas.field_id("eyes")].model_dump()["shows"] == "eyes"
    # The writer's own field stays, after them; a second pass changes nothing.
    mine = el.model_copy(update={"customFieldDefs": [*el.customFieldDefs, PlotCustomFieldDef(id="mine", name="Superstitions")]})
    again, changed = sync_element_nodes([mine if n.id == el.id else n for n in nodes], admin={})
    assert not changed and next(n for n in again if n.id == el.id).customFieldDefs[-1].id == "mine"
    # Every area's id is its name's slug, so a field of the admin's card with a built-in area's name is that area.
    assert all(a.id == rules._slug(a.name) for a in areas.AREAS) and all(s == rules._slug(n) for s, n in areas.SETS)
    assert {a.hold for a in areas.AREAS} == {"on", "here"} and {a.id for a in areas.AREAS if a.hold == "here"} == {
        "hairstyle", "facial-hair", "top", "bottoms", "dress", "outerwear", "shoes", "accessories", "stance", "emotion"}


def test_a_plotpoint_keeps_its_trait_and_nothing_else_has_one() -> None:
    point = PlotNode(id="p", kind="plotpoint", order=0, title="Green eyes", trait={"form": "s1", "made": True, "stated": ["colour", "colour", 3], "lock": True, "holds": "here"})
    assert (point.trait.form, point.trait.made, point.trait.stated, point.trait.lock, point.trait.holds) == ("s1", True, ["colour"], True, "here")
    assert PlotNode(id="l", kind="plotline", order=0, title="Ada", trait={"form": "s1"}).trait is None
    # One that cannot be read is dropped; the plotpoint stays.
    assert PlotNode(id="p", kind="plotpoint", order=0, title="x", trait="nonsense").trait is None
    assert PlotNode(id="p", kind="plotpoint", order=0, title="x", trait={"holds": "forever"}).trait.holds is None


def test_a_form_keeps_its_name_and_its_changes_by_area() -> None:
    form = CharacterState(id="s1", name="After the wreck", outside=True, changes={
        "hairstyle": {"parts": {"hair": ["hair.crop"]}, "junk": 1}, "stance": {"pose": "sitting"}, "emotion": {"emotion": None, "expression": "neutral"}, "bad": 3, "": {}})
    assert form.name == "After the wreck" and form.outside
    assert form.changes == {"hairstyle": {"parts": {"hair": ["hair.crop"]}}, "stance": {"pose": "sitting"}, "emotion": {"emotion": None, "expression": "neutral"}}
    # A form from before still holds its whole look.
    assert CharacterState(id="s2", creatorLook={"parts": {"hair": ["hair.bob"]}}).creatorLook.parts == {"hair": ["hair.bob"]}
    doc = CharacterDoc(id="c", born={"system": "std", "values": {"year": 1188}})
    assert doc.born.values == {"year": 1188} and CharacterDoc(id="c", born="1188").born is None
    assert ProjectSettings(characterAreasOff=["a", "a", 3, "b"]).characterAreasOff == ["a", "b"]


def test_a_text_becomes_plotpoints_with_nothing_cut() -> None:
    assert areas.as_points("Navigator") == [("Navigator", "")]
    assert areas.as_points("  ") == []
    points = areas.as_points(LONG)
    assert len(points) > 2 and all(len(t) <= areas.TITLE_MAX and len(b) <= areas.BODY_MAX for t, b in points)
    # Every word is still there, in order.
    assert " ".join(b or t for t, b in points).split() == LONG.split()
    # A paragraph is a plotpoint of its own.
    assert points[-1] == ("At fourteen she ran. Nobody followed.", "")
    # A name leads its text; one too long for a title leads the body instead.
    assert rules.points_of("Brass sextant", "Her mother's.") == [("Brass sextant", "Her mother's.")]
    name = "The ceremonial brass sextant of the Harrow pilots' guild, engraved"
    lead = rules.points_of(name, "Hers.")
    assert " ".join(b or t for t, b in lead).split() == f"{name} Hers.".split() and all(len(t) <= areas.TITLE_MAX for t, _ in lead)
    # One word longer than a plotpoint holds is cut where it must be, and kept.
    assert "".join(areas.pieces("x" * 600)) == "x" * 600
    assert rules.names_of("Marsh, the navigator; Red / @Ada or Marsh") == ["Marsh", "the navigator", "Red", "Ada"]


def test_a_relationship_is_kept_on_both_characters() -> None:
    cast = {c["id"]: CharacterDoc.model_validate(c) for c in (ADA, SELA, BRAM)}
    ada, sela, bram = cast["chr_ada"], cast["chr_sela"], cast["chr_bram"]
    assert rules.mirror(cast, ada) == ["chr_sela"]
    end = sela.relationships[0]
    # Sela is Ada's mother (her parent), so Ada is Sela's child; the word for Ada is not said yet.
    assert (end.targetId, end.kind, end.family, end.label, end.back, end.pair) == ("chr_ada", "family", "child", "", "mother", ada.relationships[0].pair)
    assert ada.relationships[0].pair and rules.mirror(cast, ada) == []
    # Said on the other end, it comes back to this one.
    end.label = "daughter"
    assert rules.mirror(cast, sela) == ["chr_ada"] and ada.relationships[0].back == "daughter"
    # Bram's end of before finds Ada's when she makes hers: one relationship, not two.
    assert rules.mirror(cast, bram) == ["chr_ada"]
    ally = next(r for r in ada.relationships if r.targetId == "chr_bram")
    assert (ally.label, ally.back, ally.pair) == ("", "navigator", bram.relationships[0].pair) and len(ada.relationships) == 2
    # Ended on one, it is ended on the other.
    ada.relationships = [r for r in ada.relationships if r.targetId != "chr_sela"]
    assert rules.mirror(cast, ada) == ["chr_sela"] and sela.relationships == []


def test_reading_a_version_18_file_brings_it_to_the_sheet_once_and_keeps_the_file_as_it_was(storage_root: Path) -> None:
    pid, path = _old_project(storage_root)
    before = path.read_text(encoding="utf-8")

    pf = store.read_project(storage_root, pid, lambda pf: pf.model_copy(deep=True))
    assert PROJECT_FILE_VERSION == SHEET_FILE_VERSION == 19
    ada = pf.characters["chr_ada"]
    line = next(n for n in pf.plot.nodes if n.characterId == "chr_ada")
    # The profile's texts are plotpoints of their areas; what was moved is emptied; the age typed stays.
    assert [(n.title, n.body) for n in _points(pf, "chr_ada", "role")] == [("Navigator", "")]
    assert [(n.title, n.body) for n in _points(pf, "chr_ada", "what-they-want")] == [("To be the first to chart the northern passage.", "")]
    history = _points(pf, "chr_ada", "history")
    assert len(history) > 2 and " ".join(n.body or n.title for n in history).split() == LONG.split()
    assert [(n.title, n.body) for n in _points(pf, "chr_ada", "hairstyle")] == [("Auburn, always tied back", "")]
    assert all(n.trait is not None and not n.trait.made and n.trait.form == "" for n in history)
    assert (ada.profile.role, ada.profile.goal, ada.profile.background, ada.profile.hair, ada.profile.aliases, ada.profile.age) == ("", "", "", "", "", "29")
    # A field of her own is a field of her plotline, with its text.
    own = next(d for d in line.customFieldDefs if d.name == "Superstitions")
    assert [n.title for n in pf.plot.nodes if n.fieldId == own.id] == ["Never whistles on deck."] and ada.profile.fields == []
    # Possessions, arc stages and life events.
    assert [(n.title, n.body) for n in _points(pf, "chr_ada", "belongings")] == [("Brass sextant", "Her mother's.")] and ada.possessions == []
    stage = _points(pf, "chr_ada", "arc")[0]
    assert (stage.title, stage.body, [p.targetId for p in stage.placements]) == ("Learns to ask", "She lets Bram check her figures.", ["ch2"]) and ada.arc == []
    assert [(n.title, n.body) for n in _points(pf, "chr_ada", "life-events")] == [("Born at Harrow", "Year 1188.")] and ada.events == []
    # Other names are keywords.
    assert line.keywords == ["Marsh", "the navigator", "Red"]
    # The relationships have their other ends.
    assert [(r.targetId, r.label, r.family) for r in pf.characters["chr_sela"].relationships] == [("chr_ada", "", "child")]
    assert {r.targetId: (r.label, r.back) for r in ada.relationships} == {"chr_sela": ("mother", ""), "chr_bram": ("", "navigator")}
    # A state's whole look stays for the Writer to turn into changes.
    assert ada.states[0].creatorLook is not None and ada.states[0].changes == {} and ada.states[0].mood == "wary"
    # What a course's check and a reader's page read is still there.
    texts = rules.sheet_texts(pf.plot.nodes, "chr_ada")
    assert texts["role"] == "Navigator" and texts["possessions"] == "Brass sextant: Her mother's." and texts["aliases"] == "Marsh, the navigator, Red"
    assert texts["field:superstitions"] == "Never whistles on deck." and texts["background"].split() == LONG.split()

    # Written back once as version 19, with the file as it was kept beside it.
    written = path.read_text(encoding="utf-8")
    assert json.loads(written)["schemaVersion"] == 19
    kept = path.with_name("project.json.v18.bak")
    assert kept.exists() and kept.read_text(encoding="utf-8") == before
    # A second reading changes nothing more.
    store._cache_drop(storage_root, pid)
    count = store.read_project(storage_root, pid, lambda pf: len(pf.plot.nodes))
    assert count == len(pf.plot.nodes) and path.read_text(encoding="utf-8") == written


def test_a_project_hides_areas_of_a_character(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Tarrow"}).json()["projectId"]
    assert client.get(f"/api/projects/{pid}").json()["index"]["settings"].get("characterAreasOff", []) == []
    off = [areas.set_id("manner"), areas.field_id("occupation")]
    patched = client.patch(f"/api/projects/{pid}", json={"characterAreasOff": [*off, off[0], ""]})
    assert patched.status_code == 200
    # (Kept once each; an empty one is left out.)
    assert patched.json()["settings"]["characterAreasOff"] == off
    # Another setting changed leaves them; an empty list shows every area again.
    assert client.patch(f"/api/projects/{pid}", json={"description": "A sea book."}).json()["settings"]["characterAreasOff"] == off
    assert client.patch(f"/api/projects/{pid}", json={"characterAreasOff": []}).json()["settings"]["characterAreasOff"] == []
