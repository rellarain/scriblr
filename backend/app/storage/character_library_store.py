"""Global (not project-scoped) storage for the character creator's library: the starter set with the admin's changes over it.

The starter set is `app/seed/character_library.json`, which the front end's `npm run creator-seed` writes from `writer/characters/creator/starterSet.ts`. The
admin's editor (AUI > Designer, WUI slice C4) keeps its changes in %APPDATA%\\Scriblr\\character-library-edits.json: the parts and item pictures they added
or changed, and the ones they took out, as published (what writers draw with) and as a draft over that (not published yet). Since only the changes are kept, a
newer starter set comes in under them. A file that cannot be read is set aside and counts as no changes, so writers can always draw a character.
"""

import json
import sys
import threading
from functools import lru_cache
from pathlib import Path
from typing import Optional

from . import project_store
from .character_library_schema import CREATOR_MAX_ITEMS, CREATOR_MAX_PARTS, CharacterLibrary, CreatorEdits, CreatorLayer
from .schema import utcnow

_lock = threading.RLock()


def _seed_path() -> Path:
    # A packaged app reads it from where PyInstaller unpacks the seed data (scriblr.spec).
    if hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS) / "app" / "seed" / "character_library.json"  # type: ignore[attr-defined]
    return Path(__file__).resolve().parent.parent / "seed" / "character_library.json"


@lru_cache(maxsize=1)
def seed_library() -> CharacterLibrary:
    return CharacterLibrary.model_validate(json.loads(_seed_path().read_text(encoding="utf-8")))


def _path(root: Path) -> Path:
    return root / "character-library-edits.json"


def _merged(base: list, changed: list, removed: list[str], limit: int) -> list:
    """`base` with each of `changed` in place of the one of its id (or after them, a new one), and those of `removed` left out."""
    gone = set(removed)
    new = {x.id: x for x in changed}
    out = [new.pop(x.id, x) for x in base if x.id not in gone]
    out.extend(x for x in changed if x.id in new and x.id not in gone)
    return out[:limit]


def apply_layer(base: CharacterLibrary, layer: CreatorLayer) -> CharacterLibrary:
    """The library with a layer of the admin's changes over it."""
    return base.model_copy(update={
        "parts": _merged(base.parts, layer.parts, layer.removedParts, CREATOR_MAX_PARTS),
        "items": _merged(base.items, layer.items, layer.removedItems, CREATOR_MAX_ITEMS),
    })


def load_edits(root: Path) -> CreatorEdits:
    path = _path(root)
    if not path.exists():
        return CreatorEdits()
    try:
        return project_store._read_shard(path, CreatorEdits)
    except Exception:  # noqa: BLE001 - a file that cannot be read was set aside; writers get the starter set
        return CreatorEdits()


def load_library(root: Path) -> CharacterLibrary:
    """What writers draw with: the starter set with the admin's published changes."""
    return apply_layer(seed_library(), load_edits(root).published)


def _tidy(layer: CreatorLayer, under: CharacterLibrary) -> CreatorLayer:
    """A layer without the changes that change nothing over `under`: a part or an item the same as it is there, a removal of one that is not there."""
    parts = {p.id: p for p in under.parts}
    items = {i.id: i for i in under.items}
    kept_parts = [p for p in layer.parts if parts.get(p.id) != p]
    kept_items = [i for i in layer.items if items.get(i.id) != i]
    listed_parts = {p.id for p in layer.parts}
    listed_items = {i.id for i in layer.items}
    return CreatorLayer(
        parts=kept_parts, items=kept_items,
        removedParts=[i for i in layer.removedParts if i in parts and i not in listed_parts],
        removedItems=[i for i in layer.removedItems if i in items and i not in listed_items],
    )


def _save(root: Path, edits: CreatorEdits) -> CreatorEdits:
    seed = seed_library()
    edits.published = _tidy(edits.published, seed)
    edits.draft = _tidy(edits.draft, apply_layer(seed, edits.published))
    project_store._write_shard(root, _path(root), edits)
    return edits


def save_draft(root: Path, draft: CreatorLayer) -> CreatorEdits:
    """Keep the editor's draft (its changes not published yet)."""
    with _lock:
        edits = load_edits(root)
        edits.draft = draft
        return _save(root, edits)


def _picked(ids: Optional[list[str]], changed: list, removed: list[str]) -> set[str]:
    return set(ids) if ids is not None else {x.id for x in changed} | set(removed)


def publish(root: Path, parts: Optional[list[str]] = None, items: Optional[list[str]] = None) -> CreatorEdits:
    """Publish the draft's changes to these parts and items (all of them when none are named): writers draw with them from now on."""
    with _lock:
        edits = load_edits(root)
        d, p = edits.draft, edits.published

        def move(changed: list, removed: list[str], pub: list, pub_removed: list[str], ids: set[str]) -> tuple[list, list[str], list, list[str]]:
            for x in changed:
                if x.id in ids:
                    pub = [x if y.id == x.id else y for y in pub] if any(y.id == x.id for y in pub) else [*pub, x]
                    pub_removed = [i for i in pub_removed if i != x.id]
            for i in removed:
                if i in ids:
                    pub = [y for y in pub if y.id != i]
                    pub_removed = [*pub_removed, i] if i not in pub_removed else pub_removed
            return [x for x in changed if x.id not in ids], [i for i in removed if i not in ids], pub, pub_removed

        d.parts, d.removedParts, p.parts, p.removedParts = move(d.parts, d.removedParts, p.parts, p.removedParts, _picked(parts, d.parts, d.removedParts))
        d.items, d.removedItems, p.items, p.removedItems = move(d.items, d.removedItems, p.items, p.removedItems, _picked(items, d.items, d.removedItems))
        edits.publishedAt = utcnow()
        return _save(root, edits)


def discard(root: Path, parts: Optional[list[str]] = None, items: Optional[list[str]] = None) -> CreatorEdits:
    """Forget the draft's changes to these parts and items (all of them when none are named): they are as published again."""
    with _lock:
        edits = load_edits(root)
        d = edits.draft
        pick_parts, pick_items = _picked(parts, d.parts, d.removedParts), _picked(items, d.items, d.removedItems)
        d.parts = [x for x in d.parts if x.id not in pick_parts]
        d.removedParts = [i for i in d.removedParts if i not in pick_parts]
        d.items = [x for x in d.items if x.id not in pick_items]
        d.removedItems = [i for i in d.removedItems if i not in pick_items]
        return _save(root, edits)
