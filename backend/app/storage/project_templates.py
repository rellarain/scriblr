"""The writer's project templates (the Writer as a bookcase, B3): %APPDATA%\\Scriblr\\project-templates.json, a sibling of account.json.

A template is made from a project, with the parts the writer picks:

- **plan**: the phases, checklists (with their items), routines, sessions and goals, none of it done. Its dates are kept as they were, with the day
  they count from (`anchor`); a project made from it has them moved to count from the day it is made.
- **plot**: the writer's own categories, subcategories and clusters with their descriptions, fields and keywords, and the plotlines of their own plots
  (never a character, an item or a place, which are that story's), without plotpoints.
- **outline**: the books, arcs, chapters and so on, with their titles, colours and goals, without descriptions or text.
- **format**: how the draft looks and behaves as it is written.
- **settings**: the levels used, the time systems, and the word and book goals.

Everything put into a project gets ids of its own; what one part says of another (a session on a chapter, a book phase) follows when both are there.

The same file keeps what the writer plans across projects for the global Schedule (`schedule`, schedule_schema.WriterSchedule): the pledged
writing time and each project's share, the library of templates (processes, checklists, routines, exercises, eventual tasks, phases), and the
writer's own items.
"""

import threading
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Literal, Optional, get_args

from pydantic import BaseModel, Field

from . import bookcase_rules, project_store as store
from .project_store import new_id
from .schedule_schema import LibraryEntry, OwnPlan, Pledge, WriterSchedule
from .schema import (
    REQUIRED_OUTLINE_LEVELS, OUTLINE_KIND_ORDER, OutlineNode, OutlineNodeKind, Planner, PlotNode, PlotNodeKind, PreviewFormat, ProjectFile, TimeSystem, utcnow,
)

TemplatePart = Literal["plan", "plot", "outline", "format", "settings"]
PARTS: tuple[TemplatePart, ...] = get_args(TemplatePart)
TEMPLATES_MAX = 100
NAME_MAX = 120
# The plan template of the consoles before the bookcase, in the settings store (its dates are offsets from a project's start).
OLD_PLAN_KEY = "scriblr.writer.projectTemplate"
# The account's planner from before the global Schedule (the Writer's Agenda and the User UI's writing sessions), in the settings store.
ACCOUNT_PLANNER_KEY = "scriblr.writer.planner.account"

_lock = threading.RLock()


class TemplateFormat(BaseModel):
    draftFormat: Optional[PreviewFormat] = None
    smartTyping: bool = True
    spelling: bool = True


class TemplateSettings(BaseModel):
    outlineLevels: list[OutlineNodeKind]
    plotLevels: list[PlotNodeKind]
    readLevels: list[OutlineNodeKind]
    timeSystems: list[TimeSystem]
    wordCountTarget: Optional[int] = None
    bookCountTarget: Optional[int] = None
    bookWordCountTarget: Optional[int] = None
    chapterWordCountTarget: Optional[int] = None


class ProjectTemplate(BaseModel):
    id: str
    name: str = Field(max_length=NAME_MAX)
    # The project it was made from, by its title then.
    source: str = ""
    createdAt: datetime = Field(default_factory=utcnow)
    anchor: str  # the day the plan's dates count from
    plan: Optional[Planner] = None
    plot: Optional[list[PlotNode]] = None
    outline: Optional[list[OutlineNode]] = None
    format: Optional[TemplateFormat] = None
    settings: Optional[TemplateSettings] = None

    @property
    def parts(self) -> list[TemplatePart]:
        return [p for p in PARTS if getattr(self, p) is not None]


class TemplatesFile(BaseModel):
    schemaVersion: int = 1
    templates: list[ProjectTemplate] = Field(default_factory=list, max_length=TEMPLATES_MAX)
    # The old plan template was taken in (it is taken once).
    oldPlanTaken: bool = False
    # The account's planner was taken into the writer's own items (roadmap GS10; it is taken once).
    accountPlannerTaken: bool = False
    # The writer's pledge, library and own items for the global Schedule.
    schedule: WriterSchedule = Field(default_factory=WriterSchedule)


class TemplateNotFoundError(Exception):
    pass


# ---------------------------------------------------------------- the file


def _path(app_root: Path) -> Path:
    return app_root / "project-templates.json"


def _read(app_root: Path) -> TemplatesFile:
    path = _path(app_root)
    if not path.exists():
        return TemplatesFile()
    try:
        return store._read_shard(path, TemplatesFile)
    except store.ShardCorruptError:
        return TemplatesFile()


def _write(app_root: Path, file: TemplatesFile) -> None:
    store._write_shard(app_root, _path(app_root), file)


def load(app_root: Path) -> list[ProjectTemplate]:
    """Every template, the newest first; the plan template from before them is one of them."""
    with _lock:
        file = _read(app_root)
        if not file.oldPlanTaken:
            file.oldPlanTaken = True
            old = _old_plan(app_root)
            if old is not None:
                file.templates.append(old)
            _write(app_root, file)
        return sorted(file.templates, key=lambda t: t.createdAt, reverse=True)


def _old_plan(app_root: Path) -> Optional[ProjectTemplate]:
    from . import user_settings_store

    raw = user_settings_store.load_user_settings(app_root).kv.get(OLD_PLAN_KEY)
    if not isinstance(raw, dict):
        return None
    try:
        plan = Planner.model_validate(raw)
    except ValueError:
        return None
    anchor = _today()
    for phase in plan.phases:
        if phase.offsetDays is not None or phase.lengthDays is not None:
            phase.start = _moved(anchor, phase.offsetDays or 0)
            phase.end = _moved(phase.start, phase.lengthDays - 1) if phase.lengthDays else None
            phase.offsetDays = phase.lengthDays = None
    for milestone in plan.milestones:
        if milestone.offsetDays is not None:
            milestone.date, milestone.offsetDays = _moved(anchor, milestone.offsetDays), None
    bookcase_rules.checklists_from_plan(plan)
    if not (plan.phases or plan.checklists or plan.items or plan.routines or plan.goals):
        return None
    return ProjectTemplate(id=new_id("tpl"), name="My plan", source="", anchor=anchor, plan=_clean_plan(plan))


def get(app_root: Path, template_id: str) -> ProjectTemplate:
    for template in load(app_root):
        if template.id == template_id:
            return template
    raise TemplateNotFoundError(template_id)


def put(app_root: Path, template: ProjectTemplate) -> None:
    with _lock:
        load(app_root)
        file = _read(app_root)
        others = [t for t in file.templates if t.id != template.id]
        if len(others) >= TEMPLATES_MAX:
            raise ValueError(f"no more than {TEMPLATES_MAX} templates")
        file.templates = [*others, template]
        _write(app_root, file)


def delete(app_root: Path, template_id: str) -> None:
    with _lock:
        file = _read(app_root)
        kept = [t for t in file.templates if t.id != template_id]
        if len(kept) == len(file.templates):
            raise TemplateNotFoundError(template_id)
        file.templates = kept
        _write(app_root, file)


# ---------------------------------------------------------------- the writer's pledge, library and own items


def load_schedule(app_root: Path) -> WriterSchedule:
    """The writer's pledge, library and own items; the first time, with what the account's old planner held taken in as the writer's own items
    (its sessions, routines and tasks; schedule_rules.own_items_from) and its templates into the library. The planner is left as it was."""
    with _lock:
        file = _read(app_root)
        if not file.accountPlannerTaken and _take_account_planner(app_root, file):
            _write(app_root, file)
        return file.schedule


def _take_account_planner(app_root: Path, file: TemplatesFile) -> bool:
    """Brings the account's planner into `file`; False when there is none (then nothing is written and it is looked for again next time)."""
    from . import schedule_rules, user_settings_store

    raw = user_settings_store.load_user_settings(app_root).kv.get(ACCOUNT_PLANNER_KEY)
    if not isinstance(raw, dict):
        return False
    file.accountPlannerTaken = True
    try:
        own, library = schedule_rules.own_items_from(Planner.model_validate(raw))
    except ValueError:
        return True
    mine = file.schedule.own.model_dump(mode="json")
    taken = {i["id"] for i in mine["items"]}
    renamed: dict[str, str] = {}
    for item in own.model_dump(mode="json")["items"]:
        new = item["id"]
        while new in taken:
            new = f"{new}_a"[:80]
        renamed[item["id"]] = new
        taken.add(new)
        mine["items"].append({**item, "id": new})
    for occ in own.model_dump(mode="json")["occurrences"]:
        if occ["itemId"] in renamed:
            mine["occurrences"].append({**occ, "itemId": renamed[occ["itemId"]]})
    file.schedule = WriterSchedule.model_validate({**file.schedule.model_dump(mode="json"), "own": mine})
    _add_entries(file, library)
    return True


def _set_schedule(app_root: Path, **parts: Any) -> WriterSchedule:
    with _lock:
        file = _read(app_root)
        file.schedule = WriterSchedule.model_validate({**file.schedule.model_dump(mode="json"), **parts})
        _write(app_root, file)
        return file.schedule


def save_pledge(app_root: Path, pledge: Pledge) -> WriterSchedule:
    return _set_schedule(app_root, pledge=pledge.model_dump(mode="json"))


def save_library(app_root: Path, library: list[LibraryEntry]) -> WriterSchedule:
    return _set_schedule(app_root, library=[e.model_dump(mode="json") for e in library])


def save_own(app_root: Path, own: OwnPlan) -> WriterSchedule:
    return _set_schedule(app_root, own=own.model_dump(mode="json"))


def add_to_library(app_root: Path, entries: list[LibraryEntry]) -> WriterSchedule:
    """Entries put into the library, leaving out one of the same kind and title as one there (an upgrade may bring the same template twice)."""
    with _lock:
        file = _read(app_root)
        _add_entries(file, entries)
        _write(app_root, file)
        return file.schedule


def _add_entries(file: TemplatesFile, entries: list[LibraryEntry]) -> None:
    have = {(e.kind, e.title.strip().casefold()) for e in file.schedule.library}
    taken = {e.id for e in file.schedule.library}
    for entry in entries:
        key = (entry.kind, entry.title.strip().casefold())
        if key in have:
            continue
        while entry.id in taken:
            entry = entry.model_copy(update={"id": f"{entry.id}_x"[:80]})
        have.add(key)
        taken.add(entry.id)
        file.schedule.library.append(entry)
    file.schedule = WriterSchedule.model_validate(file.schedule.model_dump(mode="json"))


# ---------------------------------------------------------------- dates


def _today() -> str:
    return date.today().isoformat()


def _moved(day: str, days: int) -> str:
    return (date.fromisoformat(day) + timedelta(days=days)).isoformat()


def _anchor_of(plan: Planner, fallback: str) -> str:
    days = [plan.timelineStart, *(p.start for p in plan.phases), *(p.end for p in plan.phases), *(i.dueDate for i in plan.items), *(g.deadline for g in plan.goals), *(s.date for s in plan.shifts)]
    return plan.timelineStart or min((d for d in days if d), default=fallback)


def _shift_dates(plan: Planner, days: int) -> None:
    """Every date of the plan, so many days on."""
    if days == 0:
        return

    def on(day: Optional[str]) -> Optional[str]:
        return _moved(day, days) if day else None

    plan.timelineStart, plan.timelineEnd = on(plan.timelineStart), on(plan.timelineEnd)
    for phase in plan.phases:
        phase.start, phase.end = on(phase.start), on(phase.end)
    for item in plan.items:
        item.dueDate, item.addedOn = on(item.dueDate), on(item.addedOn)
    for goal in plan.goals:
        goal.deadline = on(goal.deadline)
    for revision_pass in plan.passes:
        revision_pass.start, revision_pass.end = on(revision_pass.start), on(revision_pass.end)
    # What comes round on weekdays keeps them: it only starts later (the pattern counts from a day, not from its weekday).
    for repeated in [*plan.routines, *(s for s in plan.shifts if s.recurrence)]:
        repeated.recurrence.anchor = on(repeated.recurrence.anchor)
        repeated.recurrence.until = on(repeated.recurrence.until)
    for shift in plan.shifts:
        shift.date = on(shift.date)


# ---------------------------------------------------------------- from a project


def _clean_plan(plan: Planner) -> Planner:
    """A plan with nothing done, paused or skipped in it."""
    plan = plan.model_copy(deep=True)
    for phase in plan.phases:
        phase.status = "planned"
    for item in plan.items:
        item.doneOn, item.lastDone, item.timesDone, item.carried = None, None, 0, False
        for sub in item.subtasks:
            sub.done = False
    for routine in plan.routines:
        routine.lastDone, routine.pauses = None, []
    for shift in plan.shifts:
        shift.pauses, shift.skipped, shift.overrides = [], [], {}
    plan.restDays = []
    return plan


def _plot_of(nodes: list[PlotNode]) -> list[PlotNode]:
    by_id = {n.id: n for n in nodes}

    def top(node: PlotNode) -> PlotNode:
        at, guard = node, 0
        while at.parentId in by_id and guard < 20:
            at, guard = by_id[at.parentId], guard + 1
        return at

    kept = []
    for node in nodes:
        if node.kind in ("plotpoint", "place"):  # a place is its map's (ST3), and maps are not in a template
            continue
        if node.kind == "plotline" and (node.characterId or node.itemId or node.mapId or (top(node).element or "custom") != "custom"):
            continue
        kept.append(node.model_copy(deep=True, update={"flag": None, "customFieldValues": {}, "mapId": None}))
    ids = {n.id for n in kept}
    kept = [n for n in kept if n.parentId is None or n.parentId in ids]
    for node in kept:
        node.links = [i for i in node.links if i in ids]
    return kept


def _outline_of(nodes: list[OutlineNode]) -> list[OutlineNode]:
    return [
        node.model_copy(deep=True, update={
            "synopsis": "", "draftRef": None, "flag": None, "plotlineIds": [], "plotlineOffIds": [], "status": None, "dueDate": None,
            "placeIds": [], "timeValues": [], "times": [], "location": "", "timeValue": {}, "time": None, "action": "", "createdAt": None,
        })
        for node in nodes if not node.freeDraft
    ]


def from_project(pf: ProjectFile, name: str, parts: list[TemplatePart], template_id: Optional[str] = None) -> ProjectTemplate:
    picked = set(parts)
    settings = pf.index.settings
    plan = _clean_plan(pf.planner) if "plan" in picked else None
    return ProjectTemplate(
        id=template_id or new_id("tpl"), name=name.strip()[:NAME_MAX] or pf.index.title[:NAME_MAX], source=pf.index.title,
        anchor=_anchor_of(plan, _today()) if plan else _today(),
        plan=plan,
        plot=_plot_of(pf.plot.nodes) if "plot" in picked else None,
        outline=_outline_of(pf.outline.nodes) if "outline" in picked else None,
        format=TemplateFormat(draftFormat=settings.draftFormat, smartTyping=settings.smartTyping, spelling=settings.spelling) if "format" in picked else None,
        settings=TemplateSettings(**settings.model_dump(include=set(TemplateSettings.model_fields))) if "settings" in picked else None,
    )


# ---------------------------------------------------------------- into a project


# What the writer wrote is never taken for an id.
_WORDS = {"title", "label", "name", "body", "synopsis", "description", "notes", "result", "keywords", "action", "location"}


def _renamed(value: Any, ids: dict[str, str]) -> Any:
    """The same JSON with every old id (as a value or a key) its new one."""
    if isinstance(value, str):
        return ids.get(value, value)
    if isinstance(value, list):
        return [_renamed(v, ids) for v in value]
    if isinstance(value, dict):
        return {ids.get(k, k): v if k in _WORDS else _renamed(v, ids) for k, v in value.items()}
    return value


def _fresh(prefix_of, things: list) -> dict[str, str]:
    return {thing.id: new_id(prefix_of(thing)) for thing in things}


def apply(pf: ProjectFile, template: ProjectTemplate, today: Optional[str] = None) -> None:
    """The template's parts put into a project just made (nothing of the writer's is in it yet)."""
    settings = pf.index.settings
    ids: dict[str, str] = {}
    if template.settings is not None:
        for field in TemplateSettings.model_fields:
            setattr(settings, field, getattr(template.settings.model_copy(deep=True), field))
    if template.format is not None:
        copy = template.format.model_copy(deep=True)
        settings.draftFormat, settings.smartTyping, settings.spelling = copy.draftFormat, copy.smartTyping, copy.spelling
    if template.outline is not None:
        nodes = template.outline
        ids |= _fresh(lambda n: n.kind, nodes)
        pf.outline.nodes = [OutlineNode.model_validate(_renamed(n.model_dump(mode="json"), ids)) for n in nodes]
        used = {n.kind for n in nodes} | set(settings.outlineLevels) | set(REQUIRED_OUTLINE_LEVELS)
        settings.outlineLevels = [k for k in OUTLINE_KIND_ORDER if k in used]
    if template.plot is not None:
        # The elements, and what the admin put in them, are the same in every project: they keep their ids.
        own = [n for n in template.plot if n.kind != "element" and not n.locked and not n.id.startswith(("adm-", "sys-"))]
        ids |= _fresh(lambda n: n.kind, own)
        pf.plot.nodes = [PlotNode.model_validate(_renamed(n.model_dump(mode="json"), ids)) for n in template.plot]
    if template.plan is not None:
        plan = template.plan.model_copy(deep=True)
        _shift_dates(plan, (date.fromisoformat(today or _today()) - date.fromisoformat(template.anchor)).days)
        for phase in plan.phases:
            if phase.nodeId is not None and phase.nodeId not in ids:
                phase.level, phase.nodeId = "project", None
        for thing in [*plan.items, *plan.routines, *plan.shifts]:
            if thing.targetNodeId is not None and thing.targetNodeId not in ids:
                thing.targetNodeId = thing.targetTree = None
        plan.goals = [g for g in plan.goals if g.nodeId is None or g.nodeId in ids]
        own_ids = _fresh(lambda t: t.id.split("_")[0] or "plan", [
            *plan.phases, *plan.items, *plan.routines, *plan.goals, *plan.shifts, *plan.templates, *plan.passes, *plan.phaseKinds,
            # (The list of writing exercises has one id in every project.)
            *(c for c in plan.checklists if c.id != bookcase_rules.EXERCISES_LIST),
        ])
        pf.planner = Planner.model_validate(_renamed(plan.model_dump(mode="json"), {**ids, **own_ids}))
