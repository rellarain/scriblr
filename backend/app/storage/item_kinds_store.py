"""The kinds of item writers choose from (weapon, tool, ...) before the admin publishes a list of their own: %APPDATA%\\Scriblr\\item-kinds.json beside
presets.json when there is one, else the starting eight. The admin keeps the list in the Designer (WUI slice C4d) as part of the character creator's library
(`character_library_store.item_kinds`, which writers get). An item keeps a kind the list has dropped: the list is what is offered, not what is allowed.
"""

from pathlib import Path

from pydantic import BaseModel, Field, field_validator

from . import project_store
from .character_library_schema import ItemKind, item_kind_list
from .schema import ITEM_KINDS

_NAMES = {"weapon": "Weapon", "tool": "Tool", "clothing": "Clothing", "jewel": "Jewel", "document": "Document", "vehicle": "Vehicle", "treasure": "Treasure", "other": "Other"}


class ItemKindList(BaseModel):
    kinds: list[ItemKind] = Field(default_factory=list)

    @field_validator("kinds", mode="before")
    @classmethod
    def _kinds(cls, value: object) -> object:
        return item_kind_list(value)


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
