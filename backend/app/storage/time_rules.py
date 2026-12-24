"""Time systems as calendars (Setting and Timeline ST9; docs/requirements/setting-timeline-v1.md; file version 16).

A file from before is brought to it once, when it is read (and written back by the store):

- **Its systems are filled in as on Earth.** A unit's `holds` (how many of the next smaller unit one of it holds) is read from the names of the next
  unit when it is a named one (twelve months a year), else from the units' labels (24 hours a day, 30 days a month, 7 days a week ...), else 10. A
  **clock** unit (minutes after midnight) becomes two, **Hour** (from 0) and **Minute** (from 0). Each system's `baseLength` (its smallest unit in
  the project's base unit, the hour) is read from the smallest unit's label (a minute a sixtieth, a day 24 ...). A **link** (one largest unit's value
  is another's) becomes an **anchor** between those moments.
- **The standard calendar becomes the Gregorian** (months of their own lengths, the leap day, weekdays), when it is still the one every project began
  with (the same units, names and kinds).
- **Every time is given its system**: a scene's `timeValue` becomes its `time` in its book's system (the book's `timeSystemId`, else the project's
  first), a chapter's or a book's `timeValues` become its `times`, and a clock value is split into hours and minutes. The book's choice goes.

Idempotent: a file at version 16 or later is left alone.
"""

from __future__ import annotations

from typing import Optional

from .schema import (
    MONTH_NAMES,
    TIME_FILE_VERSION,
    OutlineNode,
    ProjectFile,
    TimeAnchor,
    TimeMoment,
    TimeSystem,
    TimeUnit,
    gregorian_system,
)

# How many of one unit another holds "as on Earth", by their labels (lower case, singular).
EARTH_HOLDS: dict[tuple[str, str], int] = {
    ("millennium", "century"): 10, ("century", "decade"): 10, ("decade", "year"): 10, ("century", "year"): 100, ("millennium", "year"): 1000,
    ("year", "season"): 4, ("year", "month"): 12, ("year", "week"): 52, ("year", "day"): 365,
    ("season", "month"): 3, ("season", "week"): 13, ("season", "day"): 91,
    ("month", "week"): 4, ("month", "day"): 30, ("week", "day"): 7,
    ("day", "hour"): 24, ("day", "watch"): 6, ("day", "bell"): 8, ("hour", "minute"): 60, ("minute", "second"): 60,
}
# The length of a smallest unit in hours (the project's base unit), by its label.
EARTH_HOURS: dict[str, float] = {
    "second": 1 / 3600, "minute": 1 / 60, "hour": 1.0, "watch": 4.0, "bell": 3.0, "day": 24.0, "week": 168.0, "month": 720.0, "season": 2190.0,
    "year": 8760.0, "decade": 87600.0, "century": 876000.0, "millennium": 8760000.0,
}


def _word(label: str) -> str:
    w = label.strip().lower()
    if w.endswith("ies"):
        return w[:-3] + "y"
    return w[:-1] if w.endswith("s") and not w.endswith("ss") else w


def _is_standard(s: TimeSystem) -> bool:
    """Still the calendar every project began with: Year, Month (the twelve months), Day and Time (a clock)."""
    shape = [(u.id, u.kind) for u in s.units]
    return s.id == "standard" and shape == [("year", "number"), ("month", "named"), ("day", "number"), ("time", "clock")] and s.units[1].names == MONTH_NAMES


def _split_clock(units: list[TimeUnit]) -> tuple[list[TimeUnit], Optional[str]]:
    """The units with a clock unit made Hour and Minute; the clock unit's id, if there was one."""
    out: list[TimeUnit] = []
    clock: Optional[str] = None
    taken = {u.id for u in units}
    for u in units:
        if u.kind != "clock" or clock is not None:
            if u.kind == "clock":
                continue  # a second clock unit has nothing left to say
            out.append(u)
            continue
        clock = u.id
        hour = "hour" if "hour" not in taken or u.id == "hour" else f"{u.id}_hour"
        minute = "minute" if "minute" not in taken or u.id == "minute" else f"{u.id}_minute"
        out.append(TimeUnit(id=hour, label="Hour", kind="number", holds=60, start=0))
        out.append(TimeUnit(id=minute, label="Minute", kind="number", start=0))
    return out, clock


def _filled(units: list[TimeUnit]) -> list[TimeUnit]:
    """Each unit's `holds` filled in as on Earth where it has none (the smallest holds nothing)."""
    out: list[TimeUnit] = []
    for i, u in enumerate(units):
        nxt = units[i + 1] if i + 1 < len(units) else None
        if nxt is None:
            out.append(u.model_copy(update={"holds": None}))
            continue
        if u.holds is None:
            holds = len(nxt.names) if nxt.kind == "named" and nxt.names else EARTH_HOLDS.get((_word(u.label), _word(nxt.label)), 10)
            u = u.model_copy(update={"holds": max(1, holds)})
        out.append(u)
    return out


def upgrade_system(s: TimeSystem) -> tuple[TimeSystem, Optional[str]]:
    """A system from before ST9 as a calendar; and the id of its clock unit, if it had one (its values are minutes after midnight)."""
    if _is_standard(s):
        return gregorian_system(s.id, s.name), "time"
    units, clock = _split_clock(s.units)
    units = _filled(units)
    smallest = _word(units[-1].label) if units else "hour"
    anchor = s.anchor
    if anchor is None and s.link is not None:
        anchor = TimeAnchor(system=s.link.systemId, at={}, equals={})  # filled in below, once every system's largest unit is known
    # Told apart down to the unit above the hours a clock became (the minutes when some time used them: see upgrade_project), else the smallest.
    precision = units[-1].id if units else None
    if clock is not None and len(units) >= 3:
        precision = units[-3].id
    return s.model_copy(update={"units": units, "baseLength": EARTH_HOURS.get(smallest, 1.0), "anchor": anchor, "precision": precision}), clock


def _values(old: dict[str, int], clock: Optional[str], units: list[TimeUnit]) -> dict[str, int]:
    """A value from before ST9 in the system's new units: a clock value split into hours and minutes; units it no longer has dropped."""
    ids = {u.id for u in units}
    out = {k: v for k, v in old.items() if k in ids and k != clock and isinstance(v, int) and not isinstance(v, bool)}
    if clock is not None and isinstance(old.get(clock), int):
        minutes = old[clock] % 1440
        hour = next((u.id for u in units if u.label == "Hour" and u.start == 0), None)
        minute = next((u.id for u in units if u.label == "Minute" and u.start == 0), None)
        if hour:
            out[hour] = minutes // 60
        if minute:
            out[minute] = minutes % 60
    return out


def upgrade_project(pf: ProjectFile) -> bool:
    """A file from before ST9 brought to it (see the module's notes); marks it to be written back. Idempotent."""
    if pf.schemaVersion >= TIME_FILE_VERSION:
        return False
    settings = pf.index.settings
    old = {s.id: s for s in settings.timeSystems}
    systems: list[TimeSystem] = []
    clocks: dict[str, Optional[str]] = {}
    for s in settings.timeSystems:
        new, clock = upgrade_system(s)
        systems.append(new)
        clocks[s.id] = clock
    # Links become anchors: the largest unit's value here is the largest unit's value there.
    by_id = {s.id: s for s in systems}
    for i, s in enumerate(systems):
        link = old[s.id].link
        if link is None or s.anchor is None or link.systemId not in by_id or not s.units or not by_id[link.systemId].units:
            continue
        other = by_id[link.systemId]
        systems[i] = s.model_copy(update={"anchor": TimeAnchor(system=other.id, at={s.units[0].id: link.at}, equals={other.units[0].id: link.equals}), "link": None})
    settings.timeSystems = systems
    by_id = {s.id: s for s in systems}
    first = systems[0].id if systems else None
    changed = True
    if pf._unreadable.get("outline") is None and first is not None:
        nodes = pf.outline.nodes
        index = {n.id: n for n in nodes}

        def book_of(n: OutlineNode) -> Optional[OutlineNode]:
            seen: set[str] = set()
            at: Optional[OutlineNode] = n
            while at is not None and at.id not in seen:
                if at.kind == "book":
                    return at
                seen.add(at.id)
                at = index.get(at.parentId) if at.parentId else None
            return None

        out: list[OutlineNode] = []
        timed: set[str] = set()
        for n in nodes:
            book = book_of(n)
            system_id = book.timeSystemId if book is not None and book.timeSystemId in by_id else first
            system = by_id[system_id]
            clock = clocks.get(system_id)
            patch: dict = {}
            if clock is not None and any(isinstance(v.get(clock), int) for v in [n.timeValue, *n.timeValues]):
                timed.add(system_id)
            if n.timeValue:
                values = _values(n.timeValue, clock, system.units)
                patch["time"] = TimeMoment(system=system_id, values=values) if values else None
                patch["timeValue"] = {}
            if n.timeValues:
                patch["times"] = [TimeMoment(system=system_id, values=v) for v in (_values(x, clock, system.units) for x in n.timeValues) if v][:50]
                patch["timeValues"] = []
            if n.timeSystemId is not None:
                patch["timeSystemId"] = None
            out.append(n.model_copy(update=patch) if patch else n)
        pf.outline.nodes = out
        # A system whose times of day were used is told apart to the minute.
        for i, s in enumerate(systems):
            if s.id in timed and s.units:
                systems[i] = s.model_copy(update={"precision": s.units[-1].id})
        settings.timeSystems = systems
    pf._time_upgraded = changed
    return changed
