"""The Writer as a desk (roadmap D1; docs/requirements/wui-v1.md, The Writer as a desk): a version 17 project brought to version 18.

Written and tested, and NOT run yet: nothing calls `upgrade_project` and PROJECT_FILE_VERSION is still 17. It is turned on with the desk (D12),
when the store calls it on read as it calls the upgrades before it, and the file as it was is kept as project.json.v17.bak.

What it does, each part leaving alone what is already in the desk's form:

- a status said by hand in the bookcase's words becomes the desk's (idea: empty; outlined: sketched);
- a placement's awareness becomes its two answers, the reader knows and the characters know (front: both; back: the reader only; mid: the
  characters only; off: neither), with no characters picked out;
- a reaction of three becomes two (four reactions: like 1, love 2, dislike -1, hate -2);
- a note on a passage (a mark of kind "note") becomes a flag of type review on that passage, and a Scratchpad jotting becomes a flag of type review
  on the project, with its title and what it became; neither is left behind.
"""

from __future__ import annotations

from typing import Optional

from .schema import DESK_FILE_VERSION, LEGACY_UNIT_STATUS, DraftMark, ProjectFile, ProjectNote, RevisionFlag

# awareness -> (the reader knows, the characters know)
KNOWS = {"front": (True, True), "back": (True, False), "mid": (False, True), "off": (False, False)}
# The strongest reaction on either side.
MAX_REACTION = 2


def unit_status(status: Optional[str]) -> Optional[str]:
    """A status said by hand, in the desk's words."""
    return LEGACY_UNIT_STATUS.get(status, status) if status else None


def knows(awareness: Optional[str], reader: Optional[bool] = None, characters: Optional[bool] = None) -> tuple[bool, bool]:
    """Whether the reader and the characters know of a placed plotpoint: what was said outright, else what its old awareness says, else both."""
    old = KNOWS.get(awareness or "", (True, True))
    return (old[0] if reader is None else reader, old[1] if characters is None else characters)


def reaction(value: int) -> int:
    """One of four: like 1, love 2, dislike -1, hate -2."""
    return max(-MAX_REACTION, min(MAX_REACTION, value))


def note_flag(mark: DraftMark) -> RevisionFlag:
    """A note on a passage as the flag it becomes: of type review, on the same characters, open or resolved as it was."""
    return RevisionFlag(
        id=mark.id, scope="passage", type="review", note=mark.text, chapterId=mark.chapterId, momentId=mark.momentId, start=mark.start,
        end=mark.end, snippet=mark.snippet, stale=mark.stale, createdAt=mark.createdAt, resolvedAt=mark.resolvedAt,
    )


def jotting_flag(note: ProjectNote) -> RevisionFlag:
    """A Scratchpad jotting as the flag it becomes: a note on the project, of type review, with its title and what it became."""
    return RevisionFlag(id=note.id, scope="project", type="review", title=note.title, note=note.body, became=note.became, createdAt=note.createdAt)


def _statuses(pf: ProjectFile) -> bool:
    changed = False
    for node in pf.outline.nodes:
        new = unit_status(node.status)
        if new != node.status:
            node.status = new  # type: ignore[assignment]
            changed = True
    return changed


def _awareness(pf: ProjectFile) -> bool:
    changed = False
    for node in pf.plot.nodes:
        for placement in node.placements:
            if placement.awareness is None:
                continue
            placement.readerKnows, placement.charactersKnow = knows(placement.awareness, placement.readerKnows, placement.charactersKnow)
            placement.awareness = None
            changed = True
    return changed


def _reactions(pf: ProjectFile) -> bool:
    changed = False
    for mark in pf.marks:
        if mark.kind == "reaction" and reaction(mark.value) != mark.value:
            mark.value = reaction(mark.value)
            changed = True
    return changed


def _notes(pf: ProjectFile) -> bool:
    taken = {flag.id for flag in pf.revisionFlags}
    notes = [m for m in pf.marks if m.kind == "note"]
    jottings = sorted(pf.notes, key=lambda n: (n.order, n.createdAt))
    if not notes and not jottings:
        return False
    for flag in [note_flag(m) for m in notes] + [jotting_flag(n) for n in jottings]:
        # Nothing the writer wrote is dropped: a note whose id a flag already has is kept under an id of its own.
        n = 2
        base = flag.id
        while flag.id in taken:
            flag.id = f"{base}-{n}"
            n += 1
        pf.revisionFlags.append(flag)
        taken.add(flag.id)
    pf.marks = [m for m in pf.marks if m.kind != "note"]
    pf.notes = []
    return True


def upgrade_project(pf: ProjectFile) -> bool:
    """The desk's rules applied to a project read from a file older than them; marks it to be written back. Idempotent."""
    if pf.schemaVersion >= DESK_FILE_VERSION:
        return False
    if pf._unreadable.get("outline") is not None or pf._unreadable.get("plot") is not None:
        return False
    changed = [_statuses(pf), _awareness(pf), _reactions(pf), _notes(pf)]
    pf._desk_upgraded = True
    return any(changed)
