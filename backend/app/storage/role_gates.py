"""Role gates (LUI L8): a staff role's courses must be complete, and current, before someone is made that role.

A course names the staff roles it is needed for (`Course.roles`) and, for those, how long it lasts (`recertifyMonths`, 0: for good); past that the
holder recertifies by passing the post-test again. Someone's finished courses are the owner's own Learning progress (this machine's learner) or, for
anyone else on the roster, what is recorded there by hand (`Person.courses`). Making someone an admin, an instructor, a team's manager, a department's
director or a console's planner is refused while their role's courses are not all complete and current; the owner (universal access) is never held
back, and hiring is not gated (the roster shows what a new person still needs). Designer and Organizer courses are shown the same way; they gate once
those roles are given on the roster.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from . import training_store
from .schema import utcnow
from .training_schema import Course, TrainingContent

ROLES = ("helper", "admin", "instructor", "designer", "organizer", "manager", "director", "planner")
ROLE_WORD = {
    "helper": "Helper", "admin": "Admin", "instructor": "Instructor", "designer": "Designer", "organizer": "Organizer",
    "manager": "Manager", "director": "Director", "planner": "Planner",
}
OWNER_ID = "owner"
DAYS_A_MONTH = 30.437


class RoleGateError(ValueError):
    """Someone was to be made a role whose courses they have not all completed (or whose certification has lapsed)."""


def role_courses(content: TrainingContent, role: str) -> list[Course]:
    return [c for c in content.courses if role in c.roles]


def lapses(course: Course, finished: datetime) -> Optional[datetime]:
    """When a finished role course lapses (its holder recertifies), or None when it lasts."""
    if course.recertifyMonths <= 0:
        return None
    return finished + timedelta(days=round(course.recertifyMonths * DAYS_A_MONTH))


def _aware(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def finished_courses(root: Path, person_id: str, recorded: dict[str, datetime]) -> dict[str, datetime]:
    """A person's finished courses: the owner's from this machine's Learning, anyone else's as recorded on the roster."""
    if person_id == OWNER_ID:
        return dict(training_store.load_progress(root).completed)
    return dict(recorded)


def gaps(root: Path, person_id: str, recorded: dict[str, datetime], role: str, now: Optional[datetime] = None) -> list[str]:
    """The titles of the role's courses the person has not completed, or whose certification has lapsed. The owner has none."""
    if person_id == OWNER_ID:
        return []
    content = training_store.load_content(root)
    done = finished_courses(root, person_id, recorded)
    at = _aware(now or utcnow())
    out = []
    for c in role_courses(content, role):
        finished = done.get(c.id)
        until = lapses(c, _aware(finished)) if finished else None
        if finished is None or (until is not None and until <= at):
            out.append(c.title)
    return out


def _and(words: list[str]) -> str:
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def require(root: Path, person_id: str, recorded: dict[str, datetime], role: str, what: str) -> None:
    missing = gaps(root, person_id, recorded, role)
    if missing:
        raise RoleGateError(f"{what} needs {_and(missing)} complete (the {ROLE_WORD[role]} role’s courses; recorded on Monitor Training).")
