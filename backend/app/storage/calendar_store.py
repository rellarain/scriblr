"""The user's own blocks on the Schedule for the roles that have no planner of their own (UUI slice U5): %APPDATA%\\Scriblr\\calendar.json, a
sibling of account.json, reusing project_store's atomic write and quarantine-on-corruption helpers.

Writing has its planners (a project's in project.json, the account's in the settings store) and helper time its weeks in the support queues
(queues.py); this file holds the rest: **reading** (reading sessions, book club meetings), **learning** (study sessions, deadlines) and **admin**
(blocks of the admin's own). A block is shaped like a writing shift (a day, a start and end in 10-minute slots, and the same repeat, skipped days
and one-day changes), so the app reads and edits every role's blocks the same way; a deadline is a block for the whole day. The app replaces the
whole list when it changes one (as it does a planner)."""

import threading
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from . import project_store
from .schema import SLOTS_PER_DAY, Pause, Recurrence, ShiftOverride

CalendarRole = Literal["reading", "learning", "admin"]
BlockKind = Literal["session", "club", "study", "deadline", "block"]
BLOCKS_MAX = 1000

_lock = threading.RLock()


class RoleBlock(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    role: CalendarRole
    kind: BlockKind = "session"
    title: str = Field(default="", max_length=200)
    date: str  # the day of a one-off block, or the first day of a repeating one
    startSlot: int = Field(default=0, ge=0, lt=SLOTS_PER_DAY)
    endSlot: int = Field(default=6, gt=0, le=SLOTS_PER_DAY)
    allDay: bool = False
    recurrence: Optional[Recurrence] = None
    pauses: list[Pause] = Field(default_factory=list)
    skipped: list[str] = Field(default_factory=list)
    overrides: dict[str, ShiftOverride] = Field(default_factory=dict)
    note: str = Field(default="", max_length=1000)
    # The days a time of it was done (the global Schedule marks them; roadmap GS10).
    done: list[str] = Field(default_factory=list, max_length=2000)

    @field_validator("date")
    @classmethod
    def _day(cls, v: str) -> str:
        if len(v) != 10 or v[4] != "-" or v[7] != "-":
            raise ValueError("a date is YYYY-MM-DD")
        return v

    @model_validator(mode="after")
    def _check(self) -> "RoleBlock":
        if self.endSlot <= self.startSlot:
            raise ValueError("a block must end after it starts")
        return self


class CalendarFile(BaseModel):
    schemaVersion: int = 1
    blocks: list[RoleBlock] = Field(default_factory=list, max_length=BLOCKS_MAX)


def _path(app_root: Path) -> Path:
    return app_root / "calendar.json"


def load(app_root: Path) -> CalendarFile:
    path = _path(app_root)
    if not path.exists():
        return CalendarFile()
    try:
        return project_store._read_shard(path, CalendarFile)
    except project_store.ShardCorruptError:
        # Quarantined by the read; the schedule starts empty rather than blocking every interface's Schedule.
        return CalendarFile()


def replace(app_root: Path, blocks: list[RoleBlock]) -> CalendarFile:
    seen: set[str] = set()
    for b in blocks:
        if b.id in seen:
            raise ValueError(f"two blocks share the id {b.id}")
        seen.add(b.id)
    with _lock:
        file = CalendarFile(blocks=blocks)
        project_store._write_shard(app_root, _path(app_root), file)
        return file
