"""Structure guides (the Writer as a desk, roadmap D11): the writer's own and the admin's, beside the built-in set the frontend has. A project
names the one laid over its books in its settings (`guideId`); a guide that is gone is simply no guide."""
from pathlib import Path

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..deps import get_app_data_storage_root
from ..storage import guides_store as store
from ..storage.guides_store import AdminGuide, Guide

router = APIRouter(prefix="/api/guides", tags=["guides"])


class Offered(BaseModel):
    # What a writer can choose from besides the built-in set: their own, and the admin's published ones.
    writer: list[Guide] = Field(default_factory=list)
    admin: list[Guide] = Field(default_factory=list)


class WriterGuides(BaseModel):
    guides: list[Guide] = Field(default_factory=list, max_length=200)


class AdminGuides(BaseModel):
    guides: list[AdminGuide] = Field(default_factory=list, max_length=200)


def _offered(file: store.GuideFile) -> Offered:
    return Offered(writer=file.writer, admin=[Guide(**g.model_dump(exclude={"published"})) for g in file.admin if g.published])


@router.get("", response_model=Offered)
def get_guides(root: Path = Depends(get_app_data_storage_root)) -> Offered:
    return _offered(store.load(root))


@router.put("/writer", response_model=Offered)
def put_writer_guides(body: WriterGuides, root: Path = Depends(get_app_data_storage_root)) -> Offered:
    """Replace the writer's own guides (in order). Each is kept clean: beats named, inside the book, in order."""
    return _offered(store.save_writer(root, body.guides))


@router.get("/admin", response_model=list[AdminGuide])
def get_admin_guides(root: Path = Depends(get_app_data_storage_root)) -> list[AdminGuide]:
    """Every guide of the admin's, drafts too (the AUI's card)."""
    return store.load(root).admin


@router.put("/admin", response_model=list[AdminGuide])
def put_admin_guides(body: AdminGuides, root: Path = Depends(get_app_data_storage_root)) -> list[AdminGuide]:
    return store.save_admin(root, body.guides).admin
