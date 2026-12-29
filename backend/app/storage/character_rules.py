"""The character's sheet (R3; docs/requirements/characters-maps-items.md, section 13): a version 18 project brought to version 19, and the rule
that keeps a relationship on both characters.

The store calls `upgrade_project` on read as it calls the upgrades before it, writes the result back once, and the file as it was is kept as
project.json.v18.bak. What it does, each part leaving alone what is already in the sheet's form:

- the Character element gets its built-in areas (character_areas.py), and every character its plotline;
- a profile's texts become plotpoints of their areas on the character's plotline (a text longer than a plotpoint holds becomes several, cut at
  paragraph and sentence ends: nothing is left out), a field of the writer's own becomes a field of the plotline with its text as plotpoints,
  possessions become Belongings, arc stages become Arc (placed where the stage began, at its moment) and life events Life events (at their
  moment); what was moved is emptied on the character. The age typed stays: it is shown until a birth date is set;
- other names become the plotline's keywords;
- a relationship gets its other end: the other character holds a record of it too, each with its word for the other.

A state's whole copy of the look stays as it is: the Writer reads it, and turns it into the form's changes by area when the character is opened
(the order of forms is the story's, with its calendars, which the Writer knows).
"""

from __future__ import annotations

import re
from typing import Callable, Optional

from .character_areas import AREA_IDS, PROFILE_AREAS, as_points, field_id, pieces, title_of
from .plot_elements import sync_characters
from .schema import (
    CHARACTER_MAX_RELATIONSHIPS,
    SHEET_FILE_VERSION,
    CharacterDoc,
    CharacterRelationship,
    PlotCustomFieldDef,
    PlotNode,
    PlotPlacement,
    PlotTrait,
    ProjectFile,
    TimeMoment,
)

FIELD_NAME_MAX = 30
KEYWORD_MAX = 50
INVERSE_FAMILY = {"parent": "child", "child": "parent", "spouse": "spouse", "sibling": "sibling"}


# ---------------------------------------------------------------------------
# Relationships, kept on both characters
# ---------------------------------------------------------------------------


def _new_pair(a: CharacterDoc, rel_id: str, taken: set[str]) -> str:
    base = f"{a.id[-14:]}.{rel_id}"[:36]
    out, n = base, 2
    while out in taken:
        out, n = f"{base}.{n}"[:40], n + 1
    taken.add(out)
    return out


def _new_rel_id(doc: CharacterDoc) -> str:
    taken = {r.id for r in doc.relationships}
    n = len(taken) + 1
    while f"r{n}" in taken:
        n += 1
    return f"r{n}"


def mirror(characters: dict[str, CharacterDoc], doc: CharacterDoc) -> list[str]:
    """`doc`'s relationships given their other end on the characters they are with, and its ended ones taken off theirs. `doc` is changed in place
    (a relationship without a `pair` gets one); the ids of the other characters that changed are returned. A relationship is one record on each
    character: this one's `label` is the other's `back` and the reverse; the kind is shared, and a family link is turned round."""
    changed: list[str] = []
    pairs = {r.pair for c in characters.values() for r in c.relationships if r.pair}
    mine: dict[str, set[str]] = {}
    for r in doc.relationships:
        other = characters.get(r.targetId)
        if other is None or other.id == doc.id:
            continue
        if not r.pair:
            # (An end made before this one was kept on both: the other's record of the same kind with no pair yet is its other end.)
            old = next((s for s in other.relationships if s.targetId == doc.id and not s.pair and s.kind == r.kind), None)
            r.pair = _new_pair(doc, r.id, pairs)
            if old is not None:
                old.pair = r.pair
                if not r.back:
                    r.back = old.label
        mine.setdefault(other.id, set()).add(r.pair)
        family = INVERSE_FAMILY.get(r.family) if r.family else None
        end = next((s for s in other.relationships if s.pair == r.pair and s.targetId == doc.id), None)
        if end is None:
            if len(other.relationships) >= CHARACTER_MAX_RELATIONSHIPS:
                continue
            other.relationships.append(CharacterRelationship(id=_new_rel_id(other), targetId=doc.id, kind=r.kind, family=family, label=r.back, back=r.label, pair=r.pair))
            changed.append(other.id)
        elif (end.label, end.back, end.kind, end.family) != (r.back, r.label, r.kind, family):
            end.label, end.back, end.kind, end.family = r.back, r.label, r.kind, family
            changed.append(other.id)
    for other in characters.values():
        if other.id == doc.id:
            continue
        kept = [s for s in other.relationships if not (s.targetId == doc.id and s.pair and s.pair not in mine.get(other.id, set()))]
        if len(kept) != len(other.relationships):
            other.relationships = kept
            changed.append(other.id)
    return list(dict.fromkeys(changed))


# ---------------------------------------------------------------------------
# A character's words, read from the sheet (what the profile's texts are since R3)
# ---------------------------------------------------------------------------

_AREA_KEYS = {area: key for key, area in PROFILE_AREAS.items()}


def sheet_texts(nodes: list[PlotNode], character_id: str) -> dict[str, str]:
    """What a character's sheet says in words, by the profile's old names (role, goal, background and the rest; "possessions"; "aliases") and, for a
    field of the writer's own, by "field:<its name, lower case>". Only what the writer wrote: a plotpoint written from the look is left out."""
    line = next((n for n in nodes if n.kind == "plotline" and n.characterId == character_id), None)
    if line is None:
        return {}
    own = {d.id: d.name for d in line.customFieldDefs}
    out: dict[str, list[str]] = {}
    for n in sorted((n for n in nodes if n.kind == "plotpoint" and n.parentId == line.id and n.fieldId), key=lambda n: n.order):
        if n.trait is not None and n.trait.made:
            continue
        prefix = f"{field_id('')}"
        area = n.fieldId[len(prefix):] if n.fieldId.startswith(prefix) else None
        key = "possessions" if area == "belongings" else _AREA_KEYS.get(area or "") if area else None
        if key is None and n.fieldId in own:
            key = f"field:{' '.join(own[n.fieldId].lower().split())}"
        if key is None:
            continue
        text = n.body.strip() or n.title.strip()
        if n.body.strip() and n.title.strip() and not n.body.startswith(n.title.rstrip("\u2026")):
            text = f"{n.title.strip()}: {n.body.strip()}"
        if text:
            out.setdefault(key, []).append(text)
    texts = {k: "\n".join(v) for k, v in out.items()}
    if line.keywords:
        texts["aliases"] = ", ".join(line.keywords)
    return texts


# ---------------------------------------------------------------------------
# The upgrade
# ---------------------------------------------------------------------------


def names_of(text: str) -> list[str]:
    """Other names typed in one line ("Marsh, the navigator; Red") as separate names."""
    out: list[str] = []
    for part in re.split(r"[,;/\n]|\s+(?:or|and|aka|a\.k\.a\.)\s+", text or ""):
        name = " ".join(part.split()).strip(" .\"'").lstrip("@")[:KEYWORD_MAX]
        if len(name) >= 2 and name.casefold() not in {n.casefold() for n in out}:
            out.append(name)
    return out


def points_of(heading: str, text: str) -> list[tuple[str, str]]:
    """A named thing with a text about it (a possession, an arc stage, a life event) as (title, body) pairs: the name is the first one's title."""
    heading = " ".join((heading or "").split())
    if not heading:
        return as_points(text)
    if len(heading) > 50:  # a name longer than a title holds leads the text instead, so none of it is lost
        return as_points(f"{heading}\n{text}" if text else heading)
    rest = pieces(text)
    if not rest:
        return [(heading, "")]
    return [(heading, rest[0])] + [(title_of(p), p) for p in rest[1:]]


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.casefold()).strip("-") or "x"


class _Sheet:
    """The plot's nodes while a character's old texts are made plotpoints under its plotline."""

    def __init__(self, nodes: list[PlotNode], new_id: Callable[[str], str], outline_ids: set[str]) -> None:
        self.nodes = nodes
        self.new_id = new_id
        self.outline_ids = outline_ids
        self.taken = {n.id for n in nodes}
        self.changed = False

    def line_of(self, character_id: str) -> Optional[PlotNode]:
        return next((n for n in self.nodes if n.kind == "plotline" and n.characterId == character_id), None)

    def _id(self) -> str:
        while True:
            out = self.new_id("plot")
            if out not in self.taken:
                self.taken.add(out)
                return out

    def add(self, line: PlotNode, field: str, points: list[tuple[str, str]], at: Optional[str] = None, time: Optional[TimeMoment] = None) -> None:
        order = max((n.order for n in self.nodes if n.parentId == line.id), default=-1) + 1
        for k, (title, body) in enumerate(points):
            node = PlotNode(id=self._id(), kind="plotpoint", parentId=line.id, order=order + k, title=title, body=body, fieldId=field, trait=PlotTrait())
            if k == 0:
                if at and at in self.outline_ids:
                    node.placements = [PlotPlacement(id=f"{node.id}@{at}", targetId=at)]
                node.time = time
            self.nodes.append(node)
            self.changed = True

    def own_field(self, line: PlotNode, label: str) -> str:
        """A field of the writer's own on the plotline, named `label` (found by name, or made)."""
        name = " ".join(label.split())[:FIELD_NAME_MAX] or "Untitled"
        for d in line.customFieldDefs:
            if d.name.casefold() == name.casefold() and d.kind is None:
                return d.id
        ids = {d.id for d in line.customFieldDefs}
        base = f"{line.id}-f-{_slug(name)}"
        fid, n = base, 2
        while fid in ids:
            fid, n = f"{base}-{n}", n + 1
        line.customFieldDefs = [*line.customFieldDefs, PlotCustomFieldDef(id=fid, name=name)]
        self.changed = True
        return fid


def _move_texts(doc: CharacterDoc, sheet: _Sheet) -> bool:
    line = sheet.line_of(doc.id)
    if line is None:
        return False
    moved = False
    for key, area in PROFILE_AREAS.items():
        text = getattr(doc.profile, key, "")
        if isinstance(text, str) and text.strip():
            sheet.add(line, field_id(area), as_points(text))
            setattr(doc.profile, key, "")
            moved = True
    for f in doc.profile.fields:
        if f.value.strip() or f.label.strip():
            fid = sheet.own_field(line, f.label)
            sheet.add(line, fid, as_points(f.value))
            moved = True
    if doc.profile.fields:
        doc.profile.fields = []
        moved = True
    for p in doc.possessions:
        sheet.add(line, field_id("belongings"), points_of(p.name, p.description))
    for stage in doc.arc:
        sheet.add(line, field_id("arc"), points_of(stage.name, stage.note), at=stage.at, time=stage.time)
    for event in doc.events:
        note = event.note if event.time is not None or not event.when.strip() else f"{event.when.strip()}. {event.note}".strip()
        sheet.add(line, field_id("life-events"), points_of(event.title or event.when, note), time=event.time)
    if doc.possessions or doc.arc or doc.events:
        doc.possessions, doc.arc, doc.events = [], [], []
        moved = True
    names = names_of(doc.profile.aliases)
    if names:
        have = {k.casefold() for k in line.keywords}
        line.keywords = [*line.keywords, *[n for n in names if n.casefold() not in have and n.casefold() != line.title.casefold()]]
        doc.profile.aliases = ""
        sheet.changed = True
        moved = True
    return moved


def upgrade_project(pf: ProjectFile, new_id: Callable[[str], str]) -> bool:
    """The sheet's rules applied to a project read from a file older than them; marks it to be written back. Idempotent."""
    if pf.schemaVersion >= SHEET_FILE_VERSION:
        return False
    if pf._unreadable.get("plot") is not None or pf._unreadable.get("outline") is not None:
        return False
    # (The element's own areas are put on its node whenever the plot is read, plot_elements.synced_plot: a plotpoint made here names its area's
    # field by the id it will have.)
    changed = False
    nodes, lines = sync_characters(pf.plot.nodes, list(pf.characters.values()))
    sheet = _Sheet(list(nodes), new_id, {n.id for n in pf.outline.nodes})
    moved = False
    for doc in sorted(pf.characters.values(), key=lambda c: (c.order, c.id)):
        moved = _move_texts(doc, sheet) or moved
    ends = False
    for doc in sorted(pf.characters.values(), key=lambda c: (c.order, c.id)):
        had = [(r.pair, r.back) for r in doc.relationships]
        ends = bool(mirror(pf.characters, doc)) or ends or had != [(r.pair, r.back) for r in doc.relationships]
    if changed or lines or sheet.changed:
        pf.plot.nodes = sheet.nodes
    pf._sheet_upgraded = True
    return changed or lines or sheet.changed or moved or ends


__all__ = ["AREA_IDS", "mirror", "names_of", "points_of", "upgrade_project"]
