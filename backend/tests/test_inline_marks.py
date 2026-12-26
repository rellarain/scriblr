"""Bold and italic in a draft's plain text (the desk, D1). The cases are the frontend's too (frontend/src/lib/inlineMarks.test.ts)."""

import pytest

from app.storage.inline_marks import Run, plain, runs

# (the paragraph, its runs as (text, bold, italic))
CASES = [
    ("She knew it.", [("She knew it.", False, False)]),
    ("She *knew* it.", [("She ", False, False), ("knew", False, True), (" it.", False, False)]),
    ("She **knew** it.", [("She ", False, False), ("knew", True, False), (" it.", False, False)]),
    ("***Both*** at once", [("Both", True, True), (" at once", False, False)]),
    ("**bold *and both* bold**", [("bold ", True, False), ("and both", True, True), (" bold", True, False)]),
    ("*a **b***", [("a ", False, True), ("b", True, True)]),
    # each style on its own: bold may end inside italic, and one may follow the other at once
    ("***No**, she thought.*", [("No", True, True), (", she thought.", False, True)]),
    ("**b***i*", [("b", True, False), ("i", False, True)]),
    ("*a **b* c**", [("a ", False, True), ("b", True, True), (" c", True, False)]),
    ("**a*** b", [("a", True, False), ("* b", False, False)]),
    # a stray asterisk is an asterisk
    ("5 * 3 * 2", [("5 * 3 * 2", False, False)]),
    ("a note* here", [("a note* here", False, False)]),
    ("*never closed", [("*never closed", False, False)]),
    ("**never *closed", [("**never *closed", False, False)]),
    ("*closed* and *not", [("closed", False, True), (" and *not", False, False)]),
    # an asterisk said outright
    ("\\*not italic\\*", [("*not italic*", False, False)]),
    ("a \\* b *c*", [("a * b ", False, False), ("c", False, True)]),
    # four or more are text
    ("****", [("****", False, False)]),
    ("", []),
]


@pytest.mark.parametrize("text,expected", CASES)
def test_a_paragraph_is_read_as_its_runs(text: str, expected: list[tuple[str, bool, bool]]) -> None:
    assert runs(text) == [Run(*r) for r in expected]


def test_the_words_without_their_markup() -> None:
    assert plain("She **knew** it, and *turned* it over \\* anyway.") == "She knew it, and turned it over * anyway."
    assert plain("5 * 3 * 2") == "5 * 3 * 2"
