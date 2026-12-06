"""Learning's data: the courses (written in AUI's Instructor, global to the app, in training.json) and one learner's state (enrolment, completion
marks and assessment results, in training-progress.json). The two are separate documents, so saving the courses can never wipe what the learner did.

The course shape is the LUI round's (2026-12-05, lui-v1.md; schema version 3):
- a **curriculum** collects courses (a course may be in several, or none);
- a **course** has modules, one project and one exam, the courses it requires, the wait after a failed test or exam, and what its questions
  cover;
- a **module** (a skillset) has lessons and one **test**, and may require earlier modules or lessons of its course;
- a **lesson** (a topic) has an introduction, articles and one **quiz**, and may require earlier modules or lessons;
- an **article** (a concept) has its reading, its **exercises** (questions in the markup) and an optional **practice**: a task on the course
  project, with checks Learning makes on it (outline, plot, draft, worldbuilding; a reading course's on a Reader book);
- the **project** gathers every article's practice (a writing course's is a Writer project); the **exam** is the course's test bank.

A quiz, a test and the exam are banks: questions in the markup (each `????` line with its permanent id, unique within its text), of which a sitting
draws `draw` (0: all of them, shuffled); the exam draws at least one an article. What a question covers is where it was written unless `covers`
says otherwise: keyed `<owner id>#<question id>`, its owner being the article's exercises, a quiz, a test or the exam. Every description and text
is in Scriblr's markup. List order is the display order. Ids are unique across the whole document, made once, never shown or edited."""

from datetime import datetime
from typing import Annotated, Any, Literal, Optional

from pydantic import BaseModel, Field, StringConstraints, model_validator

from .schema import utcnow

TRAINING_SCHEMA_VERSION = 3

ID_PATTERN = r"^[A-Za-z0-9_-]{1,80}$"
Id = Annotated[str, StringConstraints(pattern=ID_PATTERN)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Description = Annotated[str, StringConstraints(max_length=2000)]
Hue = Annotated[int, Field(ge=0, le=360)]
# `<owner id>#<question id>`: a question of an article's exercises, a quiz, a test or an exam.
QuestionKey = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,80}#[A-Za-z0-9_-]{1,40}$")]
Word = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]

MAX_CURRICULA = 50
MAX_COURSES = 500
MAX_MODULES = 100
MAX_LESSONS = 200
MAX_ARTICLES = 100
MAX_CHECKS = 20
MAX_REQUIRES = 50
MAX_COVERS = 5000
# One quiz per lesson, one test per module, one exam and one project per course.
MAX_ASSESSMENTS = 1
MAX_PROJECTS = 1
MAX_BODY = 100_000
MAX_ATTEMPTS = 20
# The longest answer kept (free writing), and the most answers one check sends.
MAX_ANSWER = 5000
MAX_ANSWERS = 500
MAX_WAIT_HOURS = 720
DEFAULT_PASS_MARK = 70


class Assessment(BaseModel):
    """A quiz (in a lesson), a test (in a module) or the exam (in a course): a bank of questions in the markup, of which a sitting draws `draw`
    (0: every question, shuffled; the exam draws at least one an article, whatever `draw` says). A result is a score the learner got."""

    id: Id
    title: Title
    description: Description = ""
    passMark: int = Field(default=DEFAULT_PASS_MARK, ge=0, le=100)
    text: str = Field(default="", max_length=MAX_BODY)
    draw: int = Field(default=0, ge=0, le=500)


class Exercises(BaseModel):
    """An article's exercises: questions in the markup that check the article (ids are given as the courses are saved)."""

    id: Id
    text: str = Field(default="", max_length=MAX_BODY)


PracticeArea = Literal["outline", "plot", "draft", "world", "reader"]
# What each area can count. Outline: nodes of a kind; plot: plotlines, plotpoints, plotpoints placed on a moment, keywords; draft: words, a
# manual revision; world: characters, maps, items (with fields filled); reader: notes and highlights in a Reader book.
PRACTICE_WHAT: dict[str, tuple[str, ...]] = {
    "outline": ("book", "arc", "chapter", "act", "scene", "moment"),
    "plot": ("plotline", "plotpoint", "placed", "keyword"),
    "draft": ("words", "revision"),
    "world": ("character", "map", "item"),
    "reader": ("note", "highlight"),
}


class PracticeCheck(BaseModel):
    """A check Learning makes on the course project: at least `count` of `what` in `area`, inside the node, plotline or chapter titled
    `within` (none: anywhere), with `fields` filled (worldbuilding) or using `fields` as keywords (plot)."""

    id: Id
    area: PracticeArea
    what: str = Field(min_length=1, max_length=20)
    count: int = Field(default=1, ge=1, le=100_000)
    within: str = Field(default="", max_length=200)
    fields: list[Word] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def _what_fits_area(self) -> "PracticeCheck":
        if self.what not in PRACTICE_WHAT[self.area]:
            raise ValueError(f"a {self.area} check counts {', '.join(PRACTICE_WHAT[self.area])}, not {self.what!r}")
        return self


class Practice(BaseModel):
    """An article's practice: what to do on the course project (in the markup) and the checks that say it is done."""

    id: Id
    text: str = Field(default="", max_length=MAX_BODY)
    checks: list[PracticeCheck] = Field(default_factory=list, max_length=MAX_CHECKS)

    @model_validator(mode="after")
    def _unique_checks(self) -> "Practice":
        ids = [c.id for c in self.checks]
        if len(set(ids)) != len(ids):
            raise ValueError(f"practice {self.id!r} has two checks with one id")
        return self


class Article(BaseModel):
    id: Id
    title: Title
    description: Description = ""
    # The reading, in the markup.
    body: str = Field(default="", max_length=MAX_BODY)
    exercises: Exercises
    practice: Optional[Practice] = None


class Lesson(BaseModel):
    id: Id
    title: Title
    description: Description = ""
    # The introduction to the topic, in the markup.
    intro: str = Field(default="", max_length=MAX_BODY)
    requires: list[Id] = Field(default_factory=list, max_length=MAX_REQUIRES)
    articles: list[Article] = Field(default_factory=list, max_length=MAX_ARTICLES)
    quizzes: list[Assessment] = Field(default_factory=list, max_length=MAX_ASSESSMENTS)


class Module(BaseModel):
    id: Id
    title: Title
    description: Description = ""
    requires: list[Id] = Field(default_factory=list, max_length=MAX_REQUIRES)
    lessons: list[Lesson] = Field(default_factory=list, max_length=MAX_LESSONS)
    tests: list[Assessment] = Field(default_factory=list, max_length=MAX_ASSESSMENTS)


class Project(BaseModel):
    """The course project: every article's practice in one place. A writing course's is a Writer project of this title."""

    id: Id
    title: Title
    description: Description = ""


StaffRole = Literal["helper", "admin", "instructor", "designer", "organizer", "manager", "director", "planner"]
MAX_RECERTIFY_MONTHS = 60


class Course(BaseModel):
    id: Id
    title: Title
    description: Description = ""
    # Its own colour (a hue); none = its first curriculum's.
    hue: Optional[Hue] = None
    # The courses that must be complete before this one starts.
    requires: list[Id] = Field(default_factory=list, max_length=MAX_REQUIRES)
    # Hours before the next attempt at a test or the exam after a failed one (0: none).
    waitHours: int = Field(default=0, ge=0, le=MAX_WAIT_HOURS)
    # What a question covers, where it isn't where it was written: articles, lessons or modules of this course.
    covers: dict[QuestionKey, list[Id]] = Field(default_factory=dict, max_length=MAX_COVERS)
    modules: list[Module] = Field(default_factory=list, max_length=MAX_MODULES)
    projects: list[Project] = Field(default_factory=list, max_length=MAX_PROJECTS)
    exams: list[Assessment] = Field(default_factory=list, max_length=MAX_ASSESSMENTS)
    # The staff roles it is needed for (LUI L8: being made one needs it complete), and how long it lasts for them in months (0: for good; past
    # that the holder recertifies by passing the post-test again).
    roles: list[StaffRole] = Field(default_factory=list, max_length=8)
    recertifyMonths: int = Field(default=0, ge=0, le=MAX_RECERTIFY_MONTHS)

    @model_validator(mode="after")
    def _roles_once(self) -> "Course":
        self.roles = list(dict.fromkeys(self.roles))
        return self


# The service a curriculum belongs to (UUI U1): Learning follows the plan, so writer curricula show with Writer or Both, reader curricula with
# Reader or Both, and user curricula (user training, and any other) on every plan.
CurriculumService = Literal["user", "writer", "reader"]


class Curriculum(BaseModel):
    """A collection of courses, in order."""

    id: Id
    title: Title
    description: Description = ""
    hue: Optional[Hue] = None
    service: CurriculumService = "user"
    courseIds: list[Id] = Field(default_factory=list, max_length=MAX_COURSES)

    @model_validator(mode="before")
    @classmethod
    def _service_of_old(cls, value: Any) -> Any:
        # A curriculum saved before services: the seeded Writer and Reader curricula (ids "writer" and "reader") are theirs; the rest are user.
        if isinstance(value, dict) and "service" not in value and value.get("id") in ("writer", "reader"):
            return {**value, "service": value["id"]}
        return value


def reading_order(course: Course) -> list[tuple[str, str, str]]:
    """The course's modules and lessons in reading order: (kind, id, the id of the module it is in)."""
    out: list[tuple[str, str, str]] = []
    for module in course.modules:
        out.append(("module", module.id, module.id))
        for lesson in module.lessons:
            out.append(("lesson", lesson.id, module.id))
    return out


def ids_of(course: Course) -> list[str]:
    ids = [course.id]
    for module in course.modules:
        ids.append(module.id)
        ids.extend(t.id for t in module.tests)
        for lesson in module.lessons:
            ids.append(lesson.id)
            ids.extend(q.id for q in lesson.quizzes)
            for article in lesson.articles:
                ids.extend((article.id, article.exercises.id))
                if article.practice:
                    ids.append(article.practice.id)
    ids.extend(p.id for p in course.projects)
    ids.extend(x.id for x in course.exams)
    return ids


def _check_course(course: Course, course_ids: set[str]) -> None:
    for required in course.requires:
        if required == course.id:
            raise ValueError(f"course {course.id!r} requires itself")
        if required not in course_ids:
            raise ValueError(f"course {course.id!r} requires {required!r}, which is not a course")
    # A module or lesson requires only what comes before it in the course, and never the module it is in: so nothing waits on itself.
    order = reading_order(course)
    at = {item_id: i for i, (_, item_id, _) in enumerate(order)}
    for i, (kind, item_id, module_id) in enumerate(order):
        node = next(m for m in course.modules if m.id == item_id) if kind == "module" else next(
            lesson for m in course.modules for lesson in m.lessons if lesson.id == item_id)
        for required in node.requires:
            if required not in at:
                raise ValueError(f"{kind} {item_id!r} requires {required!r}, which is not a module or lesson of its course")
            if at[required] >= i or required == module_id:
                raise ValueError(f"{kind} {item_id!r} requires {required!r}, which does not come before it")
    targets = {item_id for _, item_id, _ in order} | {a.id for m in course.modules for lesson in m.lessons for a in lesson.articles}
    for key, items in course.covers.items():
        for item in items:
            if item not in targets:
                raise ValueError(f"question {key!r} covers {item!r}, which is not an article, lesson or module of {course.id!r}")


def _acyclic(courses: list[Course]) -> None:
    needs = {c.id: c.requires for c in courses}
    state: dict[str, int] = {}

    def visit(cid: str) -> None:
        state[cid] = 1
        for nxt in needs.get(cid, []):
            if state.get(nxt) == 1:
                raise ValueError(f"courses {cid!r} and {nxt!r} require each other")
            if state.get(nxt) is None:
                visit(nxt)
        state[cid] = 2

    for cid in needs:
        if cid not in state:
            visit(cid)


class TrainingContentDraft(BaseModel):
    """What a save sends: the curricula and the courses (the schema version is the server's)."""

    curricula: list[Curriculum] = Field(default_factory=list, max_length=MAX_CURRICULA)
    courses: list[Course] = Field(default_factory=list, max_length=MAX_COURSES)

    @model_validator(mode="after")
    def _consistent(self) -> "TrainingContentDraft":
        seen: set[str] = set()
        ids = [c.id for c in self.curricula]
        for course in self.courses:
            ids.extend(ids_of(course))
        for item in ids:
            if item in seen:
                raise ValueError(f"id {item!r} is used twice: ids are unique across the whole of the courses")
            seen.add(item)
        course_ids = {c.id for c in self.courses}
        for curriculum in self.curricula:
            if len(set(curriculum.courseIds)) != len(curriculum.courseIds):
                raise ValueError(f"curriculum {curriculum.id!r} lists a course twice")
            for course_id in curriculum.courseIds:
                if course_id not in course_ids:
                    raise ValueError(f"curriculum {curriculum.id!r} names {course_id!r}, which is not a course")
        for course in self.courses:
            _check_course(course, course_ids)
        _acyclic(self.courses)
        return self


class TrainingContent(TrainingContentDraft):
    schemaVersion: int = TRAINING_SCHEMA_VERSION


class Attempt(BaseModel):
    score: float = Field(ge=0, le=100)
    passed: bool
    at: datetime = Field(default_factory=utcnow)
    # The answers given in this sitting (LUI L7), so an approved dispute can re-score it; none on attempts kept before.
    answers: list["AnswerIn"] = Field(default_factory=list, max_length=MAX_ANSWERS)


class Answer(BaseModel):
    """The latest answer to one question: what it earned (0-1; none for free writing, which has no score), when, and what was given."""

    credit: Optional[float] = Field(default=None, ge=0, le=1)
    at: datetime = Field(default_factory=utcnow)
    text: str = Field(default="", max_length=MAX_ANSWER)


class Review(BaseModel):
    """An article, lesson or module that wrong answers point to (LUI L3): when, the check that flagged it and how many answers were wrong. `kind`
    "refresh" is an article the pre-test found partly known (some of its questions right, some wrong: LUI L4)."""

    at: datetime = Field(default_factory=utcnow)
    source: str = Field(default="", max_length=80)
    wrong: int = Field(default=1, ge=1)
    kind: Literal["review", "refresh"] = "review"


class Pretest(BaseModel):
    """A course's pre-test (LUI L4): taken once, before the first article, or skipped. The articles it tested out of, and those it found to refresh."""

    at: datetime = Field(default_factory=utcnow)
    skipped: bool = False
    score: Optional[float] = Field(default=None, ge=0, le=100)
    testedOut: list[str] = Field(default_factory=list)
    refresh: list[str] = Field(default_factory=list)


TimeWhere = Literal["learning", "writer"]
SLOTS_A_DAY = 144


class TimeDay(BaseModel):
    """A course's learning time on one local day (LUI L6): the 10-minute slots of the day with activity, on its Learning pages (and in its checks)
    and in the Writer on its project. A slot counts once for each; the day's time is the slots in either."""

    learning: list[Annotated[int, Field(ge=0, lt=SLOTS_A_DAY)]] = Field(default_factory=list)
    writer: list[Annotated[int, Field(ge=0, lt=SLOTS_A_DAY)]] = Field(default_factory=list)


MAX_RATIONALE = 1000
MAX_DISPUTES = 500
DisputeStatus = Literal["waiting", "approved", "declined"]


class Dispute(BaseModel):
    """A learner's dispute of an answer marked wrong (LUI L7): the question (its key), where it was answered (a quiz, test or exam, or an article's
    exercises), the answer and what it earned, and why it should count; then the instructor's decision."""

    id: str = Field(min_length=1, max_length=40)
    key: str = Field(min_length=3, max_length=200)
    checkId: str = Field(min_length=1, max_length=120)
    answer: str = Field(min_length=1, max_length=MAX_ANSWER)
    credit: float = Field(default=0, ge=0, le=1)
    rationale: str = Field(min_length=1, max_length=MAX_RATIONALE)
    at: datetime = Field(default_factory=utcnow)
    status: DisputeStatus = "waiting"
    decidedBy: Optional[str] = None
    decidedByName: str = ""
    decidedAt: Optional[datetime] = None
    # Approved: the share the answer now earns; the instructor's words (the rationale of an approval, why it is declined); attempts re-scored.
    awarded: Optional[float] = Field(default=None, ge=0, le=1)
    explanation: str = Field(default="", max_length=MAX_RATIONALE)
    rescored: int = 0


class TrainingProgress(BaseModel):
    """One learner's state. Ids that are no longer in the courses are dropped when the courses are saved."""

    schemaVersion: int = TRAINING_SCHEMA_VERSION
    # Course id -> when enrolled.
    enrolled: dict[str, datetime] = Field(default_factory=dict)
    # Course, module, lesson, article or practice id -> when marked complete.
    completed: dict[str, datetime] = Field(default_factory=dict)
    # Assessment id -> its attempts, oldest first (the latest MAX_ATTEMPTS).
    attempts: dict[str, list[Attempt]] = Field(default_factory=dict)
    # `<owner id>#<question id>` -> the latest answer to that question (an article's exercises, a quiz, a test or the exam).
    answers: dict[str, Answer] = Field(default_factory=dict)
    # Article, lesson or module id -> why it is to review. Set when a check's answers covering it are wrong, cleared when they are all right.
    review: dict[str, Review] = Field(default_factory=dict)
    # Course id -> its pre-test.
    pretests: dict[str, Pretest] = Field(default_factory=dict)
    # A writing course's id -> its Writer project, made at enrolment (LUI L5); a reading course's id -> the Reader book its practice is on.
    projects: dict[str, str] = Field(default_factory=dict)
    books: dict[str, str] = Field(default_factory=dict)
    # Course id -> local day (YYYY-MM-DD) -> its learning time that day (LUI L6), kept for good.
    time: dict[str, dict[str, TimeDay]] = Field(default_factory=dict)
    # The learner's disputes, oldest first (LUI L7).
    disputes: list[Dispute] = Field(default_factory=list)


class TrainingState(BaseModel):
    content: TrainingContent
    progress: TrainingProgress


class AnswerIn(BaseModel):
    """One question's answer as a check sends it: the question's key (a pulled-in question keeps its own), what it earned, what was given."""

    key: QuestionKey
    credit: Optional[float] = Field(default=None, ge=0, le=1)
    text: str = Field(default="", max_length=MAX_ANSWER)


class AttemptIn(BaseModel):
    score: float = Field(ge=0, le=100)
    answers: list[AnswerIn] = Field(default_factory=list, max_length=MAX_ANSWERS)


class PretestIn(BaseModel):
    """A course's pre-test as a sitting sends it (its score and answers), or `skip`."""

    skip: bool = False
    score: float = Field(default=0, ge=0, le=100)
    answers: list[AnswerIn] = Field(default_factory=list, max_length=MAX_ANSWERS)


class BookIn(BaseModel):
    bookId: str = Field(min_length=1, max_length=120)


class DisputeIn(BaseModel):
    """A dispute as the learner sends it: the question's key, the check it was answered in, the answer and what it earned, and why it should count."""

    key: str = Field(min_length=3, max_length=200)
    checkId: str = Field(min_length=1, max_length=120)
    answer: str = Field(min_length=1, max_length=MAX_ANSWER)
    credit: float = Field(default=0, ge=0, lt=1)
    rationale: str = Field(min_length=1, max_length=MAX_RATIONALE)


class DecisionIn(BaseModel):
    """An instructor's decision: approve (the answer earns `credit`, with an optional rationale) or decline (with why)."""

    approve: bool
    credit: float = Field(default=1, gt=0, le=1)
    explanation: str = Field(default="", max_length=MAX_RATIONALE)


class TimeIn(BaseModel):
    """Activity just now on a course: on its Learning pages or in a check (`learning`), or in the Writer on its project (`writer`)."""

    where: TimeWhere = "learning"


class CheckResult(BaseModel):
    """One practice check on the course project: how much there is of what it counts, how much it needs, and whether that is enough."""

    id: str
    have: int
    need: int
    met: bool


class PracticeResult(BaseModel):
    practiceId: str
    checks: list[CheckResult]
    met: bool


class PracticeOut(BaseModel):
    """A course's practice checked on its project (or book): every practice's checks, and the state after the practice met was marked done."""

    state: TrainingState
    results: list[PracticeResult]
    projectId: Optional[str] = None
    bookId: Optional[str] = None


class ExercisesIn(BaseModel):
    """Answers to an article's exercises. `done`: every question is now answered (right, or written), which marks the article done."""

    answers: list[AnswerIn] = Field(default_factory=list, max_length=MAX_ANSWERS)
    done: bool = False


# Attempt names AnswerIn, defined after it.
Attempt.model_rebuild()
