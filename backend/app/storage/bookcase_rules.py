"""The Writer as a bookcase: what changes in a project written before it (docs/requirements/wui-v1.md, The Writer as a bookcase; B1).

Run once, when a project file older than version 12 is read, and only while the new Writer is on (`enabled`). The store writes the result back, with
the file as it was kept beside it (project.json.v11.bak). In order:

- every character, item and map of its own has its plotline (as a read of the plot would make them), so what follows can name them;
- a scene's typed place with the name of a Setting plotline is linked to it; another waits in Project settings (`location` stays);
- scenes and moments have titles only: their text becomes the title when there is none and it is short, and is otherwise added to the description of
  the act or the chapter they are in;
- a pin on a sentence, and a footnote, become marks on the text;
- the characters tagged on a scene or a chapter, and the items that change hands there, become a plotpoint, "Appears here", on their plotline;
- a plotpoint is placed on a chapter or on its lowest used level: one on a free draft moves to what the draft is of, one on an act or a scene with
  something inside it to the first lowest node in it;
- a chapter is given the plotlines of the plotpoints placed in it that do not reach it from its book or its arc;
- milestones become dated items in a checklist named after their phase, a process a checklist to use again, the exercises one checklist.

No draft text is moved or changed."""
from __future__ import annotations

import os
from collections import defaultdict
from typing import Iterable, Optional

from .schema import (
    BOOKCASE_FILE_VERSION,
    PLOT_MAX_PLACEMENTS,
    PROJECT_FILE_VERSION,
    Checklist,
    DraftMark,
    OutlineNode,
    PlanItem,
    PlotCustomFieldDef,
    PlotNode,
    PlotPlacement,
    Planner,
    ProjectFile,
)

# The longest text of a scene or a moment that can be its title.
TITLE_FROM_TEXT = 80
APPEARS = "Appears here"
EXERCISES_LIST = "list_exercises"


def enabled() -> bool:
    """Whether the new Writer (and so this upgrade) is on. Until it is (B9), only for its own development, with SCRIBLR_BOOKCASE=1."""
    return PROJECT_FILE_VERSION >= BOOKCASE_FILE_VERSION or os.environ.get("SCRIBLR_BOOKCASE") == "1"


def file_version() -> int:
    """The project file version this build writes."""
    return BOOKCASE_FILE_VERSION if enabled() else PROJECT_FILE_VERSION


class Outline:
    """The outline by id, by parent (in order) and by what a node is in."""

    def __init__(self, nodes: list[OutlineNode]) -> None:
        self.nodes = nodes
        self.by_id = {n.id: n for n in nodes}
        self.children: dict[Optional[str], list[OutlineNode]] = defaultdict(list)
        for node in nodes:
            self.children[node.parentId].append(node)
        for kids in self.children.values():
            kids.sort(key=lambda n: n.order)

    def walk(self, parent_id: Optional[str] = None) -> Iterable[OutlineNode]:
        """Everything under a node, depth first in outline order."""
        for node in self.children.get(parent_id, []):
            yield node
            yield from self.walk(node.id)

    def up(self, node_id: Optional[str]) -> Iterable[OutlineNode]:
        """The node and everything it is in, from itself to the top."""
        node, guard = self.by_id.get(node_id or ""), 0
        while node is not None and guard < 20:
            yield node
            node, guard = self.by_id.get(node.parentId or ""), guard + 1

    def above(self, node_id: Optional[str], *kinds: str) -> Optional[OutlineNode]:
        """The node itself or the nearest thing it is in of one of the kinds."""
        return next((n for n in self.up(node_id) if n.kind in kinds), None)

    def lower(self, node_id: str) -> list[OutlineNode]:
        """What is directly in a node, its free draft left out."""
        return [c for c in self.children.get(node_id, []) if not c.freeDraft]

    def lowest(self, node: OutlineNode) -> OutlineNode:
        """The node itself when nothing is in it, else the first of its lowest used level."""
        while (inside := self.lower(node.id)):
            node = inside[0]
        return node


def placeable(outline: Outline, target_id: str) -> Optional[str]:
    """Where a plotpoint put on a node belongs: a chapter, or the lowest used level of one. None: the node is gone or takes none."""
    node = outline.by_id.get(target_id)
    if node is not None and node.freeDraft:
        node = outline.by_id.get(node.parentId or "")
    if node is None or node.kind in ("series", "book", "arc"):
        return None
    return node.id if node.kind == "chapter" else outline.lowest(node).id


def relevant_plotlines(outline: Outline, node: OutlineNode) -> list[str]:
    """The plotlines that matter to a book, an arc or a chapter: its own and the ones from above, less those switched off on the way down."""
    out: list[str] = []
    for level in reversed([n for n in outline.up(node.id) if n.kind in ("book", "arc", "chapter")]):
        out = [i for i in out if i not in level.plotlineOffIds]
        out += [i for i in level.plotlineIds if i not in out]
    return out


# ---------------------------------------------------------------------------
# The steps
# ---------------------------------------------------------------------------


def _subjects(pf: ProjectFile) -> None:
    from .plot_elements import sync_characters, sync_element_nodes, sync_subjects

    nodes, _ = sync_element_nodes(pf.plot.nodes)
    nodes, _ = sync_characters(nodes, list(pf.characters.values()))
    nodes, _ = sync_subjects(nodes, "itemId", [(i.id, i.name) for i in pf.items.values()])
    nodes, _ = sync_subjects(nodes, "mapId", [(m.id, m.title) for m in pf.maps.values() if m.parentId is None and m.versionOf is None])
    pf.plot.nodes = nodes


def setting_plotlines(nodes: list[PlotNode]) -> list[PlotNode]:
    """The plotlines of the Setting element: the project's places."""
    by_id = {n.id: n for n in nodes}

    def element(node: PlotNode) -> Optional[str]:
        at, guard = node, 0
        while at is not None and guard < 20:
            if at.kind == "category":
                return at.element
            at, guard = by_id.get(at.parentId or ""), guard + 1
        return None

    return [n for n in nodes if n.kind == "plotline" and element(n) == "setting"]


def _places(pf: ProjectFile) -> None:
    by_name = {}
    for line in setting_plotlines(pf.plot.nodes):
        by_name.setdefault(line.title.strip().casefold(), line.id)
    for scene in pf.outline.nodes:
        name = scene.location.strip().casefold()
        if scene.kind == "scene" and name and name in by_name:
            if not scene.placeIds:
                scene.placeIds = [by_name[name]]
            scene.location = ""


def _titles(outline: Outline) -> None:
    for node in list(outline.walk()):
        if node.kind not in ("scene", "moment") or node.freeDraft:
            continue
        text = "\n\n".join(t.strip() for t in (node.synopsis, node.action) if t.strip())
        if not text:
            continue
        if not node.title.strip() and "\n" not in text and len(text) <= TITLE_FROM_TEXT:
            node.title = text
        else:
            home = outline.above(node.parentId, "act", "chapter") or outline.by_id.get(node.parentId or "")
            if home is None:  # on its own at the top: there is no description to take it
                continue
            said = f"{node.title.strip()}: {text}" if node.title.strip() else text
            home.synopsis = f"{home.synopsis.rstrip()}\n\n{said}" if home.synopsis.strip() else said
        node.synopsis = ""
        node.action = ""


def _pins(pf: ProjectFile, outline: Outline) -> None:
    from .export_content import sentence_ranges

    for point in pf.plot.nodes:
        for placement in point.placements:
            paragraph, sentence = placement.paragraphIndex, placement.sentenceIndex
            placement.paragraphIndex = placement.sentenceIndex = None
            moment = outline.by_id.get(placement.targetId)
            if paragraph is None or moment is None or moment.kind != "moment":
                continue
            key = draft_key(outline, moment)
            drafts = pf.drafts.get(key)
            body = drafts.moments[moment.id].body if drafts and moment.id in drafts.moments else ""
            ranges = sentence_ranges(body)
            if not ranges:
                continue
            # A paragraph or a sentence past the end of the text is its last one, as the Writer showed it.
            paragraph = min(paragraph, ranges[-1][0])
            here = [r for r in ranges if r[0] == paragraph]
            _, _, start, end = here[min(sentence or 0, len(here) - 1)]
            pf.marks.append(DraftMark(
                id=f"pin_{point.id}_{placement.id}"[:80], kind="pin", chapterId=key, momentId=moment.id, start=start, end=end,
                snippet=body[start:end][:2000], plotpointId=point.id,
            ))


def draft_key(outline: Outline, moment: OutlineNode) -> str:
    """The key a moment's draft is kept under: its chapter's id; the book's for a book's free draft, its own for the project's."""
    chapter = outline.above(moment.parentId, "chapter")
    return chapter.id if chapter is not None else moment.parentId or moment.id


def _footnotes(pf: ProjectFile, outline: Outline) -> None:
    from .export_content import sentence_ranges

    for chapter_id, notes in list(pf.chapterNotes.items()):
        if not notes.footnotes or chapter_id not in outline.by_id:
            continue
        drafts = pf.drafts.get(chapter_id)
        # The sentences of the chapter, by the paragraph counted across it, as a footnote counts them.
        where: dict[tuple[int, int], tuple[str, int, int]] = {}
        first = 0
        for moment in (n for n in outline.walk(chapter_id) if n.kind == "moment"):
            ranges = sentence_ranges(drafts.moments[moment.id].body) if drafts and moment.id in drafts.moments else []
            for paragraph, sentence, start, end in ranges:
                where[(first + paragraph, sentence)] = (moment.id, start, end)
            first += ranges[-1][0] + 1 if ranges else 0
        left = []
        for note in notes.footnotes:
            at = where.get((note.paragraph, note.sentence))
            if at is None:  # its sentence is not there: kept as it was
                left.append(note)
                continue
            moment_id, start, end = at
            words = f"{note.title.strip()}. {note.text.strip()}" if note.title.strip() and note.text.strip() else note.title.strip() or note.text.strip()
            pf.marks.append(DraftMark(
                id=f"fn_{note.id}"[:80], kind="footnote", chapterId=chapter_id, momentId=moment_id, start=start, end=end,
                snippet=drafts.moments[moment_id].body[start:end][:2000], text=words, published=note.published,
            ))
        notes.footnotes = left
        if not notes.footnotes and not notes.flags:
            del pf.chapterNotes[chapter_id]


def _appearances(pf: ProjectFile, outline: Outline) -> None:
    line_of: dict[tuple[str, str], PlotNode] = {}
    for node in pf.plot.nodes:
        if node.kind == "plotline":
            for field in ("characterId", "itemId"):
                if getattr(node, field):
                    line_of[(field, getattr(node, field))] = node
    wanted: list[tuple[PlotNode, list[str]]] = []
    for character in pf.characters.values():
        if ("characterId", character.id) in line_of:
            wanted.append((line_of[("characterId", character.id)], character.appearances))
    for item in pf.items.values():
        if ("itemId", item.id) in line_of:
            wanted.append((line_of[("itemId", item.id)], [h.at for h in item.holdings]))
    for line, at in wanted:
        targets: list[str] = []
        for node_id in at:
            target = placeable(outline, node_id) if node_id else None
            if target is not None and target not in targets:
                targets.append(target)
        if not targets:
            continue
        field_id = f"{line.id}-f-appears"
        if not any(d.id == field_id for d in line.customFieldDefs):
            line.customFieldDefs.append(PlotCustomFieldDef(id=field_id, name=APPEARS))
        order = max((n.order for n in pf.plot.nodes if n.parentId == line.id), default=-1) + 1
        for k in range(0, len(targets), PLOT_MAX_PLACEMENTS):
            point_id = f"{line.id}-p-appears" + (f"-{k // PLOT_MAX_PLACEMENTS + 1}" if k else "")
            pf.plot.nodes.append(PlotNode(
                id=point_id, kind="plotpoint", parentId=line.id, order=order, title=APPEARS, fieldId=field_id,
                placements=[PlotPlacement(id=f"{point_id}@{t}", targetId=t) for t in targets[k:k + PLOT_MAX_PLACEMENTS]],
            ))
            order += 1


def _placements(pf: ProjectFile, outline: Outline) -> None:
    for point in pf.plot.nodes:
        kept: list[PlotPlacement] = []
        for placement in point.placements:
            target = placeable(outline, placement.targetId)
            if target is None:
                # On something that is gone: left as it is, as the Writer does. On a book's or the project's free draft: there is no chapter to be on.
                if placement.targetId not in outline.by_id:
                    kept.append(placement)
                continue
            if any(k.targetId == target for k in kept):
                continue
            placement.targetId = target
            kept.append(placement)
        point.placements = kept


def _plotlines(pf: ProjectFile, outline: Outline) -> None:
    lines = {n.id for n in pf.plot.nodes if n.kind == "plotline"}
    for point in pf.plot.nodes:
        if point.kind != "plotpoint" or point.parentId not in lines:
            continue
        for placement in point.placements:
            chapter = outline.above(placement.targetId, "chapter")
            if chapter is not None and point.parentId not in relevant_plotlines(outline, chapter):
                chapter.plotlineOffIds = [i for i in chapter.plotlineOffIds if i != point.parentId]
                chapter.plotlineIds.append(point.parentId)


def checklists_from_plan(planner: Planner) -> bool:
    """Milestones, processes and exercises as checklists. True when there were any. (The writer's project template, a plan of its own, goes through
    this too.)"""
    if not (planner.milestones or planner.processes or planner.exercises):
        return False
    taken = {i.id for i in planner.items}
    order = max((c.order for c in planner.checklists), default=-1) + 1
    lists: dict[str, Checklist] = {c.id: c for c in planner.checklists}

    def add_list(list_id: str, **fields) -> Checklist:
        nonlocal order
        if list_id not in lists:
            made = Checklist(id=list_id, order=order, **fields)
            order += 1
            lists[list_id] = made
            planner.checklists.append(made)
        return lists[list_id]

    def free(item_id: str) -> str:
        while item_id in taken:
            item_id = f"{item_id}_x"
        taken.add(item_id)
        return item_id

    phases = {p.id: p for p in planner.phases}
    list_of_milestone: dict[str, str] = {}
    for milestone in sorted(planner.milestones, key=lambda m: m.order):
        phase = phases.get(milestone.phaseId or "")
        home = add_list(f"list_{phase.id}" if phase else "list_milestones", name=(phase.title if phase else "") or "Milestones", phaseId=phase.id if phase else None)
        list_of_milestone[milestone.id] = home.id
        planner.items.append(PlanItem(
            id=free(milestone.id), label=milestone.title, notes=milestone.result, priority="none", dueDate=milestone.date,
            doneOn=(milestone.doneOn or milestone.date or planner.timelineStart or "1970-01-01") if milestone.done else None,
            phaseId=milestone.phaseId, listId=home.id, order=milestone.order,
        ))
    for item in planner.items:
        if item.listId is None and item.milestoneId in list_of_milestone:
            item.listId = list_of_milestone[item.milestoneId]
    for process in planner.processes:
        home = add_list(f"list_{process.id}", name=process.title, description=process.description, reusable=True,
                        ordered=any(g.ordered and len(g.steps) > 1 for g in process.groups), phaseId=next(iter(process.phaseIds), None))
        steps = [s for g in process.groups for s in g.steps]
        for k, step in enumerate(steps):
            planner.items.append(PlanItem(
                id=free(step.id), label=step.label, priority="none", estimateMinutes=step.estimateMinutes, facet=step.facet, listId=home.id, order=k,
            ))
    for k, exercise in enumerate(planner.exercises):
        home = add_list(EXERCISES_LIST, name="Writing exercises")
        planner.items.append(PlanItem(
            id=free(exercise.id), label=exercise.title or exercise.description[:200] or "Exercise", notes=exercise.description, priority="none",
            estimateMinutes=exercise.durationMinutes, exercise=True, perWeek=exercise.perWeek, timesDone=exercise.timesDone,
            lastDone=exercise.lastDone, listId=home.id, order=k,
        ))
    planner.milestones, planner.processes, planner.exercises = [], [], []
    return True


def upgrade_project(pf: ProjectFile) -> bool:
    """The bookcase's rules applied to a project just read from a file older than them; marks it to be written back."""
    if not enabled() or pf.schemaVersion >= BOOKCASE_FILE_VERSION:
        return False
    if pf._unreadable.get("outline") is not None or pf._unreadable.get("plot") is not None:
        return False
    before = pf.model_dump(mode="json")
    _subjects(pf)
    outline = Outline(pf.outline.nodes)
    _places(pf)
    _titles(outline)
    _pins(pf, outline)
    _footnotes(pf, outline)
    _appearances(pf, outline)
    _placements(pf, outline)
    _plotlines(pf, outline)
    if pf._unreadable.get("planner") is None:
        checklists_from_plan(pf.planner)
    settings = pf.index.settings
    if settings.draftFormat is None:
        # The project's text takes the look of its first book that has one.
        settings.draftFormat = next((b.previewFormat.model_copy() for b in outline.walk() if b.kind == "book" and b.previewFormat), None)
    changed = pf.model_dump(mode="json") != before
    if changed:
        pf._story_upgraded = True
    return changed
