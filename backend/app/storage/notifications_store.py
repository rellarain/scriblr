"""The user's notifications (UUI slice U4): %APPDATA%\\Scriblr\\notifications.json, a sibling of account.json, reusing project_store's atomic
write and quarantine-on-corruption helpers.

Four kinds: **feedback** (staff's questions about your feedback, and where it stands now), **schedule** (a session about to start, or missed),
**requests** (applications, schedule changes and promotions, and their answers) and **goals** (a goal reached, a deadline near, a streak at risk,
an estimate slipping). Each is kept once, under a **key** that says what it is about (`feedback:question:<id>`, `schedule:soon:<shift>:<day>`),
so the same event never shows twice and a dismissed one never comes back. Feedback notices are worked out here, on read, from the feedback the
account sent; schedule and goal notices are worked out by the app (which has the planner's arithmetic) and posted. Each kind can be turned off.

Every mutation is a read-modify-write and FastAPI runs sync endpoints on a threadpool, so a module lock serializes them."""

import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, Field

from . import project_store

Kind = Literal["feedback", "schedule", "requests", "goals"]
KINDS: tuple[Kind, ...] = ("feedback", "schedule", "requests", "goals")
Page = Literal["writer", "reader", "learning", "user", "helper", "admin"]

KEY_MAX = 200
TEXT_MAX = 500
KEPT_MAX = 500  # notices kept, dismissed ones too (so they never come back); the oldest dismissed go first
SHOWN_MAX = 100

_lock = threading.RLock()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class NoticeOpen(BaseModel):
    """What a notice opens: a page of the app, and what on it (a feedback message, a project, a shift), with the button's words."""

    page: Page = "user"
    target: str = Field(default="", max_length=200)
    label: str = Field(default="Open", max_length=60)


class Notice(BaseModel):
    id: str = Field(max_length=60)
    key: str = Field(max_length=KEY_MAX)
    kind: Kind
    text: str = Field(max_length=TEXT_MAX)
    at: datetime
    open: NoticeOpen = Field(default_factory=NoticeOpen)
    read: bool = False
    dismissed: bool = False


class Kinds(BaseModel):
    feedback: bool = True
    schedule: bool = True
    requests: bool = True
    goals: bool = True


class NotificationsFile(BaseModel):
    schemaVersion: int = 1
    kinds: Kinds = Field(default_factory=Kinds)
    items: list[Notice] = Field(default_factory=list)


class NewNotice(BaseModel):
    """A notice the app posts (schedule and goals): kept under its key, once."""

    key: str = Field(min_length=1, max_length=KEY_MAX)
    kind: Kind
    text: str = Field(min_length=1, max_length=TEXT_MAX)
    open: NoticeOpen = Field(default_factory=NoticeOpen)
    at: Optional[datetime] = None


class NotificationsView(BaseModel):
    items: list[Notice]
    unread: int
    kinds: Kinds


class NoticeNotFoundError(Exception):
    pass


def _path(app_root: Path) -> Path:
    return app_root / "notifications.json"


def _load(app_root: Path) -> NotificationsFile:
    path = _path(app_root)
    if not path.exists():
        return NotificationsFile()
    try:
        return project_store._read_shard(path, NotificationsFile)
    except project_store.ShardCorruptError:
        # A corrupt file is quarantined by the read and the notices start again: nothing in them is the user's work.
        return NotificationsFile()


def _save(app_root: Path, file: NotificationsFile) -> None:
    dismissed = [n for n in file.items if n.dismissed]
    over = len(file.items) - KEPT_MAX
    if over > 0:
        drop = {id(n) for n in sorted(dismissed, key=lambda n: n.at)[:over]}
        file.items = [n for n in file.items if id(n) not in drop][-KEPT_MAX:]
    project_store._write_shard(app_root, _path(app_root), file)


def _upsert(file: NotificationsFile, notice: NewNotice) -> bool:
    """Keep a notice under its key: a new one unread; a known one keeps whether it was read or dismissed (its words may be brought up to date)."""
    for n in file.items:
        if n.key == notice.key:
            changed = n.text != notice.text or n.open != notice.open
            n.text, n.open = notice.text, notice.open
            return changed
    file.items.append(Notice(
        id=project_store.new_id("ntf"), key=notice.key, kind=notice.kind, text=notice.text, at=notice.at or _utcnow(), open=notice.open,
    ))
    return True


def view_of(file: NotificationsFile) -> NotificationsView:
    on = {k for k in KINDS if getattr(file.kinds, k)}
    shown = sorted((n for n in file.items if not n.dismissed and n.kind in on), key=lambda n: n.at, reverse=True)
    return NotificationsView(items=shown[:SHOWN_MAX], unread=sum(1 for n in shown if not n.read), kinds=file.kinds)


def _mutate(app_root: Path, change) -> NotificationsView:
    with _lock:
        file = _load(app_root)
        if change(file) is not False:
            _save(app_root, file)
        return view_of(file)


def refresh(app_root: Path, derived: list[NewNotice]) -> NotificationsView:
    """The notices, with those worked out on read (feedback) kept under their keys."""
    def change(file: NotificationsFile) -> bool:
        return any([_upsert(file, n) for n in derived])
    return _mutate(app_root, change)


def push(app_root: Path, notices: list[NewNotice]) -> NotificationsView:
    def change(file: NotificationsFile) -> bool:
        return any([_upsert(file, n) for n in notices])
    return _mutate(app_root, change)


def mark(app_root: Path, notice_id: str, read: Optional[bool], dismissed: Optional[bool]) -> NotificationsView:
    def change(file: NotificationsFile) -> None:
        for n in file.items:
            if n.id == notice_id:
                if read is not None:
                    n.read = read
                if dismissed is not None:
                    n.dismissed = dismissed
                    n.read = n.read or dismissed
                return
        raise NoticeNotFoundError(notice_id)
    return _mutate(app_root, change)


def read_all(app_root: Path, kind: Optional[Kind]) -> NotificationsView:
    def change(file: NotificationsFile) -> None:
        for n in file.items:
            if kind is None or n.kind == kind:
                n.read = True
    return _mutate(app_root, change)


def set_kinds(app_root: Path, kinds: Kinds) -> NotificationsView:
    def change(file: NotificationsFile) -> None:
        file.kinds = kinds
    return _mutate(app_root, change)


# ---- feedback, worked out on read ----

STATUS_WORDS = {
    "voting": "checked and in voting", "planned": "planned", "inProgress": "in progress", "done": "done", "declined": "declined",
}


def _short(text: str, n: int = 60) -> str:
    text = " ".join(text.split())
    return text if len(text) <= n else text[: n - 1].rstrip() + "…"


def feedback_notices(mine: dict) -> list[NewNotice]:
    """From what the account sent (feedback.mine's view): a notice for each question staff asked, and one each time a message moves on."""
    out: list[NewNotice] = []
    for m in mine.get("messages", []):
        about = _short(m["text"])
        target = NoticeOpen(page="user", target=f"feedback:{m['id']}", label="Open the feedback")
        for q in m.get("questions", []):
            if q.get("answer"):
                continue
            out.append(NewNotice(
                key=f"feedback:question:{q['id']}", kind="feedback", text=_short(f"Staff asked about your feedback “{about}”: {q['text']}", TEXT_MAX),
                open=NoticeOpen(page="user", target=f"feedback:{m['id']}", label="Answer"), at=datetime.fromisoformat(q["at"]),
            ))
        status = m.get("status")
        if status in STATUS_WORDS:
            note = f" ({_short(m['note'], 120)})" if m.get("note") else ""
            out.append(NewNotice(
                key=f"feedback:status:{m['id']}:{status}", kind="feedback", text=_short(f"Your feedback “{about}” is {STATUS_WORDS[status]}{note}.", TEXT_MAX),
                open=target,
            ))
    return out
