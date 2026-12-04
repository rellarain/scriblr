"""The character creator's library (`/api/character-library`): what the writers' creator draws with. Read-only until the admin's editor (WUI slice C4)."""

from pathlib import Path

from fastapi import APIRouter, Depends

from ..deps import get_app_data_storage_root
from ..storage import character_library_store
from ..storage.character_library_schema import CharacterLibrary

router = APIRouter(prefix="/api/character-library", tags=["character-library"])


@router.get("", response_model=CharacterLibrary)
def get_character_library(root: Path = Depends(get_app_data_storage_root)) -> CharacterLibrary:
    """The base body, the parts, the palettes, the poses and the expressions: the admin's library, or the starter set."""
    return character_library_store.load_library(root)
