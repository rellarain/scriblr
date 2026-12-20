"""Written text moved whole between the rows of the outline (the Writer as a bookcase): a chapter's text cut into its new scenes, the project's into
chapters, or the texts of a level that is switched off joined in what they were in. Every word is kept, in order, but for the pieces said to be left out (a
heading that became a title, the scene break a cut was made at), and what is on the text (pins, notes, footnotes, reactions, revision flags) goes with the
words it is on."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from . import draft_sessions, project_store as store
from .revision_flags import SNIPPET_MAX
from .schema import DraftChapter, DraftChapterMoment, FlagPassage, ProjectFile, utcnow
from .word_count import count_words

GAP = "\n\n"


class ArrangeError(ValueError):
    """What was asked would lose some text, or put it somewhere twice."""


@dataclass(frozen=True)
class Piece:
    chapter_id: str
    moment_id: str
    start: int
    end: int


@dataclass(frozen=True)
class Target:
    chapter_id: str
    moment_id: str
    pieces: list[Piece]


@dataclass(frozen=True)
class _Put:
    """A piece where it went: its words, without the blank space around them, from `start` to `end` of its old text, are at `at` in the new one."""

    start: int
    end: int
    chapter_id: str
    moment_id: str
    at: int


def _body(pf: ProjectFile, chapter_id: str, moment_id: str) -> str:
    chapter = pf.drafts.get(chapter_id)
    moment = chapter.moments.get(moment_id) if chapter is not None else None
    return moment.body if moment is not None else ""


def _check(bodies: dict[tuple[str, str], str], targets: list[Target], left_out: list[Piece], pf: ProjectFile) -> None:
    used: dict[tuple[str, str], list[tuple[int, int]]] = {key: [] for key in bodies}
    seen: set[tuple[str, str]] = set()
    for target in targets:
        key = (target.chapter_id, target.moment_id)
        if key in seen:
            raise ArrangeError("a text is named twice")
        seen.add(key)
        if key not in bodies and _body(pf, *key).strip():
            raise ArrangeError("a text that is there would be written over")
    for p in [*(p for t in targets for p in t.pieces), *left_out]:
        if not 0 <= p.start <= p.end <= len(bodies[(p.chapter_id, p.moment_id)]):
            raise ArrangeError("a piece is past the end of its text")
        used[(p.chapter_id, p.moment_id)].append((p.start, p.end))
    for key, body in bodies.items():
        at = 0
        for start, end in sorted(used[key]):
            if start < at:
                raise ArrangeError("two pieces have the same words")
            if body[at:start].strip():
                raise ArrangeError("some of the text would be lost")
            at = end
        if body[at:].strip():
            raise ArrangeError("some of the text would be lost")


def _moved(puts: list[_Put], start: int, end: int) -> tuple[str, str, int, int]:
    """Where a passage goes: with the piece its first character is in (the next one, when it is in the space between two)."""
    put = next((p for p in puts if start < p.end), puts[-1])
    length = put.end - put.start
    a = min(max(start - put.start, 0), length)
    b = min(max(end - put.start, a), length)
    return put.chapter_id, put.moment_id, put.at + a, put.at + b


def arrange(root: Path, project_id: str, targets: list[Target], left_out: list[Piece] | None = None) -> list[DraftChapter]:
    """Write each target's text out of the pieces named, joined by blank lines; a text whose pieces all went elsewhere is taken away. Gives back the chapters
    that changed. Raises ArrangeError, changing nothing, when a word would be lost or doubled."""
    with store.transaction(root, project_id) as pf:
        left_out = left_out or []
        sources = {(p.chapter_id, p.moment_id) for p in [*(p for t in targets for p in t.pieces), *left_out]}
        bodies = {key: _body(pf, *key) for key in sources}
        _check(bodies, targets, left_out, pf)
        chapters = {key[0] for key in sources} | {t.chapter_id for t in targets}
        before = {cid: store.load_draft_chapter(root, project_id, cid).model_copy(deep=True) for cid in chapters}

        new: dict[tuple[str, str], str] = {}
        puts: dict[tuple[str, str], list[_Put]] = {key: [] for key in sources}
        for target in targets:
            text = ""
            for p in target.pieces:
                raw = bodies[(p.chapter_id, p.moment_id)][p.start:p.end]
                words = raw.strip()
                if not words:
                    continue
                lead = p.start + len(raw) - len(raw.lstrip())
                text += GAP if text else ""
                puts[(p.chapter_id, p.moment_id)].append(_Put(lead, lead + len(words), target.chapter_id, target.moment_id, len(text)))
                text += words
            new[(target.chapter_id, target.moment_id)] = text
        for list_ in puts.values():
            list_.sort(key=lambda p: p.start)

        def _do(project: ProjectFile) -> None:
            now = utcnow()
            for cid, mid in sources - set(new):
                chapter = project.drafts.get(cid)
                if chapter is not None and chapter.moments.pop(mid, None) is not None:
                    chapter.updatedAt = now
                if mid in project.index.manifest.draftMoments:
                    project.index.manifest.draftMoments.remove(mid)
            for (cid, mid), text in new.items():
                chapter = project.drafts.setdefault(cid, DraftChapter(chapterId=cid, updatedAt=now))
                if not text and mid not in chapter.moments:
                    continue
                chapter.moments[mid] = DraftChapterMoment(body=text, wordCount=count_words(text), updatedAt=now)
                chapter.updatedAt = now
                if mid not in project.index.manifest.draftMoments:
                    project.index.manifest.draftMoments.append(mid)
            project.index.updatedAt = now

            def follow(passage, chapter_id: str) -> str:
                key = (chapter_id, passage.momentId)
                if key not in puts or not puts[key]:
                    return chapter_id
                cid, mid, start, end = _moved(puts[key], passage.start, passage.end)
                passage.momentId, passage.start, passage.end = mid, start, end
                if not passage.stale:
                    passage.snippet = new[(cid, mid)][start:end][:SNIPPET_MAX]
                return cid

            for flag in [*project.revisionFlags, *project.marks]:
                if flag.scope != "passage" or flag.chapterId is None or flag.momentId is None:
                    continue
                second = flag.mergeWith
                if isinstance(second, FlagPassage):
                    follow(second, flag.chapterId)
                flag.chapterId = follow(flag, flag.chapterId)

        store.mutate(root, project_id, _do)
        for cid in chapters:
            draft_sessions.record_session(root, project_id, cid, before[cid])
        return [store.load_draft_chapter(root, project_id, cid) for cid in sorted(chapters)]
