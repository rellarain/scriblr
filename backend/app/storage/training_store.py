"""Global (not project-scoped) storage for Learning (see training_schema.py): the courses in %APPDATA%\\Scriblr\\training.json and one learner's
progress in training-progress.json, siblings of the projects/ directory. Reuses project_store's atomic-write and quarantine-on-corruption helpers.

A first load seeds the curricula with no courses (the instructors write them), and the courses are saved whole by whoever writes them. Saving them
never touches what the learner did, except to drop what refers to something that is gone. A file from before the LUI round's course shape
(schema 2, or 1) is upgraded once on read: a lesson's material becomes its introduction, its old exercises (a title only) and the projects'
exercise lists go, and the placeholder courses the first versions seeded are cleared (the old file is kept beside it)."""

import json
import shutil
import threading
from datetime import datetime
from pathlib import Path
from typing import Callable

from . import markup_migration, project_store
from .schema import utcnow
from pydantic import BaseModel, ConfigDict, ValidationError

from .training_schema import (
    DEFAULT_PASS_MARK,
    MAX_ATTEMPTS,
    TRAINING_SCHEMA_VERSION,
    Assessment,
    Attempt,
    Curriculum,
    TrainingContent,
    TrainingContentDraft,
    TrainingProgress,
    TrainingState,
)

_lock = threading.RLock()


class UnknownItemError(ValueError):
    """No course, module, lesson, article, practice, project or assessment has this id."""


class InvalidItemError(ValueError):
    """The id exists but not as the kind of thing the operation is for (an assessment cannot be marked complete; only an assessment has attempts)."""


class NewerTrainingSchemaError(ValueError):
    """training.json was saved by a newer version of Scriblr."""


def _now() -> datetime:
    return utcnow()


def _content_path(root: Path) -> Path:
    return root / "training.json"


def _progress_path(root: Path) -> Path:
    return root / "training-progress.json"


# ---------------------------------------------------------------- the seed

# The curricula of a first load, with no courses: the instructors write them (the LUI round). Hues are the curricula's.
_SEED_CURRICULA: list[tuple[str, str, int, str]] = [
    ("user", "User", 200, "user"), ("writer", "Writer", 30, "writer"), ("reader", "Reader", 280, "reader"), ("admin", "Admin", 340, "user"),
]


def default_content() -> TrainingContent:
    return TrainingContent(curricula=[
        Curriculum(id=key, title=f"{role} Training", description=f"Access {role.lower()} training resources here.", hue=hue, service=service)
        for key, role, hue, service in _SEED_CURRICULA
    ])


# ---------------------------------------------------------------- the upgrade to the LUI round's shape

# The placeholder courses the first versions seeded (id: the title and description they were seeded with): the upgrade clears them unless
# someone changed them.
_OLD_PLACEHOLDERS = {
    f"{key}-c1": (f"{role} Course 1", f"The first {role.lower()} course.")
    for key, role in (("user", "User"), ("reader", "Reader"), ("translator", "Translator"), ("writer", "Writer"), ("admin", "Admin"))
}


def convert_v3(data: dict) -> dict:
    """A schema 2 file in the LUI round's shape (schema 3)."""
    out = dict(data)
    courses = []
    for course in data.get("courses") or []:
        if not isinstance(course, dict):
            continue
        placeholder = _OLD_PLACEHOLDERS.get(str(course.get("id")))
        if placeholder and (course.get("title"), course.get("description")) == placeholder:
            continue
        course = dict(course)
        modules = []
        for module in course.get("modules") or []:
            if not isinstance(module, dict):
                continue
            lessons = []
            for lesson in module.get("lessons") or []:
                if not isinstance(lesson, dict):
                    continue
                body = lesson.get("body") if isinstance(lesson.get("body"), str) else ""
                kept = {k: v for k, v in lesson.items() if k not in ("body", "exercises")}
                lessons.append({**kept, "intro": body, "requires": [], "articles": []})
            modules.append({**module, "requires": [], "lessons": lessons})
        course["modules"] = modules
        course["projects"] = [{k: v for k, v in p.items() if k != "exerciseIds"} for p in (course.get("projects") or [])[:1] if isinstance(p, dict)]
        course.update(requires=[], waitHours=0, covers={})
        courses.append(course)
    kept_ids = {c.get("id") for c in courses}
    curricula = []
    for curriculum in data.get("curricula") or []:
        if not isinstance(curriculum, dict):
            continue
        ids = [i for i in curriculum.get("courseIds") or [] if i in kept_ids]
        if curriculum.get("id") == "translator" and curriculum.get("title") == "Translator Training" and not ids:
            continue  # translator training waits for TUI (phase 3)
        curricula.append({**curriculum, "courseIds": ids})
    out.update(curricula=curricula, courses=courses, schemaVersion=TRAINING_SCHEMA_VERSION)
    return out


class _AnyShape(BaseModel):
    """Whatever the markup upgrade writes (a schema 2 file), kept whole: the LUI upgrade reads it next."""

    model_config = ConfigDict(extra="allow")
    schemaVersion: int = 2


def _lui_backup(path: Path) -> Path:
    candidate = path.with_name(f"{path.stem}.before-lui{path.suffix}")
    k = 2
    while candidate.exists():
        candidate = path.with_name(f"{path.stem}.before-lui-{k}{path.suffix}")
        k += 1
    return candidate


def _upgrade(root: Path, path: Path) -> None:
    """Bring an older training.json to schema 3, once: schema 1 goes through the markup upgrade first. A file that can't be read is left to the
    reader, which quarantines it."""
    markup_migration.upgrade_training(root, path, _AnyShape)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    if not isinstance(data, dict) or data.get("schemaVersion", 1) >= TRAINING_SCHEMA_VERSION:
        return
    try:
        content = TrainingContent.model_validate(convert_v3(data))
    except (ValidationError, ValueError, TypeError, AttributeError):
        return
    shutil.copy2(path, _lui_backup(path))
    _save_content(root, content)
    progress_path = _progress_path(root)
    if progress_path.exists():
        try:
            progress = project_store._read_shard(progress_path, TrainingProgress)
        except Exception:  # noqa: BLE001 - a corrupt progress file is quarantined by its own reader later
            return
        _prune(progress, index_of(content))
        _save_progress(root, progress)


# ---------------------------------------------------------------- reading and writing

def _stored_version(path: Path) -> int:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return TRAINING_SCHEMA_VERSION
    version = data.get("schemaVersion", TRAINING_SCHEMA_VERSION) if isinstance(data, dict) else TRAINING_SCHEMA_VERSION
    return version if isinstance(version, int) else TRAINING_SCHEMA_VERSION


def _refuse_newer(path: Path) -> None:
    found = _stored_version(path)
    if found > TRAINING_SCHEMA_VERSION:
        raise NewerTrainingSchemaError(f"{path.name} was saved by a newer version of Scriblr (format {found}, this one writes {TRAINING_SCHEMA_VERSION})")


def load_content(root: Path) -> TrainingContent:
    with _lock:
        path = _content_path(root)
        if not path.exists():
            content = default_content()
            _save_content(root, content)
            return content
        _refuse_newer(path)
        _upgrade(root, path)
        return project_store._read_shard(path, TrainingContent)


def _save_content(root: Path, content: TrainingContent) -> None:
    content.schemaVersion = TRAINING_SCHEMA_VERSION
    project_store._write_shard(root, _content_path(root), content)


def load_progress(root: Path) -> TrainingProgress:
    with _lock:
        path = _progress_path(root)
        if not path.exists():
            return TrainingProgress()
        _refuse_newer(path)
        return project_store._read_shard(path, TrainingProgress)


def _save_progress(root: Path, progress: TrainingProgress) -> None:
    progress.schemaVersion = TRAINING_SCHEMA_VERSION
    project_store._write_shard(root, _progress_path(root), progress)


def state(root: Path) -> TrainingState:
    with _lock:
        return TrainingState(content=load_content(root), progress=load_progress(root))


# ---------------------------------------------------------------- what an id is

# id -> (kind, the id of what it sits in). A quiz sits in a lesson, a test in a module, the exam and the project in a course; an article's
# exercises and practice in the article.
Index = dict[str, tuple[str, str | None]]
COMPLETABLE = ("course", "module", "lesson", "article", "practice")
ASSESSMENTS = ("quiz", "test", "exam")


def index_of(content: TrainingContent) -> Index:
    out: Index = {}
    for curriculum in content.curricula:
        out[curriculum.id] = ("curriculum", None)
    for course in content.courses:
        out[course.id] = ("course", None)
        for module in course.modules:
            out[module.id] = ("module", course.id)
            for test in module.tests:
                out[test.id] = ("test", module.id)
            for lesson in module.lessons:
                out[lesson.id] = ("lesson", module.id)
                for quiz in lesson.quizzes:
                    out[quiz.id] = ("quiz", lesson.id)
                for article in lesson.articles:
                    out[article.id] = ("article", lesson.id)
                    out[article.exercises.id] = ("exercises", article.id)
                    if article.practice:
                        out[article.practice.id] = ("practice", article.id)
        for project in course.projects:
            out[project.id] = ("project", course.id)
        for exam in course.exams:
            out[exam.id] = ("exam", course.id)
    return out


def _assessment(content: TrainingContent, assessment_id: str) -> Assessment | None:
    for course in content.courses:
        for exam in course.exams:
            if exam.id == assessment_id:
                return exam
        for module in course.modules:
            for test in module.tests:
                if test.id == assessment_id:
                    return test
            for lesson in module.lessons:
                for quiz in lesson.quizzes:
                    if quiz.id == assessment_id:
                        return quiz
    return None


# ---------------------------------------------------------------- the courses

def _prune(progress: TrainingProgress, index: Index) -> None:
    """Drop what the learner did with something that is no longer in the courses (or is no longer that kind of thing)."""
    progress.enrolled = {i: at for i, at in progress.enrolled.items() if index.get(i, ("",))[0] == "course"}
    progress.completed = {i: at for i, at in progress.completed.items() if index.get(i, ("",))[0] in COMPLETABLE}
    progress.attempts = {i: a for i, a in progress.attempts.items() if index.get(i, ("",))[0] in ASSESSMENTS}


def save_content(root: Path, draft: TrainingContentDraft) -> TrainingState:
    """Replace the courses. What the learner did is kept, except what names something that is no longer there."""
    with _lock:
        load_content(root)  # a corrupt or newer file is refused here, not overwritten
        content = TrainingContent(curricula=draft.curricula, courses=draft.courses)
        _save_content(root, content)
        progress = load_progress(root)
        _prune(progress, index_of(content))
        _save_progress(root, progress)
        return TrainingState(content=content, progress=progress)


# ---------------------------------------------------------------- the learner

def _mutate(root: Path, change: Callable[[TrainingContent, Index, TrainingProgress], None]) -> TrainingState:
    with _lock:
        content = load_content(root)
        progress = load_progress(root)
        change(content, index_of(content), progress)
        _save_progress(root, progress)
        return TrainingState(content=content, progress=progress)


def _require(index: Index, item_id: str, kinds: tuple[str, ...], what: str) -> None:
    found = index.get(item_id)
    if found is None:
        raise UnknownItemError(f"no {what} {item_id!r}")
    if found[0] not in kinds:
        raise InvalidItemError(f"{item_id!r} is a {found[0]}, not a {what}")


def enrol(root: Path, course_id: str) -> TrainingState:
    """Enrol in a course. A course that requires others opens once they are complete (a course already enrolled in stays so)."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, course_id, ("course",), "course")
        if course_id in progress.enrolled:
            return
        course = next(c for c in content.courses if c.id == course_id)
        titles = {c.id: c.title for c in content.courses}
        missing = [titles[r] for r in course.requires if r in titles and r not in progress.completed]
        if missing:
            raise InvalidItemError(f"{course.title} needs {_and(missing)} complete first")
        progress.enrolled[course_id] = _now()
    return _mutate(root, change)


def _and(words: list[str]) -> str:
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def leave(root: Path, course_id: str) -> TrainingState:
    def change(_content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, course_id, ("course",), "course")
        progress.enrolled.pop(course_id, None)
    return _mutate(root, change)


def set_completed(root: Path, item_id: str) -> TrainingState:
    def change(_content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, item_id, COMPLETABLE, "course, module, lesson, article or practice")
        progress.completed.setdefault(item_id, _now())
    return _mutate(root, change)


def clear_completed(root: Path, item_id: str) -> TrainingState:
    def change(_content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, item_id, COMPLETABLE, "course, module, lesson, article or practice")
        progress.completed.pop(item_id, None)
    return _mutate(root, change)


def record_attempt(root: Path, assessment_id: str, score: float) -> TrainingState:
    """Keep a result. Passing it (the score reaches the pass mark) marks the lesson, module or course it checks complete."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, assessment_id, ASSESSMENTS, "quiz, test or exam")
        assessment = _assessment(content, assessment_id)
        mark = assessment.passMark if assessment else DEFAULT_PASS_MARK
        passed = score >= mark
        now = _now()
        attempts = progress.attempts.setdefault(assessment_id, [])
        attempts.append(Attempt(score=score, passed=passed, at=now))
        del attempts[:-MAX_ATTEMPTS]
        if passed:
            parent = index[assessment_id][1]
            if parent is not None:
                progress.completed.setdefault(parent, now)
    return _mutate(root, change)
