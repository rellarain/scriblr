"""Time systems as calendars (Setting and Timeline ST9): a file from before has its systems filled in as on Earth, the standard one made the
Gregorian, its links made anchors, and every scene's time given its book's system; the file as it was is kept beside it."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage.schema import PROJECT_FILE_VERSION, TimeSystem, TimeUnit
from app.storage.time_rules import upgrade_system

OLD_STANDARD = {
    "id": "standard", "name": "Standard date & time",
    "units": [
        {"id": "year", "label": "Year", "kind": "number", "names": []},
        {"id": "month", "label": "Month", "kind": "named", "names": ["January", "February", "March", "April", "May", "June", "July", "August",
                                                                     "September", "October", "November", "December"]},
        {"id": "day", "label": "Day", "kind": "number", "names": []},
        {"id": "time", "label": "Time", "kind": "clock", "names": []},
    ],
    "link": None,
}
TIDES = {
    "id": "tides", "name": "The Tidal Reckoning",
    "units": [
        {"id": "age", "label": "Age", "kind": "number", "names": []},
        {"id": "season", "label": "Season", "kind": "named", "names": ["Ebb", "Flow", "Slack"]},
        {"id": "week", "label": "Weeks", "kind": "number", "names": []},
        {"id": "day", "label": "Day", "kind": "number", "names": []},
        {"id": "bell", "label": "Bell", "kind": "clock", "names": []},
    ],
    "link": {"systemId": "standard", "at": 412, "equals": 1871},
}


def _node(id: str, kind: str, parent, order: int, **extra) -> dict:
    return {"id": id, "kind": kind, "parentId": parent, "order": order, "title": "", **extra}


def test_a_file_from_before_st9_is_brought_to_calendars_and_kept_beside_it(client: TestClient, storage_root: Path) -> None:
    pid = client.post("/api/projects", json={"title": "Tides"}).json()["projectId"]
    path = storage_root / pid / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 15
    raw["index"]["settings"]["timeSystems"] = [OLD_STANDARD, TIDES]
    raw["outline"]["nodes"] = [
        _node("b1", "book", None, 0, timeSystemId="tides", timeValues=[{"age": 3}]),
        _node("c1", "chapter", "b1", 0, timeValues=[{"age": 3, "season": 1}]),
        _node("s1", "scene", "c1", 0, timeValue={"age": 3, "season": 2, "week": 1, "day": 4, "bell": 570}),
        _node("b2", "book", None, 1),
        _node("c2", "chapter", "b2", 0),
        _node("s2", "scene", "c2", 0, timeValue={"year": 1884, "month": 9, "day": 12}),
    ]
    path.write_text(json.dumps(raw), encoding="utf-8")
    old = path.read_text(encoding="utf-8")

    settings = client.get(f"/api/projects/{pid}").json()["index"]["settings"]
    standard, tides = settings["timeSystems"]
    # The standard calendar is the Gregorian now, told apart to the day (no time of day was used in it).
    assert [u["id"] for u in standard["units"]] == ["year", "month", "day", "hour", "minute"]
    assert standard["units"][1]["lengths"][1] == 28 and standard["leaps"][0]["every"] == 4 and standard["precision"] == "day"
    # The tides: lengths as on Earth where the labels say (a season of three... a named unit's names count), a clock become hours and minutes,
    # told apart to the minute (a scene used its time of day), its link an anchor.
    assert [u["id"] for u in tides["units"]] == ["age", "season", "week", "day", "hour", "minute"]
    assert [u["holds"] for u in tides["units"]] == [3, 13, 7, 24, 60, None]
    assert tides["precision"] == "minute"
    assert tides["baseLength"] == 1 / 60
    assert tides["anchor"] == {"system": "standard", "at": {"age": 412}, "equals": {"year": 1871}}
    assert tides["link"] is None

    nodes = {n["id"]: n for n in client.get(f"/api/projects/{pid}/outline").json()["nodes"]}
    assert nodes["s1"]["time"] == {"system": "tides", "values": {"age": 3, "season": 2, "week": 1, "day": 4, "hour": 9, "minute": 30}}
    assert nodes["s1"]["timeValue"] == {}
    assert nodes["c1"]["times"] == [{"system": "tides", "values": {"age": 3, "season": 1}}]
    assert nodes["b1"]["times"] == [{"system": "tides", "values": {"age": 3}}] and nodes["b1"]["timeSystemId"] is None
    # A book with no system of its own: the project's first.
    assert nodes["s2"]["time"] == {"system": "standard", "values": {"year": 1884, "month": 9, "day": 12}}

    assert json.loads(path.read_text(encoding="utf-8"))["schemaVersion"] == PROJECT_FILE_VERSION
    assert path.with_name("project.json.v15.bak").read_text(encoding="utf-8") == old


def test_lengths_are_filled_in_as_on_earth() -> None:
    system = TimeSystem(id="s", name="S", units=[
        TimeUnit(id="y", label="Years"), TimeUnit(id="m", label="Month"), TimeUnit(id="d", label="Days"), TimeUnit(id="x", label="Thing"),
        TimeUnit(id="z", label="Other"),
    ])
    new, clock = upgrade_system(system)
    assert clock is None
    assert [u.holds for u in new.units] == [12, 30, 10, 10, None]
    assert new.baseLength == 1.0
    assert new.precision == "z"


def test_a_standard_calendar_the_writer_changed_is_kept_as_theirs() -> None:
    changed = TimeSystem.model_validate({**OLD_STANDARD, "units": OLD_STANDARD["units"][:3]})
    new, clock = upgrade_system(changed)
    assert [u.id for u in new.units] == ["year", "month", "day"]
    assert [u.holds for u in new.units] == [12, 30, None]
    assert new.leaps == [] and new.cycle is None and new.baseLength == 24.0
