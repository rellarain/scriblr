"""The plan of the global Schedule (docs/requirements/schedule-v1.md; roadmap GS4): a project's lanes, phases with their milestones, and the items in
them, the seven kinds; and what the writer keeps beside the account (the pledge, the library, the writer's own items).

A project keeps its plan in `ProjectFile.plan` (file version 13; until the Writer switches over, GS9, the file stays at version 12 and the older
`planner` is what the app reads). Dates are local YYYY-MM-DD; times of day are minutes from midnight (0 to 1440); weekdays are 0 = Monday to
6 = Sunday, as in the older planner.

Like the other sections, a plan is repaired rather than refused: an item, a phase or a lane that cannot be read is dropped on its own, so one odd
entry does not take the plan down with it, and what one part says of another (an item's phase, a phase's lane, a milestone it starts after) is put
right when it points at something that is gone.

A milestone is named by its phase's id and its number, two digits (DR01); its **key** is that name. A phase that repeats carries the numbering on in
its later rounds (round two of RV, with two milestones, has RV03 and RV04)."""
from __future__ import annotations

import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, ValidationError, field_validator, model_validator

PLAN_VERSION = 1
DAY_MINUTES = 24 * 60
LANES_MAX = 30
PHASES_MAX = 100
ITEMS_MAX = 2000
STEPS_MAX = 100
MILESTONES_MAX = 20
AIMS_MAX = 20
OCCURRENCES_MAX = 20000
LIBRARY_MAX = 500
OWN_ITEMS_MAX = 500
# The lane a project's items in no phase go to when they name none: the project's Ongoing lane, on its own, the whole time.
ONGOING_LANE = "ongoing"
_PHASE_ID = re.compile(r"^[A-Z]{1,3}$")
_KEY = re.compile(r"^([A-Z]{1,3})(\d{2})$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

ItemKind = Literal["task", "routine", "exercise", "process", "checklist", "goal"]
RepeatType = Literal["regular", "irregular", "spontaneous", "eventual"]
DeadlineKind = Literal["strict", "loose", "free"]
EstimateBasis = Literal["goals", "logged", "sla"]
PhaseRepeatMode = Literal["back", "count", "until"]
GoalPreset = Literal["plotline", "character", "item", "place", "outlined", "drafted", "revised", "words"]
GoalPart = Literal["all", "category", "element", "book"]
RuleOp = Literal["required", "optional", "atLeast", "between"]
OccurrenceStatus = Literal["done", "started", "skipped", "moved"]
Facet = Literal["outline", "plot", "draft", "revision", "project"]
TargetTree = Literal["outline", "plot"]
LibraryKind = Literal["process", "checklist", "routine", "exercise", "task", "phase"]
PledgePer = Literal["day", "week", "month"]


def milestone_key(phase_id: str, n: int) -> str:
    return f"{phase_id}{n:02d}"


def split_key(key: str) -> Optional[tuple[str, int]]:
    """A milestone's key as its phase's id and its number; None when it is not a key."""
    m = _KEY.match(key or "")
    return (m.group(1), int(m.group(2))) if m else None


def _date_or_none(value: Any) -> Any:
    return value if isinstance(value, str) and _DATE.match(value) else None


def _weekdays(value: Any) -> list[int]:
    if not isinstance(value, list):
        return []
    return sorted({d for d in value if isinstance(d, int) and not isinstance(d, bool) and 0 <= d <= 6})


def _kept(model: type[BaseModel], value: Any, limit: int) -> Any:
    """A list of entries with the ones that cannot be read left out, at most `limit` of them."""
    if not isinstance(value, list):
        return []
    out = []
    for entry in value:
        if len(out) >= limit:
            break
        try:
            out.append(model.model_validate(entry))
        except ValidationError:
            continue
    return out


# ---------------------------------------------------------------- small parts


class TimeSpan(BaseModel):
    """A stretch of the day, in minutes from midnight."""

    start: int = Field(ge=0, lt=DAY_MINUTES)
    end: int = Field(gt=0, le=DAY_MINUTES)

    @model_validator(mode="after")
    def _order(self) -> "TimeSpan":
        if self.end <= self.start:
            self.end = min(DAY_MINUTES, self.start + 15)
        return self


class NthWeekday(BaseModel):
    """The nth weekday of the month (5 = its last)."""

    n: int = Field(ge=1, le=5)
    weekday: int = Field(ge=0, le=6)


class RepeatEnd(BaseModel):
    """When a repeating item stops: on a day, after so many times, or when its phase ends."""

    on: Optional[str] = None
    times: Optional[int] = Field(default=None, ge=1, le=10000)
    withPhase: bool = False

    _on = field_validator("on", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))


class Repeat(BaseModel):
    """How an item comes back. Regular: on set days of the week, a day of the month, the nth weekday of the month or the month's last day.
    Irregular: every so many days or weeks, counted from when it was last done or from its first day. Spontaneous: once, not kept. Eventual:
    once, and kept as a template in the library."""

    type: RepeatType = "spontaneous"
    days: list[int] = Field(default_factory=list)
    monthDay: Optional[int] = Field(default=None, ge=1, le=31)
    nth: Optional[NthWeekday] = None
    lastDay: bool = False
    every: int = Field(default=1, ge=1, le=365)
    unit: Literal["day", "week"] = "day"
    countFrom: Literal["done", "start"] = "done"
    start: Optional[str] = None
    ends: Optional[RepeatEnd] = None

    _start = field_validator("start", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))

    _days = field_validator("days", mode="before")(classmethod(lambda cls, v: _weekdays(v)))


class Step(BaseModel):
    """A task nested in a process, a checklist or a routine."""

    id: str = Field(min_length=1, max_length=80)
    text: str = Field(default="", max_length=300)
    done: bool = False
    doneOn: Optional[str] = None
    date: Optional[str] = None
    time: Optional[TimeSpan] = None
    estimateMinutes: Optional[int] = Field(default=None, ge=1, le=DAY_MINUTES)

    _dates = field_validator("doneOn", "date", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))


class GoalRule(BaseModel):
    """One condition of a measured goal: a part of the thing measured (`key`: title, description, keywords, plotpoints, picture, chapters,
    assigned, place, words, status, revisions, read ...) that is required, optional, at least `min`, or between `min` and `max`."""

    key: str = Field(min_length=1, max_length=40)
    op: RuleOp = "required"
    min: Optional[float] = Field(default=None, ge=0)
    max: Optional[float] = Field(default=None, ge=0)


class MeasuredGoal(BaseModel):
    """What a measured goal counts in the project: a preset (complete plotlines, characters, items, places; outlined, drafted, revised chapters;
    words written), the part it looks at (everything, or some categories, elements or books), its rules, and a category's own rules. A thing that
    is partly there counts for the share it has (`partial`)."""

    preset: GoalPreset = "plotline"
    part: GoalPart = "all"
    partIds: list[str] = Field(default_factory=list, max_length=50)
    rules: list[GoalRule] = Field(default_factory=list, max_length=20)
    categoryRules: dict[str, list[GoalRule]] = Field(default_factory=dict)
    words: Optional[int] = Field(default=None, ge=1)
    partial: bool = True


class ExerciseSpec(BaseModel):
    prompt: str = Field(default="", max_length=2000)
    minutes: int = Field(default=10, ge=1, le=DAY_MINUTES)


# ---------------------------------------------------------------- items


class Item(BaseModel):
    """One of the kinds a phase holds (or a lane, with no phase): a task, a routine, an exercise, a process (its tasks in order), a checklist
    (its tasks together, in any order) or a measured goal.

    `at` is its stretch of its phase, as shares of the phase's length (0 to 1); `row` stacks it with others that run together, and `afterId`
    chains it to run after another. With no `time` it is an any-time item, in its day's anytime area."""

    id: str = Field(min_length=1, max_length=80)
    kind: ItemKind = "task"
    title: str = Field(default="", max_length=300)
    notes: str = Field(default="", max_length=2000)
    phaseId: Optional[str] = None
    laneId: Optional[str] = None
    at: tuple[float, float] = (0.0, 1.0)
    row: int = Field(default=0, ge=0, le=30)
    afterId: Optional[str] = None
    date: Optional[str] = None
    time: Optional[TimeSpan] = None
    repeat: Optional[Repeat] = None
    steps: list[Step] = Field(default_factory=list)
    done: Optional[str] = None  # a task (or a whole process or checklist), the day it was done
    estimateMinutes: Optional[int] = Field(default=None, ge=1, le=100 * DAY_MINUTES)
    exercise: Optional[ExerciseSpec] = None
    goal: Optional[MeasuredGoal] = None
    # The library template it follows: what is under way stays as it is, what comes next follows the template.
    templateId: Optional[str] = None
    facet: Optional[Facet] = None
    nodeId: Optional[str] = None
    tree: Optional[TargetTree] = None
    addedOn: Optional[str] = None

    _dates = field_validator("date", "done", "addedOn", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))

    @field_validator("steps", mode="before")
    @classmethod
    def _steps(cls, value: Any) -> Any:
        return _kept(Step, value, STEPS_MAX)

    @field_validator("at", mode="before")
    @classmethod
    def _at(cls, value: Any) -> Any:
        try:
            a, b = (min(1.0, max(0.0, float(x))) for x in value)
        except (TypeError, ValueError):
            return (0.0, 1.0)
        return (a, b) if b > a else (a, min(1.0, a + 0.1)) if a < 1 else (0.9, 1.0)


# ---------------------------------------------------------------- phases and lanes


class Deadline(BaseModel):
    """Strict: a locked date. Loose: a date and a day to review it. Free: it moves, worked out from what is left and the pledged time."""

    kind: DeadlineKind = "free"
    date: Optional[str] = None
    review: Optional[str] = None

    _dates = field_validator("date", "review", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))

    @model_validator(mode="after")
    def _repair(self) -> "Deadline":
        if self.kind != "free" and self.date is None:
            self.kind = "free"
        if self.kind == "free":
            self.date = None
        if self.kind != "loose":
            self.review = None
        return self


class Estimate(BaseModel):
    """The phase's estimate in hours, and where its items' expected times come from: the writer's goals, the logged activity, or (the Office)
    the SLAs."""

    hours: float = Field(default=0, ge=0, le=100000)
    basis: EstimateBasis = "goals"


class WordAim(BaseModel):
    """A phase's word goal; its pace is worked out over the phase's days from `baseline`, the project's words when the phase started."""

    goal: int = Field(ge=1, le=100_000_000)
    baseline: Optional[int] = Field(default=None, ge=0)


class Aim(BaseModel):
    """One of the week's three to five aims of a phase."""

    id: str = Field(min_length=1, max_length=80)
    text: str = Field(default="", max_length=300)
    done: bool = False
    week: Optional[str] = None  # the first day of the week it is for

    _week = field_validator("week", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))


class MilestoneCondition(BaseModel):
    """A condition of a milestone of its own, beside the items before it being done: words, a share of a measured goal of the phase, or something
    said in words (a revision pass's goal: revisions resolved, words cut, chapters read)."""

    text: str = Field(default="", max_length=300)
    goalId: Optional[str] = None
    share: Optional[float] = Field(default=None, ge=0, le=1)
    words: Optional[int] = Field(default=None)


class Milestone(BaseModel):
    """A strip dividing a phase: reached when the items in its stage are done and its conditions are met. Until it is reached it sits on `date`
    when it has one (a day it aims for; a locked one keeps it whatever comes), else at `at` of the phase; the last one ends the phase."""

    n: int = Field(ge=1, le=99)
    title: str = Field(default="", max_length=200)
    at: Optional[float] = Field(default=None, ge=0, le=1)
    date: Optional[str] = None
    locked: bool = False
    reached: Optional[str] = None
    conditions: list[MilestoneCondition] = Field(default_factory=list, max_length=8)

    _dates = field_validator("date", "reached", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))

    @model_validator(mode="after")
    def _lock(self) -> "Milestone":
        if self.date is None:
            self.locked = False
        return self


class PhaseRepeat(BaseModel):
    """A phase that comes round: rounds back to back until stopped, a set number of rounds, or until a goal is met (`until`: "open" for no
    revisions left open, "revised" for every chapter revised, or the id of one of the phase's measured goals). `round` is the one under way;
    `rounds` is the set number, or for the other two the rounds drawn so far (the last of them hatched, as it may not be needed)."""

    mode: PhaseRepeatMode = "count"
    rounds: int = Field(default=2, ge=2, le=9)
    until: str = Field(default="open", max_length=80)
    round: int = Field(default=1, ge=1, le=99)


class Phase(BaseModel):
    """A container of items with an id of one to three letters. Open (no `after`): it starts the day one of its tasks is first done (`start`
    then set). Sequential: it starts the day after the last of the milestones in `after` is reached. `shareEnd` ends it at a milestone of a phase
    in another lane of the project, shared: one date for both."""

    id: str
    title: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=2000)
    hue: Optional[int] = Field(default=None, ge=0, le=359)
    laneId: Optional[str] = None
    stack: int = Field(default=0, ge=0, le=9)
    order: int = Field(default=0, ge=0)
    start: Optional[str] = None
    after: list[str] = Field(default_factory=list, max_length=10)
    shareEnd: Optional[str] = None
    deadline: Deadline = Field(default_factory=Deadline)
    estimate: Estimate = Field(default_factory=Estimate)
    words: Optional[WordAim] = None
    aims: list[Aim] = Field(default_factory=list)
    milestones: list[Milestone] = Field(default_factory=list)
    repeat: Optional[PhaseRepeat] = None
    done: Optional[str] = None  # the day its last milestone was reached
    templateId: Optional[str] = None

    _dates = field_validator("start", "done", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))

    @field_validator("id", mode="before")
    @classmethod
    def _id(cls, value: Any) -> Any:
        letters = re.sub(r"[^A-Z]", "", str(value or "").upper())[:3]
        if not _PHASE_ID.match(letters):
            raise ValueError("a phase's id is one to three letters")
        return letters

    @field_validator("aims", mode="before")
    @classmethod
    def _aims(cls, value: Any) -> Any:
        return _kept(Aim, value, AIMS_MAX)

    @field_validator("milestones", mode="before")
    @classmethod
    def _milestones(cls, value: Any) -> Any:
        kept, seen = [], set()
        for m in _kept(Milestone, value, MILESTONES_MAX):
            if m.n not in seen:
                seen.add(m.n)
                kept.append(m)
        return sorted(kept, key=lambda m: m.n)

    @field_validator("after", mode="before")
    @classmethod
    def _after(cls, value: Any) -> Any:
        return [k for k in value if isinstance(k, str) and split_key(k)] if isinstance(value, list) else []

    def keys(self) -> list[str]:
        """Its milestones' keys, and when it repeats, its later rounds' (as many rounds as `repeat.rounds`, or the round under way if later)."""
        ns = [m.n for m in self.milestones]
        top = max(ns, default=0)
        out = [milestone_key(self.id, n) for n in ns]
        if self.repeat is not None:
            for r in range(1, max(self.repeat.rounds, self.repeat.round)):
                out += [milestone_key(self.id, n + r * top) for n in ns if n + r * top <= 99]
        return out


class Lane(BaseModel):
    """A lane of the project's plan (a book, the research, the marketing). One `separate` stands on its own: it holds routines, processes,
    checklists and tasks done in the project, tied to no other lane, and no phases."""

    id: str = Field(min_length=1, max_length=60)
    title: str = Field(default="", max_length=100)
    hue: Optional[int] = Field(default=None, ge=0, le=359)
    separate: bool = False
    order: int = Field(default=0, ge=0)


class Occurrence(BaseModel):
    """One time of an item, on the day it was due: done (with the routine's steps ticked that time and the minutes it took), started (some of its
    steps ticked), skipped, or moved to another day or time. A regular item's past day with none is missed; a task's, carried over."""

    itemId: str = Field(min_length=1, max_length=80)
    date: str
    status: OccurrenceStatus = "done"
    doneOn: Optional[str] = None
    movedTo: Optional[str] = None
    time: Optional[TimeSpan] = None
    steps: list[str] = Field(default_factory=list, max_length=STEPS_MAX)
    minutes: Optional[int] = Field(default=None, ge=0, le=DAY_MINUTES)

    _dates = field_validator("doneOn", "movedTo", mode="before")(classmethod(lambda cls, v: _date_or_none(v)))

    @field_validator("date", mode="before")
    @classmethod
    def _date(cls, value: Any) -> Any:
        if _date_or_none(value) is None:
            raise ValueError("an occurrence is on a day")
        return value


class RestRange(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    start: str
    end: str
    label: str = Field(default="", max_length=100)


# ---------------------------------------------------------------- the plan


class SchedulePlan(BaseModel):
    """A project's plan: its lanes, its phases and the items in them (and in lanes with no phase), and what was done when."""

    version: int = PLAN_VERSION
    lanes: list[Lane] = Field(default_factory=list)
    phases: list[Phase] = Field(default_factory=list)
    items: list[Item] = Field(default_factory=list)
    occurrences: list[Occurrence] = Field(default_factory=list)
    restDays: list[RestRange] = Field(default_factory=list, max_length=200)

    @field_validator("lanes", mode="before")
    @classmethod
    def _lanes(cls, value: Any) -> Any:
        return _kept(Lane, value, LANES_MAX)

    @field_validator("phases", mode="before")
    @classmethod
    def _phases(cls, value: Any) -> Any:
        return _kept(Phase, value, PHASES_MAX)

    @field_validator("items", mode="before")
    @classmethod
    def _items(cls, value: Any) -> Any:
        return _kept(Item, value, ITEMS_MAX)

    @field_validator("occurrences", mode="before")
    @classmethod
    def _occurrences(cls, value: Any) -> Any:
        return _kept(Occurrence, value, OCCURRENCES_MAX)

    @model_validator(mode="after")
    def _tidy(self) -> "SchedulePlan":
        tidy(self)
        return self


def tidy(plan: SchedulePlan) -> SchedulePlan:
    """What one part of the plan says of another, put right: one of each id; a phase in a lane that is there and stands with others; a milestone
    named that its phase has; an item in a phase that is there, or else in a lane (the Ongoing lane when it names none that is there)."""
    seen: set[str] = set()
    plan.lanes = [l for l in plan.lanes if not (l.id in seen or seen.add(l.id))]
    seen = set()
    plan.phases = [p for p in plan.phases if not (p.id in seen or seen.add(p.id))]
    seen = set()
    plan.items = [i for i in plan.items if not (i.id in seen or seen.add(i.id))]
    lanes = {l.id: l for l in plan.lanes}
    joined = [l for l in plan.lanes if not l.separate]

    def ongoing() -> str:
        if ONGOING_LANE not in lanes:
            lane = Lane(id=ONGOING_LANE, title="Ongoing", separate=True, order=max((l.order for l in plan.lanes), default=-1) + 1)
            plan.lanes.append(lane)
            lanes[lane.id] = lane
        return ONGOING_LANE

    for phase in plan.phases:
        if phase.laneId not in lanes or lanes[phase.laneId].separate:
            if not joined:
                lane = Lane(id="main", title="The plan", order=0)
                plan.lanes.insert(0, lane)
                lanes[lane.id] = lane
                joined.append(lane)
            phase.laneId = joined[0].id
    keys = {k: p for p in plan.phases for k in p.keys()}
    for phase in plan.phases:
        phase.after = [k for k in dict.fromkeys(phase.after) if k in keys and keys[k].id != phase.id]
        if phase.shareEnd is not None:
            owner = keys.get(phase.shareEnd)
            if owner is None or owner.id == phase.id or owner.laneId == phase.laneId:
                phase.shareEnd = None
    phases = {p.id for p in plan.phases}
    items = {i.id for i in plan.items}
    for item in plan.items:
        if item.phaseId is not None and item.phaseId not in phases:
            item.phaseId = None
        if item.phaseId is not None:
            item.laneId = None
        elif item.laneId not in lanes:
            item.laneId = ongoing()
        if item.afterId is not None and (item.afterId not in items or item.afterId == item.id):
            item.afterId = None
        if item.kind != "exercise":
            item.exercise = None
        elif item.exercise is None:
            item.exercise = ExerciseSpec()
        if item.kind != "goal":
            item.goal = None
        elif item.goal is None:
            item.goal = MeasuredGoal()
    plan.occurrences = [o for o in plan.occurrences if o.itemId in items]
    return plan


# ---------------------------------------------------------------- the writer's, beside the account


class PledgeTime(BaseModel):
    """A pledged stretch of time, on some days of the week."""

    days: list[int] = Field(default_factory=list)
    time: TimeSpan

    _days = field_validator("days", mode="before")(classmethod(lambda cls, v: _weekdays(v)))


class Pledge(BaseModel):
    """The writer's pledged writing time: from `low` to `high` hours a day, a week or a month, at pledged times, and each project's share (its
    id to a percentage). A project's estimates use its share."""

    low: float = Field(default=0, ge=0, le=744)
    high: float = Field(default=0, ge=0, le=744)
    per: PledgePer = "week"
    times: list[PledgeTime] = Field(default_factory=list, max_length=30)
    shares: dict[str, int] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _repair(self) -> "Pledge":
        if self.high < self.low:
            self.high = self.low
        self.shares = {k: max(0, min(100, int(v))) for k, v in self.shares.items() if isinstance(k, str) and k}
        return self


class PhaseTemplate(BaseModel):
    """A phase that comes round, kept with its items (a revision phase, say)."""

    phase: Phase
    items: list[Item] = Field(default_factory=list)

    @field_validator("items", mode="before")
    @classmethod
    def _items(cls, value: Any) -> Any:
        return _kept(Item, value, 200)


class LibraryEntry(BaseModel):
    """A template in the writer's library: a process, checklist, routine, exercise or eventual task (`item`), or a phase (`phase`). Copied into
    a project when the project starts, and its items as they are needed later; a changed template leaves what is under way and shapes what comes
    next. Its expected time is learnt: once done three times, the average of the last five (`durations`, in minutes)."""

    id: str = Field(min_length=1, max_length=80)
    kind: LibraryKind
    title: str = Field(default="", max_length=300)
    item: Optional[Item] = None
    phase: Optional[PhaseTemplate] = None
    durations: list[int] = Field(default_factory=list, max_length=5)
    timesDone: int = Field(default=0, ge=0)
    usedIn: list[str] = Field(default_factory=list, max_length=500)

    @model_validator(mode="after")
    def _shape(self) -> "LibraryEntry":
        if self.kind == "phase":
            if self.phase is None:
                raise ValueError("a phase template holds a phase")
            self.item = None
        else:
            if self.item is None:
                raise ValueError("an item template holds an item")
            self.phase = None
        return self


class OwnPlan(BaseModel):
    """The writer's own items, across every project (a journal, say), and what was done when."""

    items: list[Item] = Field(default_factory=list)
    occurrences: list[Occurrence] = Field(default_factory=list)

    @field_validator("items", mode="before")
    @classmethod
    def _items(cls, value: Any) -> Any:
        return [i.model_copy(update={"phaseId": None, "laneId": None}) for i in _kept(Item, value, OWN_ITEMS_MAX)]

    @field_validator("occurrences", mode="before")
    @classmethod
    def _occurrences(cls, value: Any) -> Any:
        return _kept(Occurrence, value, OCCURRENCES_MAX)

    @model_validator(mode="after")
    def _tidy(self) -> "OwnPlan":
        ids = {i.id for i in self.items}
        self.occurrences = [o for o in self.occurrences if o.itemId in ids]
        return self


class WriterSchedule(BaseModel):
    """What the writer keeps beside the account (in project-templates.json): the pledge, the library, and the writer's own items."""

    pledge: Pledge = Field(default_factory=Pledge)
    library: list[LibraryEntry] = Field(default_factory=list)
    own: OwnPlan = Field(default_factory=OwnPlan)

    @field_validator("library", mode="before")
    @classmethod
    def _library(cls, value: Any) -> Any:
        seen: set[str] = set()
        return [e for e in _kept(LibraryEntry, value, LIBRARY_MAX) if not (e.id in seen or seen.add(e.id))]
