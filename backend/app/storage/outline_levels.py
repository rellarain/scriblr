"""A level of the outline switched off (the Writer as a bookcase: Project settings, Outline levels). What its nodes hold goes up into what they were in, and
nothing is deleted:

- what is inside a node takes its place in its parent;
- a node with nothing inside it: its text is joined, in order, to its parent's when that is now the lowest level there; where other things are still beside
  it, it becomes one of those instead (a scene beside acts becomes an act), so its text keeps its place;
- pins, notes, footnotes, reactions and revisions go with the words they are on (draft_arrange.py), a revision on the node itself to its parent;
- plotpoints go to the lowest level there is now; an arc's plotlines to its chapters; a scene's place and time to its chapter;
- titles and descriptions are added to the parent's description (a series' to the project's, or to a Scratchpad note when that is full);
- what else names a node (a checklist item, a session, a place or a holder from a point of the story) names where it went.

All of it is one change of the project file."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

from pydantic import BaseModel

from . import activity, facet_activity, project_store as store, tree_history
from .bookcase_rules import Outline, _placements, draft_key
from .draft_arrange import Piece, Target, arrange
from .schema import (
    PROJECT_DESCRIPTION_MAX,
    REQUIRED_OUTLINE_LEVELS,
    OutlineNode,
    OutlineNodeKind,
    OutlineTree,
    ProjectFile,
    ProjectNote,
    utcnow,
)

MANY = {"series": "Series", "arc": "Arcs", "act": "Acts", "scene": "Scenes", "moment": "Moments"}


class LevelError(ValueError):
    """Books and chapters are always there."""


@dataclass
class _Lift:
    """What is worked out before anything is changed."""

    nodes: list[OutlineNode]
    # Where each node that goes is put: what it was in (None: the project), and the first thing that was in it (or the same, when nothing was).
    into: dict[str, Optional[str]] = field(default_factory=dict)
    start: dict[str, Optional[str]] = field(default_factory=dict)
    # A text that is kept under another moment now.
    text_to: dict[str, str] = field(default_factory=dict)
    # What is said of the nodes that go, by what they were in.
    said: dict[Optional[str], list[tuple[str, str]]] = field(default_factory=dict)


def _words_of(node: OutlineNode) -> str:
    return "\n\n".join(t.strip() for t in (node.synopsis, node.action) if t.strip())


def _name_of(node: OutlineNode) -> str:
    """A node's title, with the place that was typed on it: "The gate (The old pier)"."""
    title, place = node.title.strip(), node.location.strip()
    return f"{title} ({place})" if title and place else title or place


def _free_of(outline: Outline, parent_id: Optional[str]) -> Optional[OutlineNode]:
    return next((c for c in outline.children.get(parent_id, []) if c.freeDraft), None)


def _lift(pf: ProjectFile, kind: OutlineNodeKind) -> _Lift:
    nodes = [n.model_copy(deep=True) for n in pf.outline.nodes]
    was = Outline(nodes)
    written = {mid for chapter in pf.drafts.values() for mid in chapter.moments}
    lift = _Lift(nodes=nodes)
    gone: set[str] = set()
    added: list[OutlineNode] = []

    def keep_text(node: OutlineNode, parent_id: Optional[str]) -> None:
        """The text of a node that goes is its parent's."""
        free = node if node.kind == "moment" else _free_of(was, node.id)
        if free is None:
            return
        if free.id != node.id:
            gone.add(free.id)
        if free.id not in written:
            return
        home = _free_of(was, parent_id) or next((n for n in added if n.parentId == parent_id), None)
        if home is None:
            home = OutlineNode(id=store.new_id("node"), kind="moment", parentId=parent_id, order=-1, title="", freeDraft=True, createdAt=utcnow())
            added.append(home)
        lift.text_to[free.id] = home.id

    def become(node: OutlineNode, other: OutlineNodeKind) -> None:
        """A node beside others that stay is one of them."""
        free = _free_of(was, node.id)
        if other == "moment" and free is not None:
            gone.add(free.id)
            if free.id in written:
                lift.text_to[free.id] = node.id
        elif node.kind == "moment" and node.id in written:
            own = OutlineNode(id=store.new_id("node"), kind="moment", parentId=node.id, order=-1, title="", freeDraft=True, createdAt=utcnow())
            added.append(own)
            lift.text_to[node.id] = own.id
        node.kind = other
        # (A scene and a moment have a title only.)
        if other in ("scene", "moment") and (_words_of(node) or (other == "moment" and node.location.strip())):
            lift.said.setdefault(node.parentId, []).append((_name_of(node), _words_of(node)))
            node.synopsis = node.action = node.location = ""

    for parent_id in dict.fromkeys(n.parentId for n in was.walk() if n.kind == kind and not n.freeDraft):
        here = was.lower(parent_id) if parent_id is not None else [n for n in was.children.get(None, []) if not n.freeDraft]
        if parent_id is None and kind not in ("series", "arc"):
            # One on its own at the top, in no chapter, becomes one.
            for node in here:
                if node.kind == kind:
                    become(node, "chapter")
            continue
        left = [(n, was.lower(n.id) if n.kind == kind else [n]) for n in here]
        row: list[OutlineNode] = []
        for i, (node, inside) in enumerate(left):
            if inside:
                row += inside
                if node.kind != kind:
                    continue
            elif kind != "series" and (beside := next((b for j in sorted(range(len(left)), key=lambda j: abs(j - i)) for b in left[j][1]), None)):
                become(node, beside.kind if parent_id is not None else "chapter")
                row.append(node)
                continue
            gone.add(node.id)
            keep_text(node, parent_id)
            lift.into[node.id] = parent_id
            lift.start[node.id] = was.lowest(inside[0]).id if inside else parent_id
            if _name_of(node) or _words_of(node):
                lift.said.setdefault(parent_id, []).append((_name_of(node), _words_of(node)))
        for order, node in enumerate(row):
            node.parentId, node.order = parent_id, order

    lift.nodes = [n for n in nodes if n.id not in gone] + added
    return lift


def _said(outline: Outline, pf: ProjectFile, kind: OutlineNodeKind, said: dict[Optional[str], list[tuple[str, str]]]) -> None:
    """The titles and the descriptions of what went, in the description of what it was in."""
    for parent_id, entries in said.items():
        if any(text for _, text in entries):
            words = "\n\n".join(": ".join(t for t in (title, text) if t) for title, text in entries)
        else:
            words = f"{MANY[kind]}: {', '.join(title for title, _ in entries)}."
        home = outline.above(parent_id, "act", "chapter", "arc", "book", "series") or outline.by_id.get(parent_id or "")
        if home is not None:
            home.synopsis = f"{home.synopsis.rstrip()}\n\n{words}" if home.synopsis.strip() else words
            continue
        settings = pf.index.settings
        longer = f"{settings.description.rstrip()}\n\n{words}" if settings.description.strip() else words
        if len(longer) <= PROJECT_DESCRIPTION_MAX:
            settings.description = longer
        else:
            order = min((n.order for n in pf.notes), default=1) - 1
            pf.notes.append(ProjectNote(id=store.new_id("note"), title=f"{MANY[kind]}, switched off", body=words, order=order))


def _settings_up(before: Outline, outline: Outline, kind: OutlineNodeKind) -> None:
    """A scene's place and time go to its chapter; an arc's plotlines to its chapters."""
    if kind == "scene":
        for scene in (n for n in before.walk() if n.kind == "scene"):
            now = outline.by_id.get(scene.id)
            if now is not None and now.kind not in ("moment",):
                continue
            if now is not None:
                now.placeIds, now.timeValue, now.time = [], {}, None
            chapter = outline.above(next((a.id for a in before.up(scene.parentId) if a.id in outline.by_id), None), "chapter", "book")
            if chapter is None:
                continue
            chapter.placeIds += [p for p in scene.placeIds if p not in chapter.placeIds]
            if scene.time is not None and scene.time not in chapter.times:
                chapter.times.append(scene.time)
    if kind == "arc":
        for arc in (n for n in before.walk() if n.kind == "arc" and n.id not in outline.by_id):
            inside = [outline.by_id[c.id] for c in before.lower(arc.id) if c.id in outline.by_id]
            book = outline.above(arc.parentId, "book")
            for node in inside or ([book] if book else []):
                node.plotlineIds += [i for i in arc.plotlineIds if i not in node.plotlineIds and i not in node.plotlineOffIds]
                if node is not book:
                    from_book = set(book.plotlineIds) if book else set()
                    off = [i for i in node.plotlineOffIds if i in from_book]
                    node.plotlineOffIds = off + [i for i in arc.plotlineOffIds if i in from_book and i not in off and i not in node.plotlineIds]


def _follow(value: Any, went: dict[str, str]) -> None:
    """Every point of the story a map, a character or an item names (`at`, `appearances`) that went, where it went."""
    if isinstance(value, BaseModel):
        for name in type(value).model_fields:
            held = getattr(value, name)
            if name == "at" and isinstance(held, str) and held in went:
                setattr(value, name, went[held])
            elif name == "appearances" and isinstance(held, list) and any(i in went for i in held if isinstance(i, str)):
                setattr(value, name, list(dict.fromkeys(went.get(i, i) for i in held)))
            elif isinstance(held, (BaseModel, list, dict)):
                _follow(held, went)
    elif isinstance(value, list):
        for item in value:
            _follow(item, went)
    elif isinstance(value, dict):
        for item in value.values():
            _follow(item, went)


def turn_off(root: Path, project_id: str, kind: OutlineNodeKind) -> list[str]:
    """Switch a level off, moving up what is in it. Gives back the ids of the chapters (or books) whose texts changed."""
    if kind in REQUIRED_OUTLINE_LEVELS:
        raise LevelError("books and chapters are always part of the outline")
    with store.transaction(root, project_id) as pf:
        before = Outline([n.model_copy(deep=True) for n in store.load_outline(root, project_id).nodes])
        store.load_plot(root, project_id)  # (raises when either could not be read)
        lift = _lift(pf, kind)
        outline = Outline(lift.nodes)

        # The texts: each where its moment is now, those of one text one after the other, in the outline's order.
        kept_in = {mid: cid for cid, chapter in pf.drafts.items() for mid in chapter.moments}
        groups: dict[tuple[str, str], list[tuple[str, str]]] = {}
        for moment in (n for n in before.walk() if n.kind == "moment" and n.id in kept_in):
            now = lift.text_to.get(moment.id, moment.id)
            groups.setdefault((draft_key(outline, outline.by_id[now]), now), []).append((kept_in[moment.id], moment.id))
        targets = [
            Target(key[0], key[1], [Piece(cid, mid, 0, len(pf.drafts[cid].moments[mid].body)) for cid, mid in texts])
            for key, texts in groups.items() if texts != [key]
        ]
        changed = sorted(c.chapterId for c in arrange(root, project_id, targets)) if targets else []

        def change(project: ProjectFile) -> None:
            _settings_up(before, outline, kind)
            _said(outline, project, kind, lift.said)
            for node_id, parent_id in lift.into.items():
                parent = outline.by_id.get(parent_id or "")
                if parent is not None and parent.flag is None:
                    parent.flag = before.by_id[node_id].flag
            project.outline = OutlineTree(schemaVersion=project.outline.schemaVersion, nodes=lift.nodes)
            for point in project.plot.nodes:
                for placement in point.placements:
                    if placement.targetId in lift.start:
                        placement.targetId = lift.start[placement.targetId] or placement.targetId
                        if getattr(outline.by_id.get(placement.targetId), "kind", None) == "chapter":
                            placement.awareness = None
            _placements(project, outline)
            for flag in project.revisionFlags:
                if flag.scope == "node" and flag.tree == "outline" and flag.nodeId in lift.into:
                    flag.nodeId = lift.into[flag.nodeId]
                    if flag.nodeId is None:
                        flag.scope, flag.tree = "project", None
            for planned in [*project.planner.items, *project.planner.shifts, *project.planner.routines]:
                if planned.targetTree == "outline" and planned.targetNodeId in lift.into:
                    planned.targetNodeId = lift.into[planned.targetNodeId]
                    planned.targetTree = "outline" if planned.targetNodeId else None
            # (A point of the story is a scene or a chapter: never a moment, which is what a scene beside moments has become.)
            became = {n.id: n.id for n in before.nodes if n.kind == "scene" and (now := outline.by_id.get(n.id)) is not None and now.kind != "scene"}
            points = {node_id: at.id for node_id, first in {**lift.start, **became}.items() if (at := outline.above(first, "scene", "chapter")) is not None}
            _follow([project.maps, project.characters, project.items], points)
            project.index.settings.outlineLevels = [k for k in project.index.settings.outlineLevels if k != kind]
            project.index.updatedAt = utcnow()

        store.mutate(root, project_id, change)
        # What it was is in the history (each save is), and what it is now; it counts as a change of the settings, not as work on the outline.
        if tree_history.maybe_create_snapshot(root, project_id, "outline", [n.model_dump() for n in lift.nodes]) is not None:
            activity.record_daily_activity(root, project_id, outline_saves=1)
        tree_history.maybe_create_snapshot(root, project_id, "plot", [n.model_dump() for n in store.load_plot(root, project_id).nodes])
        facet_activity.record(root, project_id, "project", "setting", node_id="settings", kind="settings", label=f"{MANY[kind]} switched off")
        return changed
