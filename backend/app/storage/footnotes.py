"""A chapter's footnotes as an export or an edition reads them: by paragraph and sentence, counted across the chapter. They are marks on the text
(DraftMark) since the Writer as a bookcase; the author's notes from before it (ChapterAuthorNotes) are read beside them."""
from __future__ import annotations

from .schema import AuthorFootnote, ProjectFile

TITLE_MAX = 120


def chapter_footnotes(pf: ProjectFile, chapter_id: str, bodies: list[tuple[str, str]]) -> list[AuthorFootnote]:
    """The footnotes of a chapter. `bodies`: its moments' ids and texts, in outline order."""
    from .export_content import sentence_ranges

    notes = pf.chapterNotes.get(chapter_id)
    out = list(notes.footnotes) if notes else []
    marks = [m for m in pf.marks if m.kind == "footnote" and m.chapterId == chapter_id and not m.stale and m.text.strip()]
    first = 0
    for moment_id, body in bodies:
        ranges = sentence_ranges(body)
        for mark in sorted((m for m in marks if m.momentId == moment_id), key=lambda m: (m.start, m.createdAt)):
            # The sentence the marked passage ends in, as its number follows it.
            at = next((r for r in ranges if r[3] >= mark.end), ranges[-1] if ranges else None)
            if at is not None:
                out.append(AuthorFootnote(id=mark.id, paragraph=first + at[0], sentence=at[1], title="", text=mark.text[:2000], published=mark.published))
        first += ranges[-1][0] + 1 if ranges else 0
    return out
