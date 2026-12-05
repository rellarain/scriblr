from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from ..storage.character_library_schema import CreatorLook, creator_look_or_none

from ..deps import get_app_data_storage_root, get_storage_root
from ..storage import account_store
from ..storage import project_store as store
from ..storage.schema import CHARACTER_MAX_PER_PROJECT, CharacterDoc, CharacterLook, CharacterPortrait, utcnow

router = APIRouter(prefix="/api/projects/{project_id}/characters", tags=["characters"])


class CharacterSummary(BaseModel):
    id: str
    name: str
    order: int
    updatedAt: datetime
    # The portrait and the creator's look (none until it is made), for the card each character has in the cast list.
    portrait: CharacterPortrait
    creatorLook: Optional[CreatorLook] = None


class CharacterCreate(BaseModel):
    name: str = Field(default="Unnamed character", max_length=120)
    # A portrait to start from (a copy of another character, or a file's); none = the default portrait.
    portrait: CharacterPortrait = Field(default_factory=CharacterPortrait)
    # The old figure's look, kept for a copy or a file that carries one; nothing draws it any more.
    look: CharacterLook = Field(default_factory=CharacterLook)
    # The creator's look to start from (a copy, an aged copy, a file's); none = made from the portrait when it is first opened.
    creatorLook: Optional[CreatorLook] = None

    @field_validator("portrait", mode="before")
    @classmethod
    def _portrait(cls, value: Any) -> Any:
        return value if isinstance(value, (dict, CharacterPortrait)) else {}

    @field_validator("creatorLook", mode="before")
    @classmethod
    def _creator_look(cls, value: Any) -> Any:
        return creator_look_or_none(value)


@router.get("", response_model=list[CharacterSummary])
def list_characters(project_id: str, root: Path = Depends(get_storage_root)) -> list[dict]:
    """The project's characters (id, name, order, portrait and look): the cast list."""
    return [
        {"id": c.id, "name": c.name, "order": c.order, "updatedAt": c.updatedAt, "portrait": c.portrait, "creatorLook": c.creatorLook}
        for c in store.list_characters(root, project_id)
    ]


@router.get("/all", response_model=list[CharacterDoc])
def all_characters(project_id: str, root: Path = Depends(get_storage_root)) -> list[CharacterDoc]:
    """Every character, whole, in order: what the Outline and the Draft read to show who is in a scene."""
    return store.list_characters(root, project_id)


@router.post("", response_model=CharacterDoc, status_code=201)
def create_character(
    project_id: str, body: CharacterCreate, root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root),
) -> CharacterDoc:
    with store.transaction(root, project_id):
        account_store.check_add_to_project(app_root, root, project_id, "characters")
        existing = store.list_characters(root, project_id)
        if len(existing) >= CHARACTER_MAX_PER_PROJECT:
            raise HTTPException(status_code=422, detail=f"a project holds at most {CHARACTER_MAX_PER_PROJECT} characters")
        doc = CharacterDoc(id=store.new_id("chr"), name=body.name, order=max((c.order for c in existing), default=-1) + 1, look=body.look, portrait=body.portrait, creatorLook=body.creatorLook)
        store.save_character(root, project_id, doc)
    return doc


@router.get("/{character_id}", response_model=CharacterDoc)
def get_character(project_id: str, character_id: str, root: Path = Depends(get_storage_root)) -> CharacterDoc:
    return store.load_character(root, project_id, character_id)


@router.put("/{character_id}", response_model=CharacterDoc)
def put_character(project_id: str, character_id: str, body: CharacterDoc, root: Path = Depends(get_storage_root)) -> CharacterDoc:
    """Replace a character (its name and portrait, and the rest). The id in the body must be the one in the path."""
    if body.id != character_id:
        raise HTTPException(status_code=422, detail="the character's id does not match the address")
    with store.transaction(root, project_id):
        store.load_character(root, project_id, character_id)
        # A relationship is with another character that is there, not with oneself.
        known = {c.id for c in store.list_characters(root, project_id)}
        body.relationships = [r for r in body.relationships if r.targetId in known and r.targetId != character_id]
        body.updatedAt = utcnow()
        store.save_character(root, project_id, body)
    return body


@router.delete("/{character_id}", status_code=204)
def delete_character(project_id: str, character_id: str, root: Path = Depends(get_storage_root)) -> None:
    store.delete_character(root, project_id, character_id)
