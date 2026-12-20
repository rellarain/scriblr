"""A book's word goal over its chapters (the Writer as a bookcase; the frontend's lib/wordGoals.ts has the same rules, with the estimates).

A chapter has its own goal or an estimate: the book's goal less the goals typed on chapters, shared among the chapters without one, counting the
larger of the book's chapter goal and the chapters it has. When every chapter has its own, the book's goal is their sum."""
from __future__ import annotations

from typing import Optional

from .schema import OutlineNode


def typed_sum(book: OutlineNode, chapters: list[OutlineNode]) -> Optional[int]:
    """The sum of the chapters' own goals when every chapter (and every planned one) has one; None while any has not."""
    goals = [c.wordCountGoal for c in chapters if c.wordCountGoal]
    return sum(goals) if goals and len(goals) == len(chapters) >= (book.chapterCountTarget or 0) else None


def book_goal(book: OutlineNode, chapters: list[OutlineNode]) -> int:
    """The words the book is to have (0 = no goal)."""
    total = typed_sum(book, chapters)
    return total if total is not None else book.wordCountGoal or 0
