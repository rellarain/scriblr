"""Global (not project-scoped) storage for the kinds of item writers choose from (weapon, tool, ...), at %APPDATA%\\Scriblr\\item-kinds.json beside presets.json.
The admin keeps the list (the character creator's editor, WUI slice C4); until a list is saved, writers get the starting eight. An item keeps a kind the list has
dropped: the list is what is offered, not what is allowed.
"""

from pathlib import Path

from pydantic import BaseModel, Field, field_validator

from . import project_store
from .schema import ITEM_KINDS, ItemKind, _valid_items

ITEM_KINDS_MAX = 60
_NAMES = {"weapon": "Weapon", "tool": "Tool", "clothing": "Clothing", "jewel": "Jewel", "document": "Document", "vehicle": "Vehicle", "treasure": "Treasure", "other": "Other"}


class ItemKindList(BaseModel):
    kinds: list[ItemKind] = Field(default_factory=list)

    @field_validator("kinds", mode="before")
    @classmethod
    def _kinds(cls, value: object) -> object:
        seen: set[str] = set()
        out: list[ItemKind] = []
        for kind in _valid_items(value, ItemKind):
            if kind.id not in seen:
                seen.add(kind.id)
                out.append(kind)
        return out[:ITEM_KINDS_MAX]


def default_kinds() -> list[ItemKind]:
    return [ItemKind(id=k, name=_NAMES[k]) for k in ITEM_KINDS]


def _path(root: Path) -> Path:
    return root / "item-kinds.json"


def load_kinds(root: Path) -> list[ItemKind]:
    """The admin's list, or the starting eight when there is none (or it cannot be read, so writers can always choose a kind)."""
    path = _path(root)
    if not path.exists():
        return default_kinds()
    try:
        kinds = project_store._read_shard(path, ItemKindList).kinds
    except Exception:
        return default_kinds()
    return kinds or default_kinds()
