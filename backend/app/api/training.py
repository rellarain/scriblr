from pathlib import Path

from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException

from ..deps import get_app_data_storage_root, get_storage_root
from ..storage import feedback, staff
from ..storage import training_store as store
from ..storage.training_schema import AttemptIn, BookIn, DecisionIn, DisputeIn, ExercisesIn, PracticeOut, PretestIn, TimeIn, TrainingContentDraft, TrainingState

router = APIRouter(prefix="/api/training", tags=["training"])


def _refuse(exc: ValueError) -> HTTPException:
    if isinstance(exc, store.UnknownItemError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, (store.NewerTrainingSchemaError, store.WaitError, store.DisputeError)):
        return HTTPException(status_code=409, detail=str(exc))
    return HTTPException(status_code=422, detail=str(exc))


@router.get("", response_model=TrainingState)
def get_training(root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """The courses (seeded on the first load) and this learner's progress."""
    try:
        return store.state(root)
    except store.NewerTrainingSchemaError as exc:
        raise _refuse(exc)


def _instructor(root: Path, admin_id: Optional[str], what: str):
    """The staff member acting (X-Admin-Id, else the owner), who must be an active instructor on the Office roster (LUI L7): 403 otherwise."""
    me = next((p for p in staff.load(root).people if p.id == (admin_id or feedback.OWNER_ID)), None)
    if me is None or not me.active or not me.instructor:
        raise HTTPException(status_code=403, detail=f"only an instructor {what}")
    return me


@router.put("/content", response_model=TrainingState)
def put_content(body: TrainingContentDraft, x_admin_id: Optional[str] = Header(default=None), root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """Replace the curricula and the courses. The learner's progress is kept, minus what names something that is gone. Only an instructor writes the
    courses (the staff member in X-Admin-Id, else the owner, who always is one)."""
    _instructor(root, x_admin_id, "writes the courses")
    try:
        return store.save_content(root, body)
    except store.NewerTrainingSchemaError as exc:
        raise _refuse(exc)


@router.put("/enrolments/{course_id}", response_model=TrainingState)
def enrol(course_id: str, root: Path = Depends(get_app_data_storage_root), projects_root: Path = Depends(get_storage_root)) -> TrainingState:
    """Enrol in a course (a writing course's Writer project is made now, off the shelves until the course is complete)."""
    try:
        return store.enrol(root, course_id, projects_root)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.delete("/enrolments/{course_id}", response_model=TrainingState)
def leave(course_id: str, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    try:
        return store.leave(root, course_id)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.put("/completions/{item_id}", response_model=TrainingState)
def complete(item_id: str, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """Mark a course, module, lesson, article or practice complete. (A quiz, test or exam is passed, with an attempt.)"""
    try:
        return store.set_completed(root, item_id)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.delete("/completions/{item_id}", response_model=TrainingState)
def uncomplete(item_id: str, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    try:
        return store.clear_completed(root, item_id)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.post("/attempts/{assessment_id}", response_model=TrainingState)
def attempt(assessment_id: str, body: AttemptIn, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """Keep a result of a quiz, test or exam, and its answers (what wrong ones point to is flagged for review). A score that reaches its pass mark marks
    the lesson, module or course complete. A test or exam failed last time is refused (409) until its course's wait is over; the exam (as the
    post-test) until the rest of its course is complete."""
    try:
        return store.record_attempt(root, assessment_id, body.score, body.answers)
    except (store.UnknownItemError, store.InvalidItemError, store.WaitError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.put("/books/{course_id}", response_model=TrainingState)
def set_book(course_id: str, body: BookIn, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """The Reader book a reading course's practice is checked on."""
    try:
        return store.set_book(root, course_id, body.bookId)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.post("/disputes", response_model=TrainingState)
def send_dispute(body: DisputeIn, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """A learner disputes an answer marked wrong, with why it should count; it waits in the Office Inbox for an instructor."""
    try:
        return store.dispute(root, body)
    except (store.UnknownItemError, store.InvalidItemError, store.DisputeError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.post("/disputes/{dispute_id}/decision", response_model=TrainingState)
def decide_dispute(dispute_id: str, body: DecisionIn, x_admin_id: Optional[str] = Header(default=None), root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """An instructor approves or declines a dispute, acting as the staff member in X-Admin-Id (the owner without one). Only an active instructor on
    the Office roster judges disputes (403)."""
    me = _instructor(root, x_admin_id, "judges disputes")
    try:
        return store.decide_dispute(root, dispute_id, body, me.id, me.name)
    except (store.UnknownItemError, store.InvalidItemError, store.DisputeError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.post("/time/{course_id}", response_model=TrainingState)
def record_time(course_id: str, body: TimeIn, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """Activity on a course just now: its 10-minute slot counts as learning time (on its Learning pages, or in the Writer on its project)."""
    try:
        return store.record_time(root, course_id, body.where)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.post("/practice/{course_id}", response_model=PracticeOut)
def check_practice(course_id: str, root: Path = Depends(get_app_data_storage_root), projects_root: Path = Depends(get_storage_root)) -> PracticeOut:
    """Check a course's practice on its project or book; a practice whose checks are all met is marked done."""
    try:
        return store.check_practice(root, course_id, projects_root)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.post("/pretests/{course_id}", response_model=TrainingState)
def pretest(course_id: str, body: PretestIn, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """A course's pre-test, once, before the first article, or `skip`: what it answers right is tested out of, what it half knows is to refresh."""
    try:
        return store.record_pretest(root, course_id, body.skip, body.score, body.answers)
    except (store.UnknownItemError, store.InvalidItemError, store.WaitError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)


@router.post("/exercises/{exercises_id}", response_model=TrainingState)
def exercises(exercises_id: str, body: ExercisesIn, root: Path = Depends(get_app_data_storage_root)) -> TrainingState:
    """Keep answers to an article's exercises. `done` (every question answered) marks the article done."""
    try:
        return store.record_exercises(root, exercises_id, body.answers, body.done)
    except (store.UnknownItemError, store.InvalidItemError, store.NewerTrainingSchemaError) as exc:
        raise _refuse(exc)
