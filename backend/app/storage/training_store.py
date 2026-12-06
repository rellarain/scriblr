"""Global (not project-scoped) storage for Learning (see training_schema.py): the courses in %APPDATA%\\Scriblr\\training.json and one learner's
progress in training-progress.json, siblings of the projects/ directory. Reuses project_store's atomic-write and quarantine-on-corruption helpers.

A first load seeds the curricula with no courses (the instructors write them), and the courses are saved whole by whoever writes them. Saving them
never touches what the learner did, except to drop what refers to something that is gone. A file from before the LUI round's course shape
(schema 2, or 1) is upgraded once on read: a lesson's material becomes its introduction, its old exercises (a title only) and the projects'
exercise lists go, and the placeholder courses the first versions seeded are cleared (the old file is kept beside it)."""

import json
import shutil
import threading
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Callable

from . import markup_migration, notifications_store, project_store, reader_store, training_disputes, training_practice
from .facet_activity import local_now, slot_of
from .schema import utcnow
from pydantic import BaseModel, ConfigDict, ValidationError

from .training_schema import (
    MAX_BODY,
    MAX_DISPUTES,
    DecisionIn,
    Dispute,
    DisputeIn,
    TimeDay,
    TimeWhere,
    DEFAULT_PASS_MARK,
    MAX_ATTEMPTS,
    TRAINING_SCHEMA_VERSION,
    AnswerIn,
    Answer,
    Assessment,
    Attempt,
    CheckResult,
    PracticeOut,
    PracticeResult,
    Curriculum,
    Pretest,
    Review,
    Course,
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


class WaitError(ValueError):
    """A test or exam failed last time opens again only after its course's wait; the post-test opens once the rest of the course is complete; the
    pre-test is taken once, before the first article."""


class DisputeError(ValueError):
    """A dispute that cannot be sent or decided: the same answer is already waiting, or it was decided already (409)."""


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
# What a question can belong to (its key is `<owner id>#<question id>`), and what wrong answers can flag for review.
QUESTION_OWNERS = ("exercises", "quiz", "test", "exam")
REVIEWABLE = ("article", "lesson", "module")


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
    progress.answers = {k: a for k, a in progress.answers.items() if index.get(k.split("#", 1)[0], ("",))[0] in QUESTION_OWNERS}
    progress.review = {i: r for i, r in progress.review.items() if index.get(i, ("",))[0] in REVIEWABLE}
    progress.pretests = {i: p for i, p in progress.pretests.items() if index.get(i, ("",))[0] == "course"}
    progress.projects = {i: p for i, p in progress.projects.items() if index.get(i, ("",))[0] == "course"}
    progress.books = {i: b for i, b in progress.books.items() if index.get(i, ("",))[0] == "course"}
    progress.time = {i: t for i, t in progress.time.items() if index.get(i, ("",))[0] == "course"}
    progress.disputes = [d for d in progress.disputes if index.get(d.key.split("#", 1)[0], ("",))[0] in QUESTION_OWNERS]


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
        index = index_of(content)
        change(content, index, progress)
        _settle(content, progress)
        _save_progress(root, progress)
        return TrainingState(content=content, progress=progress)


def _mutate_content(root: Path, change: Callable[[TrainingContent, Index, TrainingProgress], None]) -> TrainingState:
    """As `_mutate`, and the courses are written too (a dispute's decision adds an answer under its question)."""
    with _lock:
        content = load_content(root)
        progress = load_progress(root)
        index = index_of(content)
        change(content, index, progress)
        _settle(content, progress)
        _save_content(root, content)
        _save_progress(root, progress)
        return TrainingState(content=content, progress=progress)


def _require(index: Index, item_id: str, kinds: tuple[str, ...], what: str) -> None:
    found = index.get(item_id)
    if found is None:
        raise UnknownItemError(f"no {what} {item_id!r}")
    if found[0] not in kinds:
        raise InvalidItemError(f"{item_id!r} is a {found[0]}, not a {what}")


def service_of(content: TrainingContent, course_id: str) -> str:
    """A course's service: its first curriculum's (writing, reading or user training)."""
    return next((c.service for c in content.curricula if course_id in c.courseIds), "user")


def enrol(root: Path, course_id: str, projects_root: Path | None = None) -> TrainingState:
    """Enrol in a course. A course that requires others opens once they are complete (a course already enrolled in stays so). A writing course with a
    project gets its Writer project now (LUI L5), off the shelves until the course is complete; one kept from an earlier enrolment is used again."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, course_id, ("course",), "course")
        if course_id in progress.enrolled:
            _course_project(content, progress, course_id, projects_root)
            return
        course = next(c for c in content.courses if c.id == course_id)
        titles = {c.id: c.title for c in content.courses}
        missing = [titles[r] for r in course.requires if r in titles and r not in progress.completed]
        if missing:
            raise InvalidItemError(f"{course.title} needs {_and(missing)} complete first")
        progress.enrolled[course_id] = _now()
        _course_project(content, progress, course_id, projects_root)
    return _mutate(root, change)


def _course_project(content: TrainingContent, progress: TrainingProgress, course_id: str, projects_root: Path | None) -> None:
    """Make a writing course's project if it has none (or its project is gone)."""
    course = next(c for c in content.courses if c.id == course_id)
    if projects_root is None or not course.projects or service_of(content, course_id) != "writer":
        return
    known = {p.projectId for p in project_store.list_projects(projects_root)}
    if progress.projects.get(course_id) in known:
        return
    made = project_store.create_project(projects_root, course.projects[0].title, course_id=course_id)
    progress.projects[course_id] = made.projectId


def set_book(root: Path, course_id: str, book_id: str) -> TrainingState:
    """The Reader book a reading course's practice is checked on."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, course_id, ("course",), "course")
        progress.books[course_id] = book_id
    return _mutate(root, change)


def record_time(root: Path, course_id: str, where: TimeWhere, now: datetime | None = None) -> TrainingState:
    """Activity on a course just now (LUI L6): the local 10-minute slot it falls in counts as learning time for that course, on its Learning pages
    or in the Writer on its project. Only a course enrolled in keeps time; the same slot is counted once."""
    moment = now or local_now()
    day, slot = moment.date().isoformat(), slot_of(moment)

    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, course_id, ("course",), "course")
        if course_id not in progress.enrolled:
            return
        days = progress.time.setdefault(course_id, {})
        entry = days.setdefault(day, TimeDay())
        slots = getattr(entry, where)
        if slot not in slots:
            slots.append(slot)
            slots.sort()
    return _mutate(root, change)


def check_practice(root: Path, course_id: str, projects_root: Path) -> PracticeOut:
    """Check every practice of a course on its project (a writing course's Writer project) or its book (a reading course's notes and highlights in the
    book chosen for it). A practice whose checks are all met is marked done (it stays done)."""
    results: list[PracticeResult] = []
    found: dict[str, str | None] = {"projectId": None, "bookId": None}

    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, course_id, ("course",), "course")
        course = next(c for c in content.courses if c.id == course_id)
        project_id = progress.projects.get(course_id)
        pf = None
        if project_id:
            try:
                pf = project_store.load_project(projects_root, project_id)
            except Exception:  # noqa: BLE001 -- a project cleared or unreadable counts nothing
                pf = None
        found["projectId"] = project_id if pf is not None else None
        book_id = progress.books.get(course_id)
        found["bookId"] = book_id
        notes = reader_store.load_file(root).notes if book_id else []
        now = _now()
        for module in course.modules:
            for lesson in module.lessons:
                for article in lesson.articles:
                    practice = article.practice
                    if practice is None:
                        continue
                    checks = []
                    for check in practice.checks:
                        have = training_practice.count_in_book(notes, book_id, check) if check.area == "reader" else (
                            training_practice.count_in_project(pf, check) if pf is not None else 0)
                        checks.append(CheckResult(id=check.id, have=have, need=check.count, met=have >= check.count))
                    met = bool(checks) and all(c.met for c in checks)
                    if met:
                        progress.completed.setdefault(practice.id, now)
                    results.append(PracticeResult(practiceId=practice.id, checks=checks, met=met))

    state = _mutate(root, change)
    return PracticeOut(state=state, results=results, projectId=found["projectId"], bookId=found["bookId"])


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


def _course_of(content: TrainingContent, index: Index, item_id: str) -> Course | None:
    """The course an id is in (walking up its parents)."""
    at: str | None = item_id
    while at is not None and at in index and index[at][0] != "course":
        at = index[at][1]
    return next((c for c in content.courses if c.id == at), None) if at is not None else None


def _covered(content: TrainingContent, index: Index, key: str) -> list[str]:
    """What a question covers: what the instructor tagged it with, else its home (an exercise's article, a quiz's lesson, a test's module; an exam's own
    questions have none)."""
    owner = key.split("#", 1)[0]
    course = _course_of(content, index, owner)
    if course is None:
        return []
    if key in course.covers:
        return list(course.covers[key])
    kind, parent = index.get(owner, ("", None))
    return [parent] if kind in ("exercises", "quiz", "test") and parent else []


def _take_answers(content: TrainingContent, index: Index, progress: TrainingProgress, answers: list[AnswerIn], source: str, now: datetime) -> None:
    """Keep each answer, and flag for review what wrong answers point to; what this check covered with only right answers is cleared."""
    wrong: dict[str, int] = {}
    right: set[str] = set()
    for a in answers:
        if index.get(a.key.split("#", 1)[0], ("",))[0] not in QUESTION_OWNERS:
            continue
        progress.answers[a.key] = Answer(credit=a.credit, at=now, text=a.text)
        if a.credit is None:
            continue
        for item in _covered(content, index, a.key):
            if a.credit < 1:
                wrong[item] = wrong.get(item, 0) + 1
            else:
                right.add(item)
    for item in right - wrong.keys():
        progress.review.pop(item, None)
    for item, n in wrong.items():
        progress.review[item] = Review(at=now, source=source, wrong=n)


def next_try(content: TrainingContent, index: Index, progress: TrainingProgress, assessment_id: str) -> datetime | None:
    """When a test or exam failed last time opens again (its course's wait after that attempt), or None when it is open. Quizzes are always open."""
    if index.get(assessment_id, ("",))[0] not in ("test", "exam"):
        return None
    attempts = progress.attempts.get(assessment_id) or []
    course = _course_of(content, index, assessment_id)
    if not attempts or attempts[-1].passed or course is None or course.waitHours == 0:
        return None
    opens = attempts[-1].at + timedelta(hours=course.waitHours)
    return opens if _now() < opens else None


def rest_left(course: Course, progress: TrainingProgress) -> dict[str, int]:
    """What of a course is still to do before its post-test: articles not done, quizzes and tests not passed (or their lesson or module not complete),
    practice not met."""
    done = progress.completed
    passed = lambda aid: any(a.passed for a in progress.attempts.get(aid, []))  # noqa: E731
    lessons = [lesson for m in course.modules for lesson in m.lessons]
    return {
        "articles": sum(1 for lesson in lessons for a in lesson.articles if a.id not in done),
        "quizzes": sum(1 for lesson in lessons for q in lesson.quizzes if not passed(q.id) and lesson.id not in done),
        "tests": sum(1 for m in course.modules for t in m.tests if not passed(t.id) and m.id not in done),
        "practice": sum(1 for lesson in lessons for a in lesson.articles if a.practice and a.practice.id not in done),
    }


def _settle(content: TrainingContent, progress: TrainingProgress) -> None:
    """A course enrolled in with no exam is complete once the rest of it is (with an exam, passing the post-test completes it)."""
    for course in content.courses:
        if course.id in progress.enrolled and course.id not in progress.completed and not course.exams and course.modules:
            if not any(rest_left(course, progress).values()):
                progress.completed[course.id] = _now()


def record_pretest(root: Path, course_id: str, skip: bool, score: float, answers: list[AnswerIn]) -> TrainingState:
    """A course's pre-test, taken once, before the first article (or skipped). An article whose questions are all answered right is tested out of (done);
    one with some right and some wrong is flagged to refresh; all wrong, it is learnt as usual. A lesson or module whose articles are all tested out of
    is complete."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, course_id, ("course",), "course")
        course = next(c for c in content.courses if c.id == course_id)
        if not course.exams:
            raise InvalidItemError(f"{course.title} has no exam to take as a pre-test")
        if course_id in progress.pretests:
            raise WaitError("the pre-test is taken once")
        articles = [a for m in course.modules for lesson in m.lessons for a in lesson.articles]
        if any(a.id in progress.completed for a in articles):
            raise WaitError("the pre-test comes before the first article")
        now = _now()
        if skip:
            progress.pretests[course_id] = Pretest(at=now, skipped=True)
            return
        credits: dict[str, list[float]] = {}
        for a in answers:
            if index.get(a.key.split("#", 1)[0], ("",))[0] not in QUESTION_OWNERS:
                continue
            progress.answers[a.key] = Answer(credit=a.credit, at=now, text=a.text)
            if a.credit is None:
                continue
            for item in _covered(content, index, a.key):
                credits.setdefault(item, []).append(a.credit)
        tested: list[str] = []
        refresh: list[str] = []
        for article in articles:
            got = credits.get(article.id)
            if not got:
                continue
            if all(c == 1 for c in got):
                tested.append(article.id)
                progress.completed.setdefault(article.id, now)
                progress.review.pop(article.id, None)
            elif any(c == 1 for c in got):
                refresh.append(article.id)
                progress.review[article.id] = Review(at=now, source=course.exams[0].id, wrong=sum(1 for c in got if c < 1), kind="refresh")
        out = set(tested)
        for m in course.modules:
            module_articles = [a.id for lesson in m.lessons for a in lesson.articles]
            for lesson in m.lessons:
                if lesson.articles and all(a.id in out for a in lesson.articles):
                    progress.completed.setdefault(lesson.id, now)
            if module_articles and all(a in out for a in module_articles):
                progress.completed.setdefault(m.id, now)
        progress.pretests[course_id] = Pretest(at=now, score=score, testedOut=tested, refresh=refresh)
    return _mutate(root, change)


def record_attempt(root: Path, assessment_id: str, score: float, answers: list[AnswerIn] | None = None) -> TrainingState:
    """Keep a result, and the answers given (what they point to is flagged for review). Passing (the score reaches the pass mark) marks the lesson,
    module or course it checks complete. A test or exam failed last time is refused until its course's wait is over."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, assessment_id, ASSESSMENTS, "quiz, test or exam")
        if index[assessment_id][0] == "exam":
            course = _course_of(content, index, assessment_id)
            if course is not None and any(rest_left(course, progress).values()):
                raise WaitError("the post-test opens once the rest of the course is complete")
        opens = next_try(content, index, progress, assessment_id)
        if opens is not None:
            raise WaitError(f"the next try opens at {opens.isoformat()}")
        assessment = _assessment(content, assessment_id)
        mark = assessment.passMark if assessment else DEFAULT_PASS_MARK
        passed = score >= mark
        now = _now()
        attempts = progress.attempts.setdefault(assessment_id, [])
        attempts.append(Attempt(score=score, passed=passed, at=now, answers=[a for a in (answers or []) if a.key.split("#", 1)[0] in index]))
        del attempts[:-MAX_ATTEMPTS]
        _take_answers(content, index, progress, answers or [], assessment_id, now)
        if passed:
            parent = index[assessment_id][1]
            if parent is not None:
                course = _course_of(content, index, assessment_id)
                if index[assessment_id][0] == "exam" and course is not None and course.recertifyMonths > 0 and parent in progress.completed:
                    progress.completed[parent] = now  # a role course's post-test passed again: recertified (LUI L8)
                else:
                    progress.completed.setdefault(parent, now)
    return _mutate(root, change)


def dispute(root: Path, body: DisputeIn) -> TrainingState:
    """A learner disputes an answer marked wrong, with why it should count (LUI L7). It waits for an instructor (the Office Inbox's Disputes)."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        owner = body.key.split("#", 1)[0]
        _require(index, owner, QUESTION_OWNERS, "quiz, test, exam or article's exercises")
        _require(index, body.checkId, QUESTION_OWNERS, "quiz, test, exam or article's exercises")
        if "#" not in body.key or not body.key.split("#", 1)[1]:
            raise InvalidItemError("a question's key is its owner and its id: 'owner#id'")
        if body.answer.strip().startswith("+"):
            raise InvalidItemError("an answer starting with + cannot be an accepted answer (it would be read as a keyword check)")
        if any(d.status == "waiting" and d.key == body.key and training_disputes.same_answer(body.answer, d.answer) for d in progress.disputes):
            raise DisputeError("this answer to this question is already waiting for an instructor")
        progress.disputes.append(Dispute(
            id=f"dsp_{uuid.uuid4().hex[:10]}", key=body.key, checkId=body.checkId, answer=body.answer.strip(), credit=body.credit,
            rationale=body.rationale.strip(), at=_now(),
        ))
        decided = [d for d in progress.disputes if d.status != "waiting"]
        while len(progress.disputes) > MAX_DISPUTES and decided:
            progress.disputes.remove(decided.pop(0))
    return _mutate(root, change)


def _owner_text(content: TrainingContent, owner_id: str) -> tuple[object, str] | None:
    """The thing that holds a question's markup (an assessment, or an article's exercises), and the field it is in."""
    for course in content.courses:
        for x in course.exams:
            if x.id == owner_id:
                return x, "text"
        for m in course.modules:
            for t in m.tests:
                if t.id == owner_id:
                    return t, "text"
            for lesson in m.lessons:
                for q in lesson.quizzes:
                    if q.id == owner_id:
                        return q, "text"
                for a in lesson.articles:
                    if a.exercises.id == owner_id:
                        return a.exercises, "text"
    return None


def _check_title(content: TrainingContent, index: Index, check_id: str) -> str:
    kind = index.get(check_id, ("",))[0]
    holder = _owner_text(content, check_id)
    if kind == "exercises":
        article = index[check_id][1]
        title = next((a.title for c in content.courses for m in c.modules for lesson in m.lessons for a in lesson.articles if a.id == article), "")
        return f"Exercises of {title}"
    title = getattr(holder[0], "title", "") if holder else ""
    return f"{kind.capitalize()}: {title}" if title else kind.capitalize()


def decide_dispute(root: Path, dispute_id: str, decision: DecisionIn, by_id: str, by_name: str) -> TrainingState:
    """An instructor approves a dispute (the answer is written under its question as an accepted answer, earning `credit`, with the rationale; every
    kept attempt that gave it, and the latest answer, re-scored) or declines it (written as an answer that earns nothing, with why). The learner is
    told in Notifications."""
    notice: dict[str, str] = {}

    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        d = next((x for x in progress.disputes if x.id == dispute_id), None)
        if d is None:
            raise UnknownItemError(f"no dispute '{dispute_id}'")
        if d.status != "waiting":
            raise DisputeError(f"this dispute was {d.status} already")
        if not decision.approve and not decision.explanation.strip():
            raise InvalidItemError("a declined dispute needs its explanation")
        owner, qid = d.key.split("#", 1)
        holder = _owner_text(content, owner)
        if holder is None:
            raise UnknownItemError(f"no quiz, test, exam or exercises '{owner}'")
        obj, field = holder
        credit = decision.credit if decision.approve else 0.0
        why = decision.explanation.strip() or ("Accepted after a learner’s dispute." if decision.approve else "")
        text = training_disputes.add_answer(getattr(obj, field), qid, d.answer, credit, why)
        if text is None:
            raise UnknownItemError(f"no question '{qid}' in '{owner}'")
        if len(text) > MAX_BODY:
            raise InvalidItemError("the question's text would be too long with this answer")
        setattr(obj, field, text)
        rescored = 0
        latest_score: float | None = None
        if decision.approve:
            # every kept attempt (of any check: a question can be drawn into several) that gave this answer, and the latest answer to the question
            for check_id, attempts in progress.attempts.items():
                assessment = _assessment(content, check_id)
                mark = assessment.passMark if assessment else DEFAULT_PASS_MARK
                for att in attempts:
                    changed = False
                    for a in att.answers:
                        if a.key == d.key and a.credit is not None and a.credit < credit and training_disputes.same_answer(a.text, d.answer):
                            a.credit = credit
                            changed = True
                    if not changed:
                        continue
                    att.score = training_disputes.rescore(a.credit for a in att.answers)
                    was = att.passed
                    att.passed = att.score >= mark
                    rescored += 1
                    if att.passed and not was:
                        parent = index[check_id][1] if check_id in index else None
                        if parent is not None:
                            progress.completed.setdefault(parent, _now())
                    if check_id == d.checkId and att is attempts[-1]:
                        latest_score = att.score  # the latest sitting of the check disputed was re-scored: its new score is told
            latest = progress.answers.get(d.key)
            if latest and latest.credit is not None and latest.credit < credit and training_disputes.same_answer(latest.text, d.answer):
                latest.credit = credit
                if not progress.attempts.get(d.checkId):
                    rescored += 1
        d.status = "approved" if decision.approve else "declined"
        d.decidedBy, d.decidedByName, d.decidedAt = by_id, by_name, _now()
        d.awarded = credit if decision.approve else None
        d.explanation = decision.explanation.strip()
        d.rescored = rescored
        title = _check_title(content, index, d.checkId)
        if decision.approve:
            share = "full credit" if credit >= 1 else "half credit" if abs(credit - 0.5) < 1e-9 else f"{round(credit * 100)}% credit"
            score = f" Your score is now {latest_score:g}%." if latest_score is not None else ""
            notice["text"] = f"Your dispute was accepted · {title}: “{d.answer}” now earns {share}.{score}"
        else:
            notice["text"] = f"Your dispute was declined · {title}: {d.explanation}"
        notice["key"], notice["target"] = f"dispute:{d.id}", d.checkId

    with _lock:
        state = _mutate_content(root, change)
    if notice:
        text = notice["text"] if len(notice["text"]) <= 500 else notice["text"][:497] + "…"
        notifications_store.push(root, [notifications_store.NewNotice(
            key=notice["key"], kind="feedback", text=text,
            open=notifications_store.NoticeOpen(page="learning", target=notice["target"], label="Open Learning"),
        )])
    return state


def record_exercises(root: Path, exercises_id: str, answers: list[AnswerIn], done: bool) -> TrainingState:
    """Keep answers to an article's exercises (what wrong ones point to is flagged for review, right ones clear it). `done`: every question is answered,
    which marks the article done."""
    def change(content: TrainingContent, index: Index, progress: TrainingProgress) -> None:
        _require(index, exercises_id, ("exercises",), "article's exercises")
        now = _now()
        _take_answers(content, index, progress, answers, exercises_id, now)
        article = index[exercises_id][1]
        if done and article is not None:
            progress.completed.setdefault(article, now)
    return _mutate(root, change)
