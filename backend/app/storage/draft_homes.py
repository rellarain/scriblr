"""Where a text is kept, and keeping every text there.

A project's texts are filed by chapter (`drafts[<home>].moments[<moment>]`). A text's home follows from where its moment is in the outline: its
chapter's id; with no chapter above it, what it is written in (a book's own text is filed under the book, a loose scene's under the scene); the
project's own under itself. The frontend asks for texts by that key (`bookcase/draft/pages.ts` `textOf`).

So when a node is moved to another chapter its texts have to move too, or they are asked for where they no longer are: the scene would show
empty after the project was opened again, its words still in the file under the old chapter. `settle` moves them, with what is marked on them
(marks and passage flags name the chapter too). It is run when the outline is saved, and before texts are read or one is saved, so a text
stranded by an earlier move comes back by itself. Nothing is ever overwritten: where a text's home already holds words of its own, the stray one
is left where it is.
"""

from __future__ import annotations

from pathlib import Path

from . import project_store as store
from .schema import DraftChapter, OutlineNode, ProjectFile, utcnow


def home_of(nodes_by_id: dict[str, OutlineNode], moment_id: str) -> str:
    """The key a text is kept under: its chapter's id; what it is written in when no chapter is above it; its own for the project's text."""
    current = nodes_by_id.get(moment_id)
    while current is not None and current.parentId:
        parent = nodes_by_id.get(current.parentId)
        if parent is None:
            break
        if parent.kind == "chapter":
            return parent.id
        current = parent
    node = nodes_by_id.get(moment_id)
    return (node.parentId if node is not None else None) or moment_id


def _strays(pf: ProjectFile) -> list[tuple[str, str, str]]:
    """The texts that are not at home, as (moment, the key it is under, its home), each once: the latest written of several."""
    by_id = {n.id: n for n in pf.outline.nodes}
    held: dict[str, list[str]] = {}
    for key, chapter in pf.drafts.items():
        for moment_id in chapter.moments:
            held.setdefault(moment_id, []).append(key)
    out: list[tuple[str, str, str]] = []
    for moment_id, keys in held.items():
        node = by_id.get(moment_id)
        if node is None or node.kind != "moment":
            continue  # not in the outline (removed, or not saved yet): left where it is
        home = home_of(by_id, moment_id)
        away = [k for k in keys if k != home]
        if not away:
            continue
        there = pf.drafts[home].moments.get(moment_id) if home in pf.drafts else None
        if there is not None and there.body.strip():
            continue  # its home has words of its own: nothing is overwritten
        worded = [k for k in away if pf.drafts[k].moments[moment_id].body.strip()]
        if not worded and there is not None:
            continue  # a blank one elsewhere is not worth moving over a blank one at home
        source = max(worded or away, key=lambda k: pf.drafts[k].moments[moment_id].updatedAt)
        out.append((moment_id, source, home))
    return out


def has_strays(pf: ProjectFile) -> bool:
    return bool(_strays(pf))


def settle(pf: ProjectFile) -> set[str]:
    """Every text moved to its home, with what is marked on it. Returns the keys whose texts changed (none: everything was at home)."""
    changed: set[str] = set()
    for moment_id, source, home in _strays(pf):
        entry = pf.drafts[source].moments.pop(moment_id)
        pf.drafts[source].updatedAt = utcnow()
        dest = pf.drafts.get(home)
        if dest is None:
            dest = pf.drafts[home] = DraftChapter(chapterId=home, updatedAt=utcnow())
        dest.moments[moment_id] = entry
        dest.updatedAt = utcnow()
        for mark in pf.marks:
            if mark.momentId == moment_id:
                mark.chapterId = home
        for flag in pf.revisionFlags:
            if flag.scope == "passage" and flag.momentId == moment_id:
                flag.chapterId = home
        changed.update((source, home))
    return changed


def settle_project(root: Path, project_id: str) -> set[str]:
    """`settle` on a project in the store (inside a transaction, the transaction's): written back only when something moved."""
    if not store.read_project(root, project_id, has_strays):
        return set()
    changed: set[str] = set()
    store.mutate(root, project_id, lambda pf: changed.update(settle(pf)))
    return changed
