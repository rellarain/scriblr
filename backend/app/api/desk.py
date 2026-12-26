"""The desk's memory of a project (the Writer as a desk, roadmap D2): where the writing stopped, and the line the writer left for next time. Kept in
the project's file (`desk`), so it follows the project. A change names only what it changes, and is not an edit of the project: its `updatedAt`
stays, and nothing is recorded as activity.

The desk's passes are here too (roadmap D8): a pass is a named filter over the project's notes with a done mark for each scene. They are the
project's revision passes (`planner.passes`), read and replaced on their own so that nothing else of the planner is touched.

A glance (roadmap D10) is what the bookcase shows of a project without opening it: where the writing stopped and the line left, and how much is
left to do that the outline alone does not say (the placeholders to fill, the notes still open, the set-ups with no payoff)."""
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..deps import get_storage_root
from ..storage import project_store as store
from ..storage.schema import DeskState, ProjectFile, RevisionPass, StoppedAt

router = APIRouter(prefix="/api/projects/{project_id}/desk", tags=["desk"])


class StoppedAtRequest(BaseModel):
    # The outline node whose text the caret was in (none: the project's own text), and how far into it.
    nodeId: Optional[str] = Field(default=None, max_length=200)
    offset: int = Field(default=0, ge=0)


class DeskChange(BaseModel):
    # Left out: unchanged. `stoppedAt: null` forgets the place.
    stoppedAt: Optional[StoppedAtRequest] = None
    next: Optional[str] = Field(default=None, max_length=500)


@router.get("", response_model=DeskState)
def get_desk(project_id: str, root: Path = Depends(get_storage_root)) -> DeskState:
    return store.read_project(root, project_id, lambda pf: pf.desk.model_copy(deep=True))


@router.patch("", response_model=DeskState)
def patch_desk(project_id: str, body: DeskChange, root: Path = Depends(get_storage_root)) -> DeskState:
    said = body.model_fields_set

    def _do(pf: ProjectFile) -> None:
        if "stoppedAt" in said:
            pf.desk.stoppedAt = StoppedAt(nodeId=body.stoppedAt.nodeId, offset=body.stoppedAt.offset) if body.stoppedAt else None
        if "next" in said and body.next is not None:
            pf.desk.next = body.next

    store.mutate(root, project_id, _do)
    return store.read_project(root, project_id, lambda pf: pf.desk.model_copy(deep=True))


class DeskGlance(BaseModel):
    stoppedAt: Optional[StoppedAt] = None
    next: str = ""
    # Placeholders whose words are still in the text and that are not filled.
    placeholders: int = 0
    # Notes not done with: flags, and what was jotted on the Scratchpad and not made into something.
    openNotes: int = 0
    # Set-ups whose words are still in the text, with no payoff that is.
    unpaidSetups: int = 0
    looseScenes: int = 0


def _glance(pf: ProjectFile) -> DeskGlance:
    marks = pf.marks
    payoffs = {m.id for m in marks if m.kind == "payoff" and not m.stale}
    return DeskGlance(
        stoppedAt=pf.desk.stoppedAt.model_copy(deep=True) if pf.desk.stoppedAt else None,
        next=pf.desk.next,
        placeholders=sum(1 for m in marks if m.kind == "placeholder" and not m.stale and m.resolvedAt is None),
        openNotes=sum(1 for f in pf.revisionFlags if f.resolvedAt is None) + sum(1 for n in pf.notes if not n.became),
        unpaidSetups=sum(1 for m in marks if m.kind == "setup" and not m.stale and not (m.pairId and m.pairId in payoffs)),
        looseScenes=sum(1 for n in pf.outline.nodes if n.loose),
    )


@router.get("/glance", response_model=DeskGlance)
def get_glance(project_id: str, root: Path = Depends(get_storage_root)) -> DeskGlance:
    return store.read_project(root, project_id, _glance)


class Passes(BaseModel):
    passes: list[RevisionPass] = Field(default_factory=list, max_length=50)


@router.get("/passes", response_model=list[RevisionPass])
def get_passes(project_id: str, root: Path = Depends(get_storage_root)) -> list[RevisionPass]:
    return store.read_project(root, project_id, lambda pf: [p.model_copy(deep=True) for p in pf.planner.passes])


@router.put("/passes", response_model=list[RevisionPass])
def put_passes(project_id: str, body: Passes, root: Path = Depends(get_storage_root)) -> list[RevisionPass]:
    """Replace the passes (the desk changes the whole list). A pass's ticks for nodes no longer in the outline are let go."""

    def _do(pf: ProjectFile) -> None:
        nodes = {n.id for n in pf.outline.nodes}
        plot = {n.id for n in pf.plot.nodes}
        kept: list[RevisionPass] = []
        for one in body.passes:
            one.doneIds = [i for i in dict.fromkeys(one.doneIds) if i in nodes]
            one.plotIds = [i for i in dict.fromkeys(one.plotIds) if i in plot]
            kept.append(one)
        pf.planner.passes = kept

    store.mutate(root, project_id, _do)
    return store.read_project(root, project_id, lambda pf: [p.model_copy(deep=True) for p in pf.planner.passes])
