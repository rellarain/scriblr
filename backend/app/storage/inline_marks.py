"""Bold and italic in a draft's plain text (the desk, roadmap D1): `*italic*`, `**bold**`, `***both***`, and `\\*` for an asterisk itself.

The text stays plain: the two styles are markup inside a paragraph, read the same way here (for exports) and in the frontend
(`frontend/src/lib/inlineMarks.ts`, which has the same tests). Not used by anything until the desk's editor writes them (D4) and the exports read
them (D9): today's texts are shown as they are.

The rule, so that a stray asterisk stays an asterisk: a run of one to three asterisks opens a style when what follows it is not a space, and closes
one when what comes before it is not a space; a style that is opened and never closed in its paragraph is not a style, and its asterisks are text.
A line that is only `***` is a scene break and never reaches here.
"""

from __future__ import annotations

from typing import NamedTuple


class Run(NamedTuple):
    text: str
    bold: bool = False
    italic: bool = False


def _tokens(text: str) -> list[tuple[str, str]]:
    """The paragraph as ("text", words) and ("stars", run) pieces; an escaped asterisk is text."""
    out: list[tuple[str, str]] = []
    buf: list[str] = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "\\" and i + 1 < len(text) and text[i + 1] == "*":
            buf.append("*")
            i += 2
        elif ch == "*":
            j = i
            while j < len(text) and text[j] == "*":
                j += 1
            if buf:
                out.append(("text", "".join(buf)))
                buf = []
            out.append(("stars", text[i:j]))
            i = j
        else:
            buf.append(ch)
            i += 1
    if buf:
        out.append(("text", "".join(buf)))
    return out


def runs(text: str) -> list[Run]:
    """A paragraph as runs of text, each bold, italic, both or neither. Markup that does not pair up is given back as text."""
    tokens = _tokens(text)
    # pieces: [kind, value]; kind "text", or "open"/"close" with value 1 (italic) or 2 (bold)
    pieces: list[list] = []
    stack: list[int] = []  # indexes into pieces of the openers not yet closed
    for n, (kind, value) in enumerate(tokens):
        if kind == "text":
            pieces.append(["text", value])
            continue
        before = tokens[n - 1][1][-1] if n > 0 else " "
        after = tokens[n + 1][1][0] if n + 1 < len(tokens) else " "
        can_close, can_open = not before.isspace(), not after.isspace()
        left = len(value)
        if left > 3:
            pieces.append(["text", value])
            continue
        while left and can_close and stack and pieces[stack[-1]][1] <= left:
            size = pieces[stack.pop()][1]
            pieces.append(["close", size])
            left -= size
        while left and can_open:
            size = 2 if left >= 2 else 1
            stack.append(len(pieces))
            pieces.append(["open", size])
            left -= size
        if left:
            pieces.append(["text", "*" * left])
    for index in stack:  # opened and never closed: its asterisks are text
        pieces[index] = ["text", "*" * pieces[index][1]]
    # A closer whose opener became text is text too: walk again, keeping only pairs.
    out: list[Run] = []
    open_sizes: list[int] = []
    for kind, value in pieces:
        if kind == "open":
            open_sizes.append(value)
        elif kind == "close":
            if open_sizes and open_sizes[-1] == value:
                open_sizes.pop()
            else:
                _add(out, "*" * value, open_sizes)
        else:
            _add(out, value, open_sizes)
    return out


def _add(out: list[Run], text: str, open_sizes: list[int]) -> None:
    if not text:
        return
    bold, italic = 2 in open_sizes, 1 in open_sizes
    if out and out[-1].bold == bold and out[-1].italic == italic:
        out[-1] = Run(out[-1].text + text, bold, italic)
    else:
        out.append(Run(text, bold, italic))


def plain(text: str) -> str:
    """The paragraph's words without its markup, as a reader sees them (for counting words and for an export that has no styles)."""
    return "".join(run.text for run in runs(text))
