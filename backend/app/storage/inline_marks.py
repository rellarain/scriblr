"""Bold and italic in a draft's plain text (the desk, roadmap D1 and D4): `*italic*`, `**bold**`, `***both***`, and `\\*` for an asterisk itself.

The text stays plain: the two styles are markup inside a paragraph, read the same way here (for exports) and in the frontend
(`frontend/src/lib/desk/inlineMarks.ts`, which has the same tests). The desk's editor writes them (D4); the exports read them from D9.

The rule, so that a stray asterisk stays an asterisk. A run of one, two or three asterisks is a switch: one is italic, two bold, three both. It turns a
style on when what follows it is not a space, and off when the style is on and what comes before it is not a space; each style is read on its own, so
bold may start inside italic and end after it. A switch that can do neither is text, a run of four or more is text, and a style turned on and never off
in its paragraph is not a style: its asterisks are text. A line that is only `***` is a scene break and never reaches here.
"""

from __future__ import annotations

from typing import NamedTuple


class Run(NamedTuple):
    text: str
    bold: bool = False
    italic: bool = False


_STYLES = {1: ("italic",), 2: ("bold",), 3: ("bold", "italic")}
_WIDTH = {"bold": 2, "italic": 1}
# Within one run: what turns off comes first, what turns on last (next to the words it starts), what is text between them.
_ROLE = {"off": 0, "text": 1, "on": 2}


def runs(text: str) -> list[Run]:
    """A paragraph as runs of text, each bold, italic, both or neither. Markup that does not pair up is given back as text."""
    # parts: [kind, words, style]; kind "text", or "on"/"off" of a style
    parts: list[list] = []
    on = {"bold": -1, "italic": -1}  # the part that turned it on (none: it is off)
    buf: list[str] = []

    def words() -> None:
        if buf:
            parts.append(["text", "".join(buf), None])
            buf.clear()

    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "\\" and i + 1 < len(text) and text[i + 1] == "*":
            buf.append("*")
            i += 2
            continue
        if ch != "*":
            buf.append(ch)
            i += 1
            continue
        j = i
        while j < len(text) and text[j] == "*":
            j += 1
        if j - i > 3:
            buf.append(text[i:j])
        else:
            can_close = i > 0 and not text[i - 1].isspace()
            can_open = j < len(text) and not text[j].isspace()
            made = [
                (style, "off" if on[style] >= 0 and can_close else "on" if on[style] < 0 and can_open else "text")
                for style in _STYLES[j - i]
            ]
            # (Italic is the outer one of three: first when both start, last when both end.)
            made.sort(key=lambda m: (_ROLE[m[1]], _WIDTH[m[0]] if m[1] == "on" else -_WIDTH[m[0]]))
            for style, kind in made:
                # (Words first, so that a style's own asterisks, should they turn out to be text, stay where they were.)
                words()
                if kind != "text":
                    on[style] = len(parts) if kind == "on" else -1
                parts.append([kind, "*" * _WIDTH[style], style])
        i = j
    words()
    for index in on.values():  # turned on and never off: its asterisks are text
        if index >= 0:
            parts[index][0] = "text"

    out: list[Run] = []
    now = {"bold": False, "italic": False}
    for kind, value, style in parts:
        if kind != "text":
            now[style] = kind == "on"
        elif out and out[-1].bold == now["bold"] and out[-1].italic == now["italic"]:
            out[-1] = Run(out[-1].text + value, now["bold"], now["italic"])
        else:
            out.append(Run(value, now["bold"], now["italic"]))
    return out


def plain(text: str) -> str:
    """The paragraph's words without its markup, as a reader sees them (for counting words and for an export that has no styles)."""
    return "".join(run.text for run in runs(text))
