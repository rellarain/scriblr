"""The writer's project templates (the Writer as a bookcase, B3; storage/project_templates.py): made from a project, and used for a new one
(`POST /api/projects` with `templateId`)."""
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..deps import get_app_data_storage_root, get_storage_root
from ..storage import project_store as store
from ..storage import project_templates as templates
from ..storage.project_templates import NAME_MAX, ProjectTemplate, TemplatePart

router = APIRouter(prefix="/api/project-templates", tags=["project-templates"])


class TemplateSummary(BaseModel):
    id: str
    name: str
    source: str
    createdAt: datetime
    parts: list[TemplatePart]


class SaveTemplateRequest(BaseModel):
    projectId: str
    name: str = Field(default="", max_length=NAME_MAX)
    parts: list[TemplatePart] = Field(min_length=1)


class UpdateTemplateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=NAME_MAX)
    # The parts it keeps (one it does not have cannot be added this way: save it over from a project).
    parts: Optional[list[TemplatePart]] = Field(default=None, min_length=1)
    # Made again from a project, with `parts` (or the parts it has).
    projectId: Optional[str] = None


def _summary(t: ProjectTemplate) -> TemplateSummary:
    return TemplateSummary(id=t.id, name=t.name, source=t.source, createdAt=t.createdAt, parts=t.parts)


@router.get("", response_model=list[TemplateSummary])
def list_templates(app_root: Path = Depends(get_app_data_storage_root)) -> list[TemplateSummary]:
    return [_summary(t) for t in templates.load(app_root)]


@router.post("", response_model=TemplateSummary)
def save_template(
    body: SaveTemplateRequest, root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root),
) -> TemplateSummary:
    made = store.read_project(root, body.projectId, lambda pf: templates.from_project(pf, body.name, body.parts))
    try:
        templates.put(app_root, made)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _summary(made)


@router.patch("/{template_id}", response_model=TemplateSummary)
def update_template(
    template_id: str, body: UpdateTemplateRequest, root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root),
) -> TemplateSummary:
    now = templates.get(app_root, template_id)
    if body.projectId is not None:
        parts = body.parts or now.parts
        made = store.read_project(root, body.projectId, lambda pf: templates.from_project(pf, body.name or now.name, parts, template_id))
        now = made.model_copy(update={"createdAt": now.createdAt})
    else:
        if body.name is not None:
            now.name = body.name.strip() or now.name
        if body.parts is not None:
            for part in now.parts:
                if part not in body.parts:
                    setattr(now, part, None)
            if not now.parts:
                raise HTTPException(status_code=422, detail="a template needs at least one of the parts it has")
    templates.put(app_root, now)
    return _summary(now)


@router.delete("/{template_id}", status_code=204)
def delete_template(template_id: str, app_root: Path = Depends(get_app_data_storage_root)) -> None:
    templates.delete(app_root, template_id)
