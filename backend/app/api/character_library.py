"""The character creator's library (`/api/character-library`): what the writers' creator draws with, and the admin's editor of it (AUI > Designer, WUI slice C4)."""

from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..deps import get_app_data_storage_root
from ..storage import character_library_store
from ..storage.character_library_schema import CharacterLibrary, CreatorEdits, CreatorLayer, ItemKind

router = APIRouter(prefix="/api/character-library", tags=["character-library"])


@router.get("", response_model=CharacterLibrary)
def get_character_library(root: Path = Depends(get_app_data_storage_root)) -> CharacterLibrary:
    """The base body, the parts, the palettes, the poses, the hand shapes, the expressions and the item pictures: the starter set with the admin's published changes."""
    return character_library_store.load_library(root)


class LibraryEditor(BaseModel):
    """The editor's view: the library as published, the item kinds as published (the draft's `kinds` replaces them), the draft's changes over them, and when it
    was last published."""

    library: CharacterLibrary
    kinds: list[ItemKind] = Field(default_factory=list)
    draft: CreatorLayer
    publishedAt: Optional[datetime] = None


class LibraryPick(BaseModel):
    """The parts, item pictures, poses, expressions and hand shapes to publish or put back (by id), and whether the list of item kinds is; a kind not named
    is none of it, and nothing named is all of them."""

    parts: Optional[list[str]] = Field(default=None, max_length=5000)
    items: Optional[list[str]] = Field(default=None, max_length=5000)
    poses: Optional[list[str]] = Field(default=None, max_length=2000)
    expressions: Optional[list[str]] = Field(default=None, max_length=2000)
    hands: Optional[list[str]] = Field(default=None, max_length=500)
    emotions: Optional[list[str]] = Field(default=None, max_length=500)
    kinds: Optional[bool] = None


def _editor(root: Path, edits: CreatorEdits) -> LibraryEditor:
    return LibraryEditor(
        library=character_library_store.apply_layer(character_library_store.seed_library(), edits.published), kinds=character_library_store.item_kinds(root, edits),
        draft=edits.draft, publishedAt=edits.publishedAt,
    )


@router.get("/editor", response_model=LibraryEditor)
def get_library_editor(root: Path = Depends(get_app_data_storage_root)) -> LibraryEditor:
    return _editor(root, character_library_store.load_edits(root))


@router.put("/draft", response_model=CreatorLayer)
def put_library_draft(body: CreatorLayer, root: Path = Depends(get_app_data_storage_root)) -> CreatorLayer:
    """Keep the editor's changes not published yet; gives them back without those that change nothing."""
    return character_library_store.save_draft(root, body).draft


@router.post("/publish", response_model=LibraryEditor)
def publish_library(body: LibraryPick, root: Path = Depends(get_app_data_storage_root)) -> LibraryEditor:
    return _editor(root, character_library_store.publish(root, body.parts, body.items, body.poses, body.expressions, body.kinds, body.hands, body.emotions))


@router.post("/discard", response_model=LibraryEditor)
def discard_library_changes(body: LibraryPick, root: Path = Depends(get_app_data_storage_root)) -> LibraryEditor:
    return _editor(root, character_library_store.discard(root, body.parts, body.items, body.poses, body.expressions, body.kinds, body.hands, body.emotions))
