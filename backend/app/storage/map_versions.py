"""Whole-map versions folded into the changes of their first map's shapes (Setting and Timeline ST10; docs/requirements/setting-timeline-v1.md,
Before ST10).

Before ST10 a map could have versions: copies of it (`MapDoc.versionOf`) that were the map from a point of the story on (`appliesFrom`, an outline
chapter or scene). From ST10 a map has one set of shapes, each keeping its own changes at points of the story or moments. A file from before has its
versions folded in, version by version in the order of the story: a shape a version has that the map before it had not is *built* there (a shape
new to the first map is added to it), one it lacks is *gone* there, and one whose points differ is *changed* there, with its points. What a version
has besides its shapes (its land, labels, journeys, settings) is not carried; the first map says so in its notice, and the file as it was is kept
beside it (project.json.v16.bak). A version with no point is dropped. Version maps are then removed, and anything that opened one opens nothing.
"""

from __future__ import annotations

from typing import Optional

from .schema import VERSIONS_FILE_VERSION, MapDoc, MapPlaceChange, MapShape, OutlineNode, ProjectFile

MAX_CHANGES = 50


def _story_order(nodes: list[OutlineNode]) -> dict[str, int]:
    """Every outline node's place in reading order (a node before what is inside it)."""
    kids: dict[Optional[str], list[OutlineNode]] = {}
    for n in nodes:
        kids.setdefault(n.parentId, []).append(n)
    for group in kids.values():
        group.sort(key=lambda n: n.order)
    out: dict[str, int] = {}

    def walk(parent: Optional[str]) -> None:
        for n in kids.get(parent, []):
            if n.id in out:
                continue
            out[n.id] = len(out)
            walk(n.id)

    walk(None)
    return out


def _geometry(shape: MapShape) -> tuple:
    return ([p.model_dump(mode="json") for p in shape.points], [[p.model_dump(mode="json") for p in h] for h in getattr(shape, "holes", []) or []])


def _add_change(shape: MapShape, change_id: str, at: str, state: str, points: Optional[list] = None) -> None:
    if len(shape.history) >= MAX_CHANGES:
        return
    shape.history.append(MapPlaceChange(id=change_id, at=at, state=state, points=[p.model_copy(deep=True) for p in (points or [])]))


def fold_versions(maps: dict[str, MapDoc], story: dict[str, int]) -> tuple[set[str], set[str]]:
    """Fold every map's versions into its shapes' changes (see the module's notes). Returns the maps changed and the version maps removed (both
    by id; `maps` is changed in place)."""
    changed: set[str] = set()
    removed: set[str] = set()
    versions: dict[str, list[MapDoc]] = {}
    for m in maps.values():
        if m.versionOf:
            versions.setdefault(m.versionOf, []).append(m)
    for base_id, family in versions.items():
        base = maps.get(base_id)
        removed.update(v.id for v in family)
        if base is None or base.versionOf:
            continue
        placed = sorted((v for v in family if v.appliesFrom and v.appliesFrom in story), key=lambda v: (story[v.appliesFrom], v.order))
        before = {s.id: s for s in base.shapes}
        by_id = {s.id: s for s in base.shapes}
        n = 0
        for v in placed:
            at = v.appliesFrom or ""
            now = {s.id: s for s in v.shapes}
            for sid, shape in now.items():
                n += 1
                mine = by_id.get(sid)
                if mine is None:
                    mine = shape.model_copy(deep=True)
                    mine.history = []
                    mine.outlineOf = None
                    base.shapes.append(mine)
                    by_id[sid] = mine
                    _add_change(mine, f"chg_v{n}", at, "built")
                elif sid not in before:
                    _add_change(mine, f"chg_v{n}", at, "built", shape.points if _geometry(shape) != _geometry(mine) else None)
                elif _geometry(shape) != _geometry(before[sid]):
                    _add_change(mine, f"chg_v{n}", at, "changed", shape.points)
            for sid in before:
                if sid not in now and sid in by_id:
                    n += 1
                    _add_change(by_id[sid], f"chg_v{n}", at, "gone")
            before = now
        names = ", ".join(v.title for v in placed) or "none placed"
        base.notice = (
            f"Its versions ({names}) are now changes of its shapes at their points of the story. What they had besides shapes (land, labels, "
            "journeys, settings) is kept only in the project's backup file (project.json.v16.bak)."
        )[:600]
        changed.add(base.id)
    for vid in removed:
        maps.pop(vid, None)
    if removed:
        for m in maps.values():
            for shape in m.shapes:
                kept = [x for x in shape.mapIds if x not in removed]
                if kept != shape.mapIds:
                    shape.mapIds = kept
                    changed.add(m.id)
            if m.parentId in removed:
                m.parentId = None
                changed.add(m.id)
    return changed - removed, removed


def upgrade_project(pf: ProjectFile) -> bool:
    """A file from before ST10 has its map versions folded in (see the module's notes); marks it to be written back. Idempotent."""
    if pf.schemaVersion >= VERSIONS_FILE_VERSION:
        return False
    maps = pf.maps
    if any(m.versionOf for m in maps.values()):
        story = _story_order(pf.outline.nodes) if pf._unreadable.get("outline") is None else {}
        fold_versions(maps, story)
    pf._versions_upgraded = True
    return True
