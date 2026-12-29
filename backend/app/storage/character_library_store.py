"""Global (not project-scoped) storage for the character creator's library: the starter set with the admin's changes over it.

The starter set is `app/seed/character_library.json`, which the front end's `npm run creator-seed` writes from `writer/characters/creator/starterSet.ts`. The
admin's editor (AUI > Designer, WUI slices C4 and C5) keeps its changes in %APPDATA%\\Scriblr\\character-library-edits.json: the parts, item pictures, poses,
hand shapes (FG5) and expressions they added or changed, and the ones they took out, as published (what writers draw with) and as a draft over that (not published yet). Since only the changes are kept, a
newer starter set comes in under them. A file that cannot be read is set aside and counts as no changes, so writers can always draw a character.
"""

import json
import sys
import threading
from functools import lru_cache
from pathlib import Path
from typing import Optional

from . import item_kinds_store, project_store
from .character_library_schema import (
    CREATOR_MAX_EMOTIONS, CREATOR_MAX_HANDS, CREATOR_MAX_ITEMS, CREATOR_MAX_PARTS, CREATOR_MAX_POSES, CharacterLibrary, CreatorEdits, CreatorLayer, ItemKind,
)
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


# What a layer changes: each list of the library, the layer's ids taken out of it, and how many it may hold.
KINDS = (("parts", "removedParts", CREATOR_MAX_PARTS), ("items", "removedItems", CREATOR_MAX_ITEMS), ("poses", "removedPoses", CREATOR_MAX_POSES),
         ("expressions", "removedExpressions", CREATOR_MAX_POSES), ("hands", "removedHands", CREATOR_MAX_HANDS),
         ("emotions", "removedEmotions", CREATOR_MAX_EMOTIONS))


def apply_layer(base: CharacterLibrary, layer: CreatorLayer) -> CharacterLibrary:
    """The library with a layer of the admin's changes over it."""
    return base.model_copy(update={key: _merged(getattr(base, key), getattr(layer, key), getattr(layer, removed), limit) for key, removed, limit in KINDS})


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


def item_kinds(root: Path, edits: Optional[CreatorEdits] = None) -> list[ItemKind]:
    """The kinds of item writers choose from: the list the admin published (C4d), else the older saved list or the starting eight."""
    published = (edits or load_edits(root)).published.kinds
    return list(published) if published else item_kinds_store.load_kinds(root)


def _tidy(layer: CreatorLayer, under: CharacterLibrary) -> CreatorLayer:
    """A layer without the changes that change nothing over `under`: one the same as it is there, a removal of one that is not there."""
    out: dict = {}
    for key, removed, _limit in KINDS:
        there = {x.id: x for x in getattr(under, key)}
        listed = {x.id for x in getattr(layer, key)}
        out[key] = [x for x in getattr(layer, key) if there.get(x.id) != x]
        out[removed] = [i for i in getattr(layer, removed) if i in there and i not in listed]
    return CreatorLayer(**out)


def _save(root: Path, edits: CreatorEdits) -> CreatorEdits:
    seed = seed_library()
    # A list of kinds the same as the one under it is no change.
    kinds = edits.published.kinds
    published_kinds = kinds if kinds and kinds != item_kinds_store.load_kinds(root) else None
    draft_kinds = edits.draft.kinds if edits.draft.kinds and edits.draft.kinds != (published_kinds or item_kinds_store.load_kinds(root)) else None
    edits.published = _tidy(edits.published, seed).model_copy(update={"kinds": published_kinds})
    edits.draft = _tidy(edits.draft, apply_layer(seed, edits.published)).model_copy(update={"kinds": draft_kinds})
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


# What a publish or a put back names: the ids of each kind, or none of a kind (left out: all of them, when nothing at all is named).
Pick = dict[str, Optional[list[str]]]


def _pick_of(pick: Pick, key: str) -> Optional[list[str]]:
    """The ids of a kind to act on: those named; none when another kind is named and this one is not; all of them when nothing is named."""
    if pick.get(key) is not None:
        return pick[key]
    return None if not any(v is not None for v in pick.values()) else []


def _kinds_picked(pick: Pick, kinds: Optional[bool]) -> bool:
    """Whether a publish or a put back acts on the list of item kinds: when it says so, or when nothing at all is named."""
    return kinds if kinds is not None else not any(v is not None for v in pick.values())


def publish(root: Path, parts: Optional[list[str]] = None, items: Optional[list[str]] = None, poses: Optional[list[str]] = None,
            expressions: Optional[list[str]] = None, kinds: Optional[bool] = None, hands: Optional[list[str]] = None,
            emotions: Optional[list[str]] = None) -> CreatorEdits:
    """Publish the draft's changes to these parts, items, poses, expressions and hand shapes, and the list of item kinds (all of them when none are named):
    writers draw and choose with them from now on."""
    pick: Pick = {"parts": parts, "items": items, "poses": poses, "expressions": expressions, "hands": hands, "emotions": emotions}
    with _lock:
        edits = load_edits(root)
        d, p = edits.draft, edits.published
        if _kinds_picked(pick, kinds) and d.kinds is not None:
            p.kinds, d.kinds = d.kinds, None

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

        for key, removed, _limit in KINDS:
            ids = _picked(_pick_of(pick, key), getattr(d, key), getattr(d, removed))
            dc, dr, pc, pr = move(getattr(d, key), getattr(d, removed), getattr(p, key), getattr(p, removed), ids)
            setattr(d, key, dc)
            setattr(d, removed, dr)
            setattr(p, key, pc)
            setattr(p, removed, pr)
        edits.publishedAt = utcnow()
        return _save(root, edits)


def discard(root: Path, parts: Optional[list[str]] = None, items: Optional[list[str]] = None, poses: Optional[list[str]] = None,
            expressions: Optional[list[str]] = None, kinds: Optional[bool] = None, hands: Optional[list[str]] = None,
            emotions: Optional[list[str]] = None) -> CreatorEdits:
    """Forget the draft's changes to these parts, items, poses, expressions and hand shapes, and to the list of item kinds (all of them when none are
    named): they are as published again."""
    pick: Pick = {"parts": parts, "items": items, "poses": poses, "expressions": expressions, "hands": hands, "emotions": emotions}
    with _lock:
        edits = load_edits(root)
        d = edits.draft
        if _kinds_picked(pick, kinds):
            d.kinds = None
        for key, removed, _limit in KINDS:
            ids = _picked(_pick_of(pick, key), getattr(d, key), getattr(d, removed))
            setattr(d, key, [x for x in getattr(d, key) if x.id not in ids])
            setattr(d, removed, [i for i in getattr(d, removed) if i not in ids])
        return _save(root, edits)
