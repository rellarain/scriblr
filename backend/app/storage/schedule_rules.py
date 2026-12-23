"""The older planner brought into the global Schedule's plan (docs/requirements/schedule-v1.md, Pre-build interview; roadmap GS4).

Written and tested at GS4; the store runs it when the Writer switches over (GS9), once, on a file older than version 13, keeping the file as it was
beside it (project.json.v12.bak). What it does, by what each part of the older plan holds:

- **Phases** become phases with an id of one to three letters made from their titles (kept unique); a row of the plan (the project, a book, a
  chapter) becomes a lane. A phase pinned to its date keeps it and starts open; the others follow the phase before them in their lane. A planned end
  becomes a loose deadline, reviewed five days before it. Its result names its last milestone. A phase made from a recipe follows it in the library.
- **B9's lists**, by what they hold: a phase's list of milestones becomes its **milestone strips**, the tasks in it tasks in their stages; an
  ordered list becomes a **process** and an unordered one a **checklist** (a reusable one is kept in the library too); *Writing exercises* become
  **exercises**, suggested as often as they were.
- A task with subtasks becomes a checklist; one with none stays a **task**.
- **Writing sessions**: a repeating one becomes a **routine** at its time, its target a task inside it; a one-off one a **task** at its time; the
  session templates go into the **library**. A day it was skipped or changed alone is an occurrence, skipped or moved.
- **Routines** keep their repeats; one for an exercise gives the exercise its repeat.
- **Revision passes** become revision **phases**: each of a pass's goals (revisions resolved, words cut or added, chapters read) is the condition
  of a milestone of it. The recipes for phases that come round go into the library as phase templates.
- **Word goals**: a draft goal with a total on a phase is the phase's word goal; without a phase, a measured goal of words; a daily or weekly
  target, a routine to write that many words. Other goals are tasks that say what they ask.
- What was ticked on a day (the older completion log) and a routine's last day are occurrences, done.

The writer's own planner (the account's, in the settings store) goes the same way into the writer's own items (`own_items_from`)."""
from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Iterable, Optional

from .schedule_schema import (
    ONGOING_LANE,
    Deadline,
    Estimate,
    ExerciseSpec,
    Item,
    Lane,
    LibraryEntry,
    MeasuredGoal,
    Milestone,
    MilestoneCondition,
    Occurrence,
    Phase,
    PhaseTemplate,
    Repeat,
    RepeatEnd,
    OwnPlan,
    RestRange,
    SchedulePlan,
    Step,
    TimeSpan,
    WordAim,
    milestone_key,
    split_key,
    tidy,
)
from .schema import (
    PlanItem,
    Planner,
    ProjectFile,
    Recurrence,
    Shift,
    SCHEDULE_FILE_VERSION,
)

EXERCISES_LIST = "list_exercises"
MAIN_LANE = "main"
REVIEW_DAYS_BEFORE = 5
PAUSE_DAYS_MAX = 366
FLAG_WORDS = {
    "review": "reviews", "add": "additions", "remove": "cuts", "merge": "merges", "change": "changes", "simplify": "simplifications", "expand": "expansions",
}
FACET_WORDS = {"draft": "words", "outline": "outline nodes", "plot": "plot nodes", "revision": "revisions", "project": "items"}


# ---------------------------------------------------------------- small helpers


def _day(value: Optional[str], days: int) -> Optional[str]:
    if not value:
        return None
    try:
        return (date.fromisoformat(value) + timedelta(days=days)).isoformat()
    except ValueError:
        return None


def _span(start_slot: int, end_slot: int) -> TimeSpan:
    return TimeSpan(start=start_slot * 10, end=end_slot * 10)


def suggest_id(title: str, taken: Iterable[str]) -> str:
    """A phase's id from its title: the initials of its words when it has several, else its first letter and a later one; kept unique."""
    used = set(taken)
    words = [w for w in re.findall(r"[A-Za-z]+", title or "")]
    letters = "".join(words).upper()
    first = letters[:1] or "P"
    tried: list[str] = []
    if len(words) > 1:
        tried.append("".join(w[0] for w in words[:3]).upper())
        tried.append("".join(w[0] for w in words[:2]).upper())
    tried += [first + c for c in letters[1:]]
    tried += [first + c for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
    tried += [first + a + b for a in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" for b in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
    for candidate in tried:
        if candidate and candidate not in used:
            return candidate
    return first


def repeat_of(recurrence: Optional[Recurrence]) -> Optional[Repeat]:
    """An older repeat as one of the four: daily and weekly as regular days (every two weeks or more on one day, irregular from its first day),
    an interval as irregular from when it was last done. Once: none."""
    if recurrence is None or recurrence.kind == "once":
        return None
    ends = RepeatEnd(on=recurrence.until) if recurrence.until else None
    if recurrence.kind == "daily":
        if recurrence.every == 1:
            return Repeat(type="regular", days=list(range(7)), start=recurrence.anchor, ends=ends)
        return Repeat(type="irregular", every=recurrence.every, unit="day", countFrom="start", start=recurrence.anchor, ends=ends)
    if recurrence.kind == "weekly":
        days = recurrence.days or [date.fromisoformat(recurrence.anchor).weekday()]
        if recurrence.every == 1 or len(days) > 1:
            return Repeat(type="regular", days=days, start=recurrence.anchor, ends=ends)
        return Repeat(type="irregular", every=recurrence.every, unit="week", countFrom="start", start=recurrence.anchor, ends=ends)
    every, unit = recurrence.every, recurrence.unit
    if unit == "month":
        every, unit = min(365, every * 4), "week"
    return Repeat(type="irregular", every=every, unit=unit, countFrom="done", start=recurrence.anchor, ends=ends)


def _paused(repeat: Optional[Repeat], start: str, end: str) -> list[str]:
    """The days a paused regular item would have fallen on, as skipped days (an irregular one only waits)."""
    if repeat is None or repeat.type != "regular" or not repeat.days:
        return []
    out: list[str] = []
    try:
        day, last = date.fromisoformat(start), date.fromisoformat(end)
    except ValueError:
        return []
    while day <= last and len(out) < PAUSE_DAYS_MAX:
        if day.weekday() in repeat.days:
            out.append(day.isoformat())
        day += timedelta(days=1)
    return out


# ---------------------------------------------------------------- the conversion


class _Converter:
    def __init__(self, planner: Planner, ticked: dict[str, list[str]], node_titles: dict[str, str], today: str) -> None:
        self.p = planner
        self.ticked = ticked
        self.titles = node_titles
        self.today = today
        self.plan = SchedulePlan()
        self.library: list[LibraryEntry] = []
        self.taken_ids: set[str] = set()
        self.phase_of: dict[str, str] = {}  # older phase id -> new id
        self.shifts = {s.id: s for s in planner.shifts}
        self.chained: list[tuple[Phase, Phase]] = []

    # -- ids

    def item_id(self, wanted: str) -> str:
        out = wanted or "item"
        while out in self.taken_ids:
            out = f"{out}_x"
        self.taken_ids.add(out)
        return out

    def add(self, item: Item) -> Item:
        self.plan.items.append(item)
        return item

    # -- lanes and phases

    def lane_for(self, level: str, node_id: Optional[str]) -> str:
        if level == "project" or not node_id:
            lane_id, title = MAIN_LANE, "The project"
        else:
            lane_id, title = f"lane_{node_id}"[:60], self.titles.get(node_id, "") or ("A book" if level == "book" else "A chapter")
        if not any(l.id == lane_id for l in self.plan.lanes):
            self.plan.lanes.append(Lane(id=lane_id, title=title[:100], order=len(self.plan.lanes)))
        return lane_id

    def phases(self) -> None:
        rows: dict[str, list] = {}
        for old in self.p.phases:
            rows.setdefault(self.lane_for(old.level, old.nodeId), []).append(old)
        for lane_id, olds in rows.items():
            olds.sort(key=lambda o: (o.order, o.start or "9999"))
            before: Optional[Phase] = None
            for k, old in enumerate(olds):
                new_id = suggest_id(old.title, self.phase_of.values())
                self.phase_of[old.id] = new_id
                deadline = Deadline(kind="loose", date=old.end, review=_day(old.end, -REVIEW_DAYS_BEFORE)) if old.end else Deadline()
                phase = Phase(
                    id=new_id, title=old.title, description=old.description, laneId=lane_id, order=k, deadline=deadline,
                    templateId=old.kindId, done=(old.end or self.today) if old.status == "done" else None,
                )
                if old.status in ("active", "done"):
                    phase.start = old.start or self.today
                elif old.fixed or before is None:
                    phase.start = old.start  # open: from its day, or (none) when one of its tasks is first done
                else:
                    self.chained.append((phase, before))  # it follows the phase before it, once that one's milestones are known
                # Its result names its last milestone (a list of milestones may put others before it).
                phase.milestones = [Milestone(n=1, title=old.result.strip()[:200] or "Done", reached=phase.done)]
                self.plan.phases.append(phase)
                before = phase

    # -- B9's lists

    def lists(self) -> None:
        items_of: dict[Optional[str], list[PlanItem]] = {}
        for item in self.p.items:
            items_of.setdefault(item.listId, []).append(item)
        named_by = {i.milestoneId for i in self.p.items if i.milestoneId}
        for checklist in sorted(self.p.checklists, key=lambda c: c.order):
            items = sorted(items_of.pop(checklist.id, []), key=lambda i: i.order)
            phase_id = self.phase_of.get(checklist.phaseId or "")
            if checklist.id == EXERCISES_LIST:
                for item in items:
                    self.exercise(item)
                continue
            if phase_id and checklist.id in (f"list_{checklist.phaseId}", "list_milestones"):
                self.milestone_list(phase_id, items, named_by)
                continue
            card = self.add(Item(
                id=self.item_id(checklist.id), kind="process" if checklist.ordered else "checklist", title=checklist.name or "A list",
                notes=checklist.description, phaseId=phase_id, row=self.next_row(phase_id),
                steps=[self.step(i) for i in items], estimateMinutes=sum(i.estimateMinutes or 0 for i in items) or None,
            ))
            if all(s.done for s in card.steps) and card.steps:
                card.done = max((s.doneOn for s in card.steps if s.doneOn), default=None)
            if checklist.reusable:
                template = card.model_copy(deep=True, update={"phaseId": None, "laneId": None, "done": None})
                for s in template.steps:
                    s.done, s.doneOn, s.date, s.time = False, None, None, None
                self.library.append(LibraryEntry(id=f"lib_{checklist.id}"[:80], kind=card.kind, title=card.title, item=template))
        # The project's own to-do list (no list): tasks, or checklists when they have subtasks.
        for item in sorted(items_of.pop(None, []), key=lambda i: i.order):
            if item.exercise:
                self.exercise(item)
            else:
                self.task(item, self.phase_of.get(item.phaseId or ""))
        for rest in items_of.values():  # on a list that is gone
            for item in rest:
                self.task(item, self.phase_of.get(item.phaseId or ""))

    def next_row(self, phase_id: Optional[str]) -> int:
        rows = [i.row for i in self.plan.items if i.phaseId == phase_id and phase_id is not None]
        return min(30, max(rows) + 1) if rows else 0

    def step(self, item: PlanItem) -> Step:
        return Step(
            id=item.id, text=item.label, done=item.doneOn is not None, doneOn=item.doneOn, date=item.dueDate,
            estimateMinutes=item.estimateMinutes, time=self.time_of(item.shiftId),
        )

    def time_of(self, shift_id: Optional[str]) -> Optional[TimeSpan]:
        shift = self.shifts.get(shift_id or "")
        return _span(shift.startSlot, shift.endSlot) if shift else None

    def date_of(self, item: PlanItem) -> Optional[str]:
        shift = self.shifts.get(item.shiftId or "")
        return item.dueDate or (shift.date if shift and shift.recurrence is None else None)

    def milestone_list(self, phase_id: str, items: list[PlanItem], named_by: set[str]) -> None:
        phase = next(p for p in self.plan.phases if p.id == phase_id)
        stones = [i for i in items if not i.milestoneId and (i.id in named_by or i.dueDate)]
        if not stones:
            for item in items:
                self.task(item, phase_id)
            return
        result = phase.milestones[-1].title if phase.milestones else "Done"
        phase.milestones = []
        for n, stone in enumerate(stones, start=1):
            phase.milestones.append(Milestone(n=n, title=stone.label[:200], date=stone.dueDate, reached=stone.doneOn))
        # The last of them ends the phase unless the phase builds to a result of its own or ends later than it: then a last strip does.
        last = phase.milestones[-1]
        later = phase.deadline.date is not None and (last.date is None or last.date < phase.deadline.date)
        if last.reached is None and ((result != "Done" and result != last.title) or later):
            phase.milestones.append(Milestone(n=len(phase.milestones) + 1, title=result))
        stage_of = {s.id: k for k, s in enumerate(stones)}
        count = len(phase.milestones)
        for item in items:
            if item in stones:
                continue
            k = stage_of.get(item.milestoneId or "", count - 1)
            made = self.task(item, phase_id)
            made.at = (k / count, (k + 1) / count)

    def task(self, item: PlanItem, phase_id: Optional[str]) -> Item:
        kind = "checklist" if item.subtasks else "task"
        return self.add(Item(
            id=self.item_id(item.id), kind=kind, title=item.label, notes=item.notes, phaseId=phase_id, row=self.next_row(phase_id),
            date=self.date_of(item), time=self.time_of(item.shiftId), done=item.doneOn, estimateMinutes=item.estimateMinutes,
            steps=[Step(id=s.id, text=s.label, done=s.done) for s in item.subtasks],
            repeat=Repeat(type="spontaneous"), facet=item.facet, nodeId=item.targetNodeId, tree=item.targetTree, addedOn=item.addedOn,
        ))

    def exercise(self, item: PlanItem) -> Item:
        repeat = None
        if item.perWeek:
            repeat = Repeat(type="irregular", every=max(1, round(7 / item.perWeek)), unit="day", countFrom="done")
        made = self.add(Item(
            id=self.item_id(item.id), kind="exercise", title=item.label, phaseId=self.phase_of.get(item.phaseId or ""),
            exercise=ExerciseSpec(prompt=item.notes or item.label, minutes=item.estimateMinutes or 10), repeat=repeat,
            estimateMinutes=item.estimateMinutes,
        ))
        if item.lastDone:
            self.plan.occurrences.append(Occurrence(itemId=made.id, date=item.lastDone, doneOn=item.lastDone, minutes=item.estimateMinutes))
        return made

    # -- sessions and routines

    def sessions(self) -> None:
        for shift in self.p.shifts:
            self.session(shift)
        for template in self.p.templates:
            steps = [Step(id=f"{template.id}_t", text=self.target_text(template.facet, template.target))] if template.target else []
            item = Item(
                id=template.id, kind="routine", title=template.name, time=_span(template.startSlot, template.endSlot), steps=steps,
                repeat=Repeat(type="regular", days=template.days) if template.days else None, facet=template.facet,
            )
            self.library.append(LibraryEntry(id=f"lib_{template.id}"[:80], kind="routine", title=template.name, item=item))

    def target_text(self, facet: str, target: Optional[int]) -> str:
        return f"{target:,} {FACET_WORDS.get(facet, 'items')}" if target else ""

    def session(self, shift: Shift) -> None:
        steps = [Step(id=f"{shift.id}_t", text=self.target_text(shift.facet, shift.target))] if shift.target else []
        repeat = repeat_of(shift.recurrence)
        made = self.add(Item(
            id=self.item_id(shift.id), kind="routine" if repeat else "task", title=shift.title, time=_span(shift.startSlot, shift.endSlot),
            date=None if repeat else shift.date, repeat=repeat or Repeat(type="spontaneous"), steps=steps if repeat else [],
            notes="" if repeat else self.target_text(shift.facet, shift.target), facet=shift.facet, nodeId=shift.targetNodeId, tree=shift.targetTree,
        ))
        for day in shift.skipped:
            self.plan.occurrences.append(Occurrence(itemId=made.id, date=day, status="skipped"))
        for pause in shift.pauses:
            for day in _paused(repeat, pause.start, pause.end):
                self.plan.occurrences.append(Occurrence(itemId=made.id, date=day, status="skipped"))
        for day, change in shift.overrides.items():
            if change.startSlot is not None or change.endSlot is not None:
                start = change.startSlot if change.startSlot is not None else shift.startSlot
                end = change.endSlot if change.endSlot is not None else max(start + 1, shift.endSlot)
                try:
                    self.plan.occurrences.append(Occurrence(itemId=made.id, date=day, status="moved", movedTo=day, time=_span(start, max(start + 1, end))))
                except ValueError:
                    continue

    def routines(self) -> None:
        exercises = {i.id: i for i in self.plan.items if i.kind == "exercise"}
        for routine in self.p.routines:
            repeat = repeat_of(routine.recurrence)
            exercise = exercises.get(routine.exerciseId or "")
            if exercise is not None and repeat is not None:
                exercise.repeat = repeat
                exercise.time = exercise.time or self.time_of(routine.shiftId)
                continue
            made = self.add(Item(
                id=self.item_id(routine.id), kind="routine" if repeat else "task", title=routine.label, phaseId=self.phase_of.get(routine.phaseId or ""),
                repeat=repeat or Repeat(type="spontaneous"), date=None if repeat else routine.recurrence.anchor, time=self.time_of(routine.shiftId),
                facet=routine.facet, nodeId=routine.targetNodeId, tree=routine.targetTree,
            ))
            if routine.lastDone:
                self.plan.occurrences.append(Occurrence(itemId=made.id, date=routine.lastDone, doneOn=routine.lastDone))
            for pause in routine.pauses:
                for day in _paused(repeat, pause.start, pause.end):
                    self.plan.occurrences.append(Occurrence(itemId=made.id, date=day, status="skipped"))

    # -- revision passes and recipes

    def passes(self) -> None:
        for revision_pass in sorted(self.p.passes, key=lambda r: r.start):
            new_id = suggest_id(revision_pass.name or "Revision", [*self.phase_of.values(), *(p.id for p in self.plan.phases)])
            self.phase_of[revision_pass.id] = new_id
            stones: list[Milestone] = []
            for goal in revision_pass.goals:
                if goal.kind == "flags":
                    kinds = ", ".join(FLAG_WORDS.get(k, k) for k in revision_pass.kinds) or "revisions"
                    title, cond = "Revisions resolved", MilestoneCondition(text=f"Every one of its {kinds} resolved")
                elif goal.kind == "words":
                    words = goal.words or 0
                    title = "Words cut" if words < 0 else "Words added"
                    cond = MilestoneCondition(text=f"{abs(words):,} words {'cut' if words < 0 else 'added'}", words=words)
                else:
                    title, cond = "Chapters read", MilestoneCondition(text="Every chapter read once")
                stones.append(Milestone(n=len(stones) + 1, title=title, conditions=[cond]))
            if not stones:
                stones = [Milestone(n=1, title="Pass done")]
            ended = revision_pass.end is not None and revision_pass.end < self.today
            self.plan.phases.append(Phase(
                id=new_id, title=revision_pass.name or "Revision", laneId=self.lane_for("project", None), order=len(self.plan.phases),
                start=revision_pass.start, milestones=stones,
                deadline=Deadline(kind="loose", date=revision_pass.end, review=_day(revision_pass.end, -REVIEW_DAYS_BEFORE)) if revision_pass.end else Deadline(),
                done=revision_pass.end if ended else None,
            ))
        for kind in self.p.phaseKinds:
            stones = [Milestone(n=k + 1, title=m.title or m.result or "Milestone") for k, m in enumerate(kind.milestones)] or [Milestone(n=1, title=kind.result or "Done")]
            phase = Phase(id=suggest_id(kind.title, []), title=kind.title, description=kind.description, milestones=stones)
            self.library.append(LibraryEntry(id=kind.id[:80], kind="phase", title=kind.title, phase=PhaseTemplate(phase=phase)))

    # -- goals

    def goals(self) -> None:
        phases = {p.id: p for p in self.plan.phases}
        for goal in self.p.goals:
            phase = phases.get(self.phase_of.get(goal.phaseId or "", ""))
            where = f" on {self.titles[goal.nodeId]}" if goal.nodeId in self.titles else ""
            if goal.facet == "draft" and goal.total:
                if phase is not None and phase.words is None:
                    phase.words = WordAim(goal=goal.total)
                else:
                    self.add(Item(
                        id=self.item_id(goal.id), kind="goal", title=f"{goal.total:,} words{where}", date=goal.deadline, phaseId=phase.id if phase else None,
                        goal=MeasuredGoal(preset="words", words=goal.total, part="book" if goal.scope == "book" and goal.nodeId else "all",
                                          partIds=[goal.nodeId] if goal.scope == "book" and goal.nodeId else []),
                    ))
                continue
            unit = FACET_WORDS.get(goal.facet, "items") if goal.facet != "draft" else "words"
            if goal.kind and goal.facet in ("outline", "plot"):
                unit = f"{goal.kind}s"
            if goal.daily:
                self.add(Item(id=self.item_id(f"{goal.id}_d"), kind="routine", title=f"{goal.daily:,} {unit} a day{where}",
                              repeat=Repeat(type="regular", days=list(range(7))), phaseId=phase.id if phase else None, facet=goal.facet))
            if goal.weekly:
                self.add(Item(id=self.item_id(f"{goal.id}_w"), kind="routine", title=f"{goal.weekly:,} {unit} this week{where}",
                              repeat=Repeat(type="regular", days=[0]), phaseId=phase.id if phase else None, facet=goal.facet))
            if goal.total:
                self.add(Item(id=self.item_id(goal.id), kind="task", title=f"Reach {goal.total:,} {unit}{where}", date=goal.deadline,
                              repeat=Repeat(type="spontaneous"), phaseId=phase.id if phase else None, facet=goal.facet))

    # -- done days

    def ticks(self) -> None:
        ids = {i.id for i in self.plan.items}
        for day, ticked in self.ticked.items():
            for item_id in ticked:
                if item_id in ids:
                    self.plan.occurrences.append(Occurrence(itemId=item_id, date=day, doneOn=day))

    def stacks(self) -> None:
        """Phases of one lane that ran at the same time stand side by side: each in the first stack free from its start (one that follows another
        starts when that one ends). The older planner let them overlap in one row."""
        by_id = {p.id: p for p in self.plan.phases}
        ends: dict[str, Optional[str]] = {}
        late = "9999-12-31"  # not known: after everything

        def end_of(phase: Phase, depth: int = 0) -> Optional[str]:
            if phase.id not in ends:
                ends[phase.id] = phase.done or phase.deadline.date or begin_of(phase, depth + 1)
            return ends[phase.id]

        def begin_of(phase: Phase, depth: int = 0) -> Optional[str]:
            if phase.start or depth > len(by_id):
                return phase.start
            lead = by_id.get((split_key(phase.after[0]) or ("", 0))[0]) if phase.after else None
            return _day(end_of(lead, depth + 1), 1) if lead is not None and lead is not phase else None

        for lane in self.plan.lanes:
            mine = sorted((p for p in self.plan.phases if p.laneId == lane.id), key=lambda p: (begin_of(p) or late, p.order))
            last: list[str] = []
            for phase in mine:
                begin = begin_of(phase) or late
                k = next((i for i, day in enumerate(last) if day < begin), len(last))
                if k == len(last):
                    last.append("")
                last[k] = max(last[k], end_of(phase) or begin)
                phase.stack = k

    def estimates(self) -> None:
        for phase in self.plan.phases:
            minutes = sum(i.estimateMinutes or 0 for i in self.plan.items if i.phaseId == phase.id)
            phase.estimate = Estimate(hours=round(minutes / 60, 1), basis="goals")

    def run(self) -> SchedulePlan:
        self.phases()
        self.lists()
        for phase, before in self.chained:
            phase.after = [milestone_key(before.id, max((m.n for m in before.milestones), default=1))]
        self.sessions()
        self.routines()
        self.passes()
        self.goals()
        self.ticks()
        self.stacks()
        self.estimates()
        self.plan.restDays = [RestRange(id=r.id, start=r.start, end=r.end, label=r.label) for r in self.p.restDays]
        if any(i.phaseId is None and i.laneId is None for i in self.plan.items) and not any(l.id == ONGOING_LANE for l in self.plan.lanes):
            self.plan.lanes.append(Lane(id=ONGOING_LANE, title="Ongoing", separate=True, order=len(self.plan.lanes)))
        for item in self.plan.items:
            if item.phaseId is None and item.laneId is None:
                item.laneId = ONGOING_LANE
        seen: set[tuple[str, str, str]] = set()
        self.plan.occurrences = [o for o in self.plan.occurrences if not ((o.itemId, o.date, o.status) in seen or seen.add((o.itemId, o.date, o.status)))]
        return SchedulePlan.model_validate(tidy(self.plan).model_dump(mode="json"))


def plan_from(planner: Planner, ticked: Optional[dict[str, list[str]]] = None, node_titles: Optional[dict[str, str]] = None,
              today: Optional[str] = None) -> tuple[SchedulePlan, list[LibraryEntry]]:
    """The older planner as a plan of the global Schedule, and what goes into the writer's library from it."""
    converter = _Converter(planner, ticked or {}, node_titles or {}, today or date.today().isoformat())
    plan = converter.run()
    return plan, converter.library


def upgrade_project(pf: ProjectFile, today: Optional[str] = None) -> list[LibraryEntry]:
    """A project's older planner brought into its plan (when its plan is still empty); what goes into the writer's library from it."""
    if pf._unreadable.get("planner") is not None or pf.plan.phases or pf.plan.items:
        return []
    titles = {n.id: n.title for n in pf.outline.nodes if n.kind in ("book", "chapter")}
    plan, library = plan_from(pf.planner, pf.schedule.days, titles, today)
    pf.plan = plan
    return library


def upgrade_on_read(pf: ProjectFile, today: Optional[str] = None) -> bool:
    """A project read from a file older than the global Schedule's (version 13) has its planner brought into its plan, once; what the planner held
    to use again is put by for the writer's library. Marks the file to be written back (project.json.v12.bak is kept then), unless the planner
    held nothing: such a file becomes version 13 at its next save."""
    if pf.schemaVersion >= SCHEDULE_FILE_VERSION:
        return False
    library = upgrade_project(pf, today)
    if not (pf.plan.phases or pf.plan.items or library):
        return False
    pf._story_upgraded = True
    pf._plan_library = library
    return True


def own_items_from(planner: Planner, today: Optional[str] = None) -> tuple[OwnPlan, list[LibraryEntry]]:
    """The writer's own planner (the account's) as the writer's own items: what it holds, with no phases or lanes."""
    plan, library = plan_from(planner, None, None, today)
    for item in plan.items:
        item.phaseId, item.laneId = None, None
    return OwnPlan(items=[i.model_dump(mode="json") for i in plan.items], occurrences=[o.model_dump(mode="json") for o in plan.occurrences]), library


