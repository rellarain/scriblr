"""Practice checks on a learner's course project (LUI L5).

An article's practice applies it to the learner's course project: a writing course's checks count what is in its Writer project (the outline's
nodes of a kind, the plot's plotlines, plotpoints, plotpoints placed on a moment and nodes with keywords, the draft's words and manual revisions,
and characters, maps and items with fields filled), each optionally inside what is titled `within`; a reading course's checks count the notes and
highlights the learner made in the book chosen for the course, optionally in one chapter. Pure: the project file and the notes are passed in.
"""

from __future__ import annotations

import re
from collections import defaultdict
from typing import Any, Iterable, Optional, Protocol

from .reader_schema import Note
from .schema import ProjectFile
from .training_schema import PracticeCheck


class _Node(Protocol):
    id: str
    parentId: Optional[str]
    title: str


def _norm(text: str) -> str:
    return " ".join(text.lower().split())


def _inside(nodes: Iterable[_Node], title: str) -> Optional[set[str]]:
    """The ids of everything under a node titled `title` (any of them); None when `title` is empty (anywhere)."""
    if not title.strip():
        return None
    nodes = list(nodes)
    children: dict[str, list[str]] = defaultdict(list)
    for n in nodes:
        if n.parentId:
            children[n.parentId].append(n.id)
    stack = [n.id for n in nodes if _norm(n.title) == _norm(title)]
    out: set[str] = set()
    while stack:
        for child in children[stack.pop()]:
            if child not in out:
                out.add(child)
                stack.append(child)
    return out


def _filled(doc: Any, field: str, texts: Optional[dict[str, str]] = None) -> bool:
    """Whether a character, map or item has a field filled: one of its own (a character's profile, by name: Goal, Fear) or one the author added
    (a character's custom field, by its label). `texts` (R3) is what a character's sheet says in words (character_rules.sheet_texts), where the
    profile's texts are kept now."""
    key = re.sub(r"\s+", "", field).lower()
    if texts and (texts.get(key, "").strip() or texts.get(f"field:{_norm(field)}", "").strip()):
        return True
    profile = getattr(doc, "profile", None)
    for holder in (profile, doc):
        if holder is None:
            continue
        for name, value in vars(holder).items():
            if name.lower() == key and isinstance(value, str) and value.strip():
                return True
    if profile is not None:
        return any(_norm(f.label) == _norm(field) and f.value.strip() for f in getattr(profile, "fields", []))
    return False


def count_in_project(pf: ProjectFile, check: PracticeCheck) -> int:
    """How much of what a writing course's check counts the project has."""
    if check.area == "outline":
        nodes = pf.outline.nodes
        inside = _inside(nodes, check.within)
        return sum(1 for n in nodes if n.kind == check.what and (inside is None or n.id in inside))
    if check.area == "plot":
        nodes = pf.plot.nodes
        inside = _inside(nodes, check.within)
        scope = [n for n in nodes if inside is None or n.id in inside]
        if check.what == "plotline":
            return sum(1 for n in scope if n.kind == "plotline")
        if check.what == "plotpoint":
            return sum(1 for n in scope if n.kind == "plotpoint")
        if check.what == "placed":
            return sum(1 for n in scope if n.kind == "plotpoint" and n.placements)
        if check.what == "keyword":
            wanted = {_norm(k) for k in check.fields if k.strip()}
            return sum(1 for n in scope if wanted and wanted <= {_norm(k) for k in n.keywords})
        return 0
    if check.area == "draft":
        outline = pf.outline.nodes
        inside = _inside(outline, check.within)
        titled = {n.id for n in outline if check.within.strip() and _norm(n.title) == _norm(check.within)}
        if check.what == "words":
            moments = None if inside is None else inside | titled
            return sum(m.wordCount for chapter in pf.drafts.values() for mid, m in chapter.moments.items() if moments is None or mid in moments)
        if check.what == "revision":
            chapters = None if inside is None else inside | titled
            return sum(1 for cid, snaps in pf.revisions.items() for s in snaps if s.trigger == "manual" and (chapters is None or cid in chapters))
        return 0
    if check.area == "world":
        docs: Iterable[Any] = {"character": pf.characters, "map": pf.maps, "item": pf.items}.get(check.what, {}).values()
        if check.what == "character":
            from .character_rules import sheet_texts

            return sum(1 for d in docs if all(_filled(d, f, sheet_texts(pf.plot.nodes, d.id)) for f in check.fields))
        return sum(1 for d in docs if all(_filled(d, f) for f in check.fields))
    return 0


def count_in_book(notes: Iterable[Note], book_id: Optional[str], check: PracticeCheck) -> int:
    """How many notes or highlights the learner made in a reading course's book (`within`: a chapter, by its number)."""
    if not book_id or check.area != "reader":
        return 0
    kind = "highlight" if check.what == "highlight" else "note"
    number = re.search(r"\d+", check.within)
    chapter = int(number.group()) if number else None
    return sum(1 for n in notes if n.bookId == book_id and n.kind == kind and (chapter is None or n.chapter == chapter))
