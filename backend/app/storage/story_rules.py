"""The four consoles' rules for where plot meets the outline (2026-12-09, R1: docs/requirements/wui-v1.md, The four consoles).

A plotpoint is placed only on a scene or a moment. One placed on a chapter or an act before this moves to the first scene inside it (in outline
order); a scene is made for it when there is none. A placement that would then share a target with another of the same plotpoint is dropped (at
most one to a target, the first kept). Run when a project file written before version 11 is read: the store writes the result back
(ProjectFile._story_upgraded), so it runs once. A file of version 11 or later is left as it is."""
from __future__ import annotations

import uuid
from collections import defaultdict
from typing import Optional

from .schema import OutlineNode, ProjectFile, utcnow

# The project file version that brought these rules in.
RULES_VERSION = 11

# The outline kinds a plotpoint may be placed on.
PLACEABLE_KINDS = frozenset({"scene", "moment"})
# The kinds whose placements move down to their first scene.
MOVED_DOWN_KINDS = frozenset({"chapter", "act"})


def _first_scene(parent_id: str, children: dict[Optional[str], list[OutlineNode]]) -> Optional[OutlineNode]:
    """The first scene under `parent_id`, depth first in each level's order."""
    for child in sorted(children.get(parent_id, []), key=lambda n: n.order):
        if child.kind == "scene":
            return child
        found = _first_scene(child.id, children)
        if found is not None:
            return found
    return None


def _make_scene(parent: OutlineNode, nodes: list[OutlineNode], children: dict[Optional[str], list[OutlineNode]]) -> OutlineNode:
    """A new, untitled scene last under `parent`, added to the outline."""
    siblings = children.get(parent.id, [])
    scene = OutlineNode(
        id=f"scene_{uuid.uuid4().hex[:12]}", kind="scene", parentId=parent.id,
        order=max((s.order for s in siblings), default=-1) + 1, title="", createdAt=utcnow(),
    )
    nodes.append(scene)
    children[parent.id].append(scene)
    return scene


def move_placements_down(pf: ProjectFile) -> bool:
    """Move every plotpoint placement on a chapter or an act to the first scene inside it. True when anything changed."""
    nodes = pf.outline.nodes
    by_id = {n.id: n for n in nodes}
    children: dict[Optional[str], list[OutlineNode]] = defaultdict(list)
    for node in nodes:
        children[node.parentId].append(node)
    made: dict[str, OutlineNode] = {}
    changed = False
    for point in pf.plot.nodes:
        if point.kind != "plotpoint" or not point.placements:
            continue
        kept = []
        targets: set[str] = set()
        for placement in point.placements:
            target = by_id.get(placement.targetId)
            if target is not None and target.kind in MOVED_DOWN_KINDS:
                scene = _first_scene(target.id, children) or made.get(target.id)
                if scene is None:
                    scene = _make_scene(target, nodes, children)
                    made[target.id] = scene
                    by_id[scene.id] = scene
                placement.targetId = scene.id
                placement.paragraphIndex = None
                placement.sentenceIndex = None
                placement.awareness = None
                changed = True
            if placement.targetId in targets:
                changed = True
                continue
            targets.add(placement.targetId)
            kept.append(placement)
        point.placements = kept
    return changed


def upgrade_project(pf: ProjectFile) -> bool:
    """The four consoles' rules applied to a project just read from a file older than them; marks it to be written back when they changed it."""
    if pf.schemaVersion >= RULES_VERSION:
        return False
    if pf._unreadable.get("outline") is not None or pf._unreadable.get("plot") is not None:
        return False
    changed = move_placements_down(pf)
    if changed:
        pf._story_upgraded = True
    return changed
