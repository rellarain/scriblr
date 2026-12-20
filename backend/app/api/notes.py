"""The notes of a project's Scratchpad (the Writer as a bookcase), kept and sent as one list, in their order."""
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..deps import get_storage_root
from ..storage import facet_activity, project_store as store
from ..storage.schema import ProjectFile, ProjectNote

router = APIRouter(prefix="/api/projects/{project_id}/notes", tags=["notes"])

NOTES_MAX = 1000


class ProjectNotes(BaseModel):
    notes: list[ProjectNote] = Field(max_length=NOTES_MAX)


@router.get("", response_model=ProjectNotes)
def get_notes(project_id: str, root: Path = Depends(get_storage_root)) -> ProjectNotes:
    return store.read_project(root, project_id, lambda pf: ProjectNotes(notes=sorted(pf.notes, key=lambda n: n.order)))


@router.put("", response_model=ProjectNotes)
def put_notes(project_id: str, body: ProjectNotes, root: Path = Depends(get_storage_root)) -> ProjectNotes:
    ids = [n.id for n in body.notes]
    if len(ids) != len(set(ids)):
        raise HTTPException(status_code=422, detail="two notes share an id")
    with store.transaction(root, project_id):
        before = store.read_project(root, project_id, lambda pf: {n.id for n in pf.notes})
        for order, note in enumerate(body.notes):
            note.order = order

        def _do(pf: ProjectFile) -> None:
            pf.notes = body.notes

        store.mutate(root, project_id, _do)
        for note in body.notes:
            if note.id not in before:
                facet_activity.record(root, project_id, "project", "create", node_id=note.id, kind="note", label=(note.title or note.body)[:60] or None)
    return body
