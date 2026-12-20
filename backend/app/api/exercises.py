"""A timed writing exercise done (the Writer as a bookcase, B3): its text kept as a note of the project's Scratchpad, the exercise counted in the plan,
and the words said in the activity."""
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..deps import get_storage_root
from ..storage import facet_activity, project_store as store
from ..storage.project_store import new_id
from ..storage.schema import Planner, ProjectFile, ProjectNote
from ..storage.word_count import count_words

router = APIRouter(prefix="/api/projects/{project_id}/exercises", tags=["exercises"])


class ExerciseDone(BaseModel):
    prompt: str = Field(max_length=2000)
    body: str = Field(min_length=1, max_length=100_000)
    # The exercise of the plan it was (none for a prompt made from the project).
    itemId: Optional[str] = None


class ExerciseKept(BaseModel):
    note: ProjectNote
    planner: Planner


@router.post("", response_model=ExerciseKept)
def exercise_done(project_id: str, body: ExerciseDone, root: Path = Depends(get_storage_root)) -> ExerciseKept:
    with store.transaction(root, project_id):
        day = facet_activity.local_now().date().isoformat()
        note = ProjectNote(id=new_id("note"), title=body.prompt.strip()[:300], body=body.body)

        def _do(pf: ProjectFile) -> None:
            for other in pf.notes:
                other.order += 1
            pf.notes.insert(0, note)
            for item in pf.planner.items:
                if item.id == body.itemId and item.exercise:
                    item.timesDone += 1
                    item.lastDone = day
                    # One that is asked for so many times a week stays on its list; another is done.
                    if item.perWeek is None:
                        item.doneOn = day
            for routine in pf.planner.routines:
                if body.itemId is not None and routine.exerciseId == body.itemId:
                    routine.lastDone = day

        store.mutate(root, project_id, _do)
        facet_activity.record(
            root, project_id, "project", "create", node_id=note.id, kind="exercise", label=body.prompt.strip()[:100] or None, amount=count_words(body.body),
        )
        return ExerciseKept(note=note, planner=store.load_planner(root, project_id))
