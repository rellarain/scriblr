"""Structure guides that are not built in (the Writer as a desk, roadmap D11): the writer's own, and the ones the admin publishes for every writer.
Kept beside the account, not in a project, at <app-data>/guides.json. A guide is a named list of beats, each at a share of a book; it is only
ever looked at (laid over a book's chapters as markers), so nothing here touches a project. The built-in set is the frontend's
(`frontend/src/lib/desk/guides.ts`), whose `cleanGuide` is the same rule as `clean` here.
"""

import threading
from pathlib import Path
from typing import Callable, Optional

from pydantic import BaseModel, Field

from . import project_store

GUIDE_MAX_BEATS = 40
GUIDES_MAX = 60

_lock = threading.RLock()


class GuideBeat(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(default="", max_length=120)
    # Where in the book, as a share of its words (0 the first, 1 the last); a stretch also says where it ends.
    at: float = 0
    to: Optional[float] = None
    about: str = Field(default="", max_length=500)


class Guide(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(default="", max_length=120)
    about: str = Field(default="", max_length=500)
    beats: list[GuideBeat] = Field(default_factory=list, max_length=200)


class AdminGuide(Guide):
    # Offered to every writer once it is published; a draft until then.
    published: bool = False


class GuideFile(BaseModel):
    writer: list[Guide] = Field(default_factory=list)
    admin: list[AdminGuide] = Field(default_factory=list)


def _path(root: Path) -> Path:
    return root / "guides.json"


def _share(n: float) -> float:
    return min(1.0, max(0.0, n if n == n else 0.0))  # (n != n: not a number)


def clean(guide: Guide) -> None:
    """A guide as it is kept: its beats named, inside the book, in order, a stretch ending after it starts, and not too many."""
    guide.name = guide.name.strip()
    beats: list[GuideBeat] = []
    for b in guide.beats:
        b.name = b.name.strip()
        if not b.name:
            continue
        b.at = _share(b.at)
        b.to = _share(b.to) if b.to is not None else None
        if b.to is not None and b.to <= b.at:
            b.to = None
        beats.append(b)
    # (A stable sort: beats at the same place stay in the order they were written.)
    beats.sort(key=lambda b: b.at)
    guide.beats = beats[:GUIDE_MAX_BEATS]


def _kept(guides: list) -> list:
    """Named guides, each id once (the first), cleaned."""
    out, seen = [], set()
    for g in guides:
        clean(g)
        if not g.name or g.id in seen:
            continue
        seen.add(g.id)
        out.append(g)
    return out[:GUIDES_MAX]


def load(root: Path) -> GuideFile:
    with _lock:
        path = _path(root)
        if not path.exists():
            return GuideFile()
        try:
            return project_store._read_shard(path, GuideFile)
        except project_store.ShardCorruptError:
            # (The file as it was is kept beside it; the guides start again.)
            return GuideFile()


def _mutate(root: Path, change: Callable[[GuideFile], None]) -> GuideFile:
    with _lock:
        file = load(root)
        change(file)
        root.mkdir(parents=True, exist_ok=True)
        project_store._write_shard(root, _path(root), file)
        return file


def save_writer(root: Path, guides: list[Guide]) -> GuideFile:
    def _do(file: GuideFile) -> None:
        file.writer = _kept(guides)

    return _mutate(root, _do)


def save_admin(root: Path, guides: list[AdminGuide]) -> GuideFile:
    def _do(file: GuideFile) -> None:
        file.admin = _kept(guides)

    return _mutate(root, _do)
