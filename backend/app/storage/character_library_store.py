"""Global (not project-scoped) storage for the character creator's library, at %APPDATA%\\Scriblr\\character-library.json.

Until the admin keeps a library of their own (the creator's editor, WUI slice C4), writers get the starter set: `app/seed/character_library.json`, which the
front end's `npm run creator-seed` writes from `writer/characters/creator/starterSet.ts`. A kept library made from an older seed gives way to a newer one for
now (C4 brings merging the admin's parts with a new seed); one that cannot be read gives way to the seed, so writers can always draw a character.
"""

import json
import sys
from functools import lru_cache
from pathlib import Path

from . import project_store
from .character_library_schema import CharacterLibrary


def _seed_path() -> Path:
    # A packaged app reads it from where PyInstaller unpacks the seed data (scriblr.spec).
    if hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS) / "app" / "seed" / "character_library.json"  # type: ignore[attr-defined]
    return Path(__file__).resolve().parent.parent / "seed" / "character_library.json"


@lru_cache(maxsize=1)
def seed_library() -> CharacterLibrary:
    return CharacterLibrary.model_validate(json.loads(_seed_path().read_text(encoding="utf-8")))


def _path(root: Path) -> Path:
    return root / "character-library.json"


def load_library(root: Path) -> CharacterLibrary:
    """The kept library, or the seed when there is none, it cannot be read, or it was made from an older seed."""
    seed = seed_library()
    path = _path(root)
    if not path.exists():
        return seed
    try:
        kept = project_store._read_shard(path, CharacterLibrary)
    except Exception:
        return seed
    return kept if kept.seedVersion >= seed.seedVersion else seed
