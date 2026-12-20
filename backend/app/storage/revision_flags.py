"""Revision flags on draft passages (and on the project), and the other marks on the draft (DraftMark: pins, notes, footnotes, reactions): keeping
each on its text while the text is edited. A mark has what a passage flag has for that, so the same rules move both."""

from difflib import SequenceMatcher

from typing import Sequence, Union

from .schema import DraftMark, FlagPassage, ProjectFile, RevisionFlag

Passage = Union[RevisionFlag, FlagPassage, DraftMark]

SNIPPET_MAX = 2000


def _map(opcodes, pos: int, new_length: int, side: str) -> tuple[int, str]:
    """Where character `pos` of the old text is in the new, and how it got there ('equal' = unchanged text)."""
    for tag, i1, i2, j1, j2 in opcodes:
        if i1 <= pos < i2:
            if tag == "equal":
                return j1 + (pos - i1), tag
            return (j1 if side == "start" else j2), tag
    return new_length, "end"


def _follow(opcodes, passage: Passage, new_body: str) -> bool:
    """Move one passage [start, end) with its text; a passage whose text is gone keeps its place and is marked stale. One already gone
    stays as it was, its words kept, for `rescue` to find. True if it changed."""
    if passage.stale:
        return False
    start, _ = _map(opcodes, passage.start, len(new_body), "start")
    if passage.end > passage.start:
        last, tag = _map(opcodes, passage.end - 1, len(new_body), "end")
        end = last + 1 if tag == "equal" else last
    else:
        end = start
    end = max(start, min(end, len(new_body)))
    start = min(start, len(new_body))
    stale = end <= start and passage.end > passage.start
    snippet = passage.snippet if stale else new_body[start:end][:SNIPPET_MAX]
    if (start, end, snippet, stale) == (passage.start, passage.end, passage.snippet, passage.stale):
        return False
    passage.start, passage.end, passage.snippet, passage.stale = start, end, snippet, stale
    return True


def reanchor(flags: Sequence[RevisionFlag | DraftMark], moment_id: str, old_body: str, new_body: str) -> bool:
    """Move the open passage flags and marks of a moment with its text, and the second passages of merge flags that are in it. True if any changed."""
    open_flags = [f for f in flags if f.scope == "passage" and f.resolvedAt is None]
    passages: list[Passage] = [f for f in open_flags if f.momentId == moment_id]
    passages += [f.mergeWith for f in open_flags if f.mergeWith is not None and f.mergeWith.momentId == moment_id]
    if not passages or old_body == new_body:
        return False
    opcodes = SequenceMatcher(None, old_body, new_body, autojunk=False).get_opcodes()
    changed = False
    for passage in passages:
        changed = _follow(opcodes, passage, new_body) or changed
    return changed


# A passage whose text is found again somewhere else only when it is long enough to be that text and not a common phrase.
FIND_ELSEWHERE_MIN = 12


def _occurrences(body: str, snippet: str) -> list[int]:
    out: list[int] = []
    at = body.find(snippet)
    while at >= 0:
        out.append(at)
        at = body.find(snippet, at + 1)
    return out


def _nearest(occurrences: list[int], near: int) -> int:
    return min(occurrences, key=lambda at: abs(at - near))


def settle(pf: ProjectFile, flag: RevisionFlag | DraftMark) -> None:
    """Put a passage flag that comes back open (reopened, or put back by Review's Undo or Redo) on its text as the text is now: it did not follow
    the edits while it was resolved or gone. Each passage stays where its text still is, else goes to the nearest copy of it in its moment, else is
    marked gone (a later save that brings the text back finds it, as rescue does)."""
    if flag.scope != "passage" or flag.resolvedAt is not None or flag.chapterId is None:
        return
    chapter = pf.drafts.get(flag.chapterId)
    passages: list[Passage] = [flag] + ([flag.mergeWith] if flag.mergeWith is not None else [])
    for passage in passages:
        if not passage.snippet or passage.momentId is None:
            continue
        moment = chapter.moments.get(passage.momentId) if chapter is not None else None
        body = moment.body if moment is not None else ""
        if body[passage.start:passage.start + len(passage.snippet)] == passage.snippet:
            passage.stale = False
            continue
        copies = _occurrences(body, passage.snippet)
        if copies:
            at = _nearest(copies, passage.start)
            passage.start, passage.end, passage.stale = at, at + len(passage.snippet), False
        else:
            passage.stale = True


def rescue(pf: ProjectFile, chapter_id: str, moment_id: str) -> bool:
    """Keep the open passage flags on their text when it moves as a whole (a paragraph moved up or down, or to another moment, by the Draft's
    paragraph tools). After a save of `moment_id`:
    - a flag of this moment whose text left the place it was followed to is put where the text now is in the moment (the nearest copy), or else
      where it alone appears in another moment of the chapter, or else of the project (the text at least FIND_ELSEWHERE_MIN characters long);
      a merge's second passage looks only in its own chapter, as a merge is within one chapter;
    - a flag marked gone anywhere in the project whose text now appears once in this moment comes back, here.
    True if any changed."""
    flags: list[RevisionFlag | DraftMark] = [*pf.revisionFlags, *pf.marks]
    bodies = {(cid, mid): m.body for cid, chapter in pf.drafts.items() for mid, m in chapter.moments.items()}
    here = bodies.get((chapter_id, moment_id), "")
    changed = False

    def place(passage: Passage, at: int) -> None:
        passage.start, passage.end, passage.stale = at, at + len(passage.snippet), False

    def elsewhere(snippet: str, same_chapter_only: bool) -> tuple[str, str, int] | None:
        if len(snippet) < FIND_ELSEWHERE_MIN:
            return None
        tiers = [[k for k in bodies if k[0] == chapter_id and k[1] != moment_id]]
        if not same_chapter_only:
            tiers.append([k for k in bodies if k[0] != chapter_id])
        for keys in tiers:
            found = [(k, at) for k in keys for at in _occurrences(bodies[k], snippet)]
            if len(found) == 1:
                (cid, mid), at = found[0]
                return cid, mid, at
            if found:
                return None  # more than one copy: no way to tell which is the flag's
        return None

    for flag in flags:
        if flag.scope != "passage" or flag.resolvedAt is not None:
            continue
        passages: list[tuple[Passage, bool]] = []
        if flag.momentId == moment_id and flag.chapterId == chapter_id:
            passages.append((flag, False))
        if flag.mergeWith is not None and flag.mergeWith.momentId == moment_id and flag.chapterId == chapter_id:
            passages.append((flag.mergeWith, True))
        for passage, is_second in passages:
            if not passage.snippet or here[passage.start:passage.start + len(passage.snippet)] == passage.snippet:
                continue
            copies = _occurrences(here, passage.snippet)
            if copies:
                place(passage, _nearest(copies, passage.start))
                changed = True
                continue
            found = elsewhere(passage.snippet, same_chapter_only=is_second)
            if found is None:
                if not passage.stale:
                    passage.stale = True
                    changed = True
                continue
            cid, mid, at = found
            if is_second:
                passage.momentId = mid
            else:
                flag.chapterId, flag.momentId = cid, mid
            place(passage, at)
            changed = True

    # Passages marked gone whose text turns up, once, in the moment just saved (a merge's second passage only within its chapter).
    for flag in flags:
        if flag.scope != "passage" or flag.resolvedAt is not None:
            continue
        if flag.stale and flag.snippet:
            if (flag.chapterId, flag.momentId) == (chapter_id, moment_id) or len(flag.snippet) >= FIND_ELSEWHERE_MIN:
                copies = _occurrences(here, flag.snippet)
                if len(copies) == 1:
                    flag.chapterId, flag.momentId = chapter_id, moment_id
                    place(flag, copies[0])
                    changed = True
        second = flag.mergeWith
        if second is not None and second.stale and second.snippet and flag.chapterId == chapter_id:
            if second.momentId == moment_id or len(second.snippet) >= FIND_ELSEWHERE_MIN:
                copies = _occurrences(here, second.snippet)
                if len(copies) == 1:
                    second.momentId = moment_id
                    place(second, copies[0])
                    changed = True
    return changed
