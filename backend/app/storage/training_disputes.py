"""Disputes (LUI L7): a learner who thinks an answer marked wrong should count disputes it with a rationale; an instructor approves or declines it.

Approved, the answer becomes an accepted answer of its question (`! overcome {50%}`, with the instructor's rationale under it as `!!`), and every kept
attempt that gave it (and the latest answer to the question) is re-scored. Declined, it is written under the question as an answer that earns nothing
(`! overcome {0%}`), with the explanation as its `!!`: shown to anyone who gives that answer. Pure helpers: the markup edit, the answer matching (as
the frontend's `lib/markup/answers.ts`: capitals, punctuation and accents aside, small typos allowed) and the re-scoring.
"""

from __future__ import annotations

import math
import re
import unicodedata
from typing import Iterable, Optional

from . import markup_convert

_QUESTION = re.compile(r"^\s*\?{4}#([A-Za-z0-9_-]+)")


def normalize_answer(text: str) -> str:
    t = unicodedata.normalize("NFKD", text)
    t = "".join(c for c in t if not ("̀" <= c <= "ͯ"))
    t = t.lower()
    t = "".join(" " if unicodedata.category(c)[0] in "PS" else c for c in t)
    return " ".join(t.split())


def edit_distance(a: str, b: str) -> int:
    """Optimal string alignment: letters added, taken away, changed or swapped with the next."""
    d = [[i if j == 0 else j if i == 0 else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[len(a)][len(b)]


def allowed_typos(answer: str) -> int:
    n = len(answer)
    return 0 if n < 5 else 1 if n < 10 else 2


def same_answer(given: str, accepted: str) -> bool:
    """Whether a typed answer counts as an accepted one (as the frontend matches them)."""
    said, want = normalize_answer(given), normalize_answer(accepted)
    return bool(said) and bool(want) and edit_distance(said, want) <= allowed_typos(want)


def _one_line(text: str) -> str:
    return " ".join(text.split())


def _answer_line(answer: str, credit: float) -> str:
    words = markup_convert.plain_to_markup(_one_line(answer))  # the same characters, read as words
    pct = round(credit * 100)
    return f"! {words}" if pct >= 100 else f"! {words} {{{pct}%}}"


def add_answer(text: str, question_id: str, answer: str, credit: float, why: str) -> Optional[str]:
    """The markup with an answer added under a question (by its id): after its last check line, with `why` under it. None when the question is
    not in the text."""
    lines = text.split("\n")
    start = next((i for i, line in enumerate(lines) if (m := _QUESTION.match(line)) and m.group(1) == question_id and not line.lstrip().startswith("?????")), None)
    if start is None:
        return None
    last = start
    for j in range(start + 1, len(lines)):
        s = lines[j].strip()
        if not s:
            continue
        if s.startswith("????") or s[0] not in "?!":
            break
        last = j
    added = [_answer_line(answer, credit)] + ([f"!! {_one_line(why)}"] if why.strip() else [])
    return "\n".join(lines[: last + 1] + added + lines[last + 1:])


def rescore(credits: Iterable[Optional[float]]) -> float:
    """A sitting's score from its answers' credits (0-100, to a tenth): the mean of the scored ones; free writing alone scores 100."""
    scored = [c for c in credits if c is not None]
    if not scored:
        return 100.0
    return math.floor(sum(scored) / len(scored) * 1000 + 0.5) / 10  # as Math.round
