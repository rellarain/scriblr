"""The draft across chapters (the Writer as a bookcase): the text of several chapters at once, for a book on one page, and written text moved whole
between the rows of the outline (storage/draft_arrange.py)."""
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..deps import get_storage_root
from ..storage import draft_arrange, draft_homes, project_store as store
from ..storage.schema import DraftChapter, utcnow

router = APIRouter(prefix="/api/projects/{project_id}/drafts", tags=["draft"])


class PieceRequest(BaseModel):
    chapterId: str = Field(min_length=1, max_length=200)
    momentId: str = Field(min_length=1, max_length=200)
    start: int = Field(ge=0)
    end: int = Field(ge=0)


class TargetRequest(BaseModel):
    chapterId: str = Field(min_length=1, max_length=200)
    momentId: str = Field(min_length=1, max_length=200)
    pieces: list[PieceRequest] = Field(max_length=2000)


class ArrangeRequest(BaseModel):
    targets: list[TargetRequest] = Field(min_length=1, max_length=2000)
    # What is not to be kept: a heading that became a title, the scene break a cut was made at. (Anything else left out is refused.)
    leftOut: list[PieceRequest] = Field(default=[], max_length=2000)


@router.get("", response_model=list[DraftChapter])
def get_drafts(project_id: str, chapter: list[str] = Query(default=[], max_length=500), root: Path = Depends(get_storage_root)) -> list[DraftChapter]:
    """The drafts of the chapters named (`chapter=` once for each), in that order; one with no text yet is empty."""
    with store.transaction(root, project_id):
        # (A text stranded under a chapter its node has left comes home before it is asked for there.)
        draft_homes.settle_project(root, project_id)
        return store.read_project(root, project_id, lambda pf: [pf.drafts.get(c) or DraftChapter(chapterId=c, updatedAt=utcnow()) for c in chapter])


@router.post("/arrange", response_model=list[DraftChapter])
def arrange(project_id: str, body: ArrangeRequest, root: Path = Depends(get_storage_root)) -> list[DraftChapter]:
    """Cut or join written text: each target's text is made of the pieces named, in order. Answers with the chapters that changed."""
    def pieces(asked: list[PieceRequest]) -> list[draft_arrange.Piece]:
        return [draft_arrange.Piece(p.chapterId, p.momentId, p.start, p.end) for p in asked]

    targets = [draft_arrange.Target(t.chapterId, t.momentId, pieces(t.pieces)) for t in body.targets]
    try:
        return draft_arrange.arrange(root, project_id, targets, pieces(body.leftOut))
    except draft_arrange.ArrangeError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err
