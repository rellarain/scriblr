"""The marks on a project's draft (the Writer as a bookcase): plotpoints pinned to sentences, notes, footnotes and reactions. They follow their text
as it is edited (storage/revision_flags.py), as revision flags do."""
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..deps import get_storage_root
from ..storage import facet_activity, project_store as store, revision_flags
from ..storage.schema import DraftMark, MarkKind, ProjectFile, utcnow

router = APIRouter(prefix="/api/projects/{project_id}/marks", tags=["marks"])


class CreateMarkRequest(BaseModel):
    kind: MarkKind
    chapterId: str = Field(min_length=1, max_length=200)
    momentId: str = Field(min_length=1, max_length=200)
    start: int = Field(ge=0)
    end: int = Field(ge=0)
    text: str = Field(default="", max_length=4000)
    value: int = Field(default=0, ge=-3, le=3)
    plotpointId: Optional[str] = None


class UpdateMarkRequest(BaseModel):
    text: Optional[str] = Field(default=None, max_length=4000)
    value: Optional[int] = Field(default=None, ge=-3, le=3)
    published: Optional[bool] = None
    # True: done with, now; false: open again.
    resolved: Optional[bool] = None
    # A set-up's payoff, or a payoff's set-up: the other mark's id. Both marks are told of each other, and whoever either was paired with
    # before is free again. Empty: the pair is taken apart.
    pairId: Optional[str] = Field(default=None, max_length=200)


def _pair(pf: ProjectFile, mark: DraftMark, other_id: str) -> None:
    other = _find(pf, other_id) if other_id else None
    if other is not None and {mark.kind, other.kind} != {"setup", "payoff"}:
        raise HTTPException(status_code=422, detail="a set-up is paired with a payoff")
    gone = {mark.id} | ({other.id} if other is not None else set())
    for m in pf.marks:
        if m.id in gone or m.pairId in gone:
            m.pairId = None
    if other is not None:
        mark.pairId, other.pairId = other.id, mark.id


def _find(pf: ProjectFile, mark_id: str) -> DraftMark:
    for mark in pf.marks:
        if mark.id == mark_id:
            return mark
    raise HTTPException(status_code=404, detail=f"mark not found: {mark_id}")


@router.get("", response_model=list[DraftMark])
def list_marks(project_id: str, root: Path = Depends(get_storage_root)) -> list[DraftMark]:
    return store.read_project(root, project_id, lambda pf: pf.marks)


@router.post("", response_model=DraftMark)
def create_mark(project_id: str, body: CreateMarkRequest, root: Path = Depends(get_storage_root)) -> DraftMark:
    """Put a mark on a passage. One reaction and one pin of a plotpoint to a passage: another takes its place."""
    if body.end <= body.start:
        raise HTTPException(status_code=422, detail="a mark needs a range")
    if body.kind == "pin" and not body.plotpointId:
        raise HTTPException(status_code=422, detail="a pin needs its plotpoint")
    if body.kind == "reaction" and body.value == 0:
        raise HTTPException(status_code=422, detail="a reaction needs its strength")
    if body.kind in ("note", "footnote") and not body.text.strip():
        raise HTTPException(status_code=422, detail=f"a {body.kind} needs its words")
    with store.transaction(root, project_id):
        text = store.load_draft(root, project_id, body.chapterId, body.momentId).body
        if body.end > len(text):
            raise HTTPException(status_code=422, detail="the range is past the end of the text")
        mark = DraftMark(id=store.new_id("mark"), snippet=text[body.start:body.end][:2000], **body.model_dump())

        def _do(pf: ProjectFile) -> None:
            if mark.kind == "pin" and not any(n.id == mark.plotpointId and n.kind == "plotpoint" for n in pf.plot.nodes):
                raise HTTPException(status_code=404, detail=f"plotpoint not found: {mark.plotpointId}")
            if mark.kind in ("pin", "reaction"):
                same = (mark.kind, mark.plotpointId, mark.momentId, mark.start, mark.end)
                pf.marks = [m for m in pf.marks if (m.kind, m.plotpointId, m.momentId, m.start, m.end) != same]
            pf.marks.append(mark)

        store.mutate(root, project_id, _do)
        if mark.kind in ("note", "footnote"):
            facet_activity.record(root, project_id, "revision", "create", node_id=mark.id, kind=mark.kind, label=mark.text[:60])
    return mark


@router.patch("/{mark_id}", response_model=DraftMark)
def update_mark(project_id: str, mark_id: str, body: UpdateMarkRequest, root: Path = Depends(get_storage_root)) -> DraftMark:
    result: list[DraftMark] = []

    def _do(pf: ProjectFile) -> None:
        mark = _find(pf, mark_id)
        if body.text is not None:
            mark.text = body.text
        if body.value:
            mark.value = body.value
        if body.published is not None:
            mark.published = body.published
        if body.resolved is True and mark.resolvedAt is None:
            mark.resolvedAt = utcnow()
        elif body.resolved is False and mark.resolvedAt is not None:
            mark.resolvedAt = None
            revision_flags.settle(pf, mark)  # it did not follow the text while it was resolved
        if body.pairId is not None:
            _pair(pf, mark, body.pairId)
        result.append(mark)

    store.mutate(root, project_id, _do)
    return result[0]


@router.delete("/{mark_id}", status_code=204)
def delete_mark(project_id: str, mark_id: str, root: Path = Depends(get_storage_root)) -> None:
    def _do(pf: ProjectFile) -> None:
        _find(pf, mark_id)
        pf.marks = [m for m in pf.marks if m.id != mark_id]
        # (What it was paired with is on its own again.)
        for m in pf.marks:
            if m.pairId == mark_id:
                m.pairId = None

    store.mutate(root, project_id, _do)
