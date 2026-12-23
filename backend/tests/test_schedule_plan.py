"""The global Schedule's data (roadmap GS4): the plan's model and its repairs, its routes, the writer's pledge, library and own items, and the
older planner brought into it (schedule_rules, turned on at GS9)."""
import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import project_store as store
from app.storage import project_templates as templates
from app.storage import schedule_rules
from app.storage.schedule_schema import LibraryEntry, Phase, PhaseRepeat, SchedulePlan, split_key
from app.storage.schema import PROJECT_FILE_VERSION, Planner

# ---------------------------------------------------------------- the model


def test_a_plan_is_repaired_rather_than_refused() -> None:
    plan = SchedulePlan.model_validate({
        "lanes": [{"id": "g-book", "title": "Book one"}, {"id": "g-book", "title": "Twice"}, {"id": "mkt", "title": "Marketing", "separate": True}, {"title": "no id"}],
        "phases": [
            {"id": "dr!", "title": "Drafting", "laneId": "mkt", "after": ["PL02", "nonsense"], "deadline": {"kind": "strict"},
             "milestones": [{"n": 2, "title": "b"}, {"n": 1, "title": "a"}, {"n": 1, "title": "again"}, {"n": 3, "locked": True}]},
            {"id": "", "title": "no letters"},
            {"id": "pl", "title": "Plotting", "laneId": "g-book", "milestones": [{"n": 1}, {"n": 2}]},
            {"id": "rs", "title": "Research", "laneId": "g-book", "shareEnd": "DR01"},
        ],
        "items": [
            {"id": "a", "kind": "exercise", "phaseId": "gone", "at": [0.9, 0.2], "date": "not a day"},
            {"id": "a", "kind": "task"},
            {"id": "b", "kind": "goal", "phaseId": "DR", "afterId": "b", "time": {"start": 600, "end": 500}},
            {"id": "c", "kind": "nonsense"},
        ],
        "occurrences": [{"itemId": "a", "date": "2027-01-02"}, {"itemId": "gone", "date": "2027-01-02"}, {"itemId": "a", "date": "x"}],
    })
    assert [l.id for l in plan.lanes] == ["g-book", "mkt", "ongoing"]
    dr, pl, rs = plan.phases
    assert (dr.id, dr.laneId, dr.deadline.kind) == ("DR", "g-book", "free")  # a lane on its own holds no phases; strict with no date is free
    assert [m.n for m in dr.milestones] == [1, 2, 3] and dr.milestones[0].title == "a" and not dr.milestones[2].locked
    assert dr.after == ["PL02"] and pl.keys() == ["PL01", "PL02"]
    assert rs.shareEnd is None  # sharing a milestone of the same lane is no share
    a, b = plan.items
    assert (a.phaseId, a.laneId, a.at, a.date, a.exercise.minutes) == (None, "ongoing", (0.9, 1.0), None, 10)
    assert (b.phaseId, b.afterId, b.time.end, b.goal.preset) == ("DR", None, 615, "plotline")
    assert [(o.itemId, o.date) for o in plan.occurrences] == [("a", "2027-01-02")]


def test_a_shared_end_across_lanes_is_kept_and_repeats_carry_the_numbers_on() -> None:
    plan = SchedulePlan.model_validate({
        "lanes": [{"id": "book"}, {"id": "res"}],
        "phases": [
            {"id": "DR", "laneId": "book", "milestones": [{"n": 1}, {"n": 2}]},
            {"id": "RS", "laneId": "res", "shareEnd": "DR01"},
            {"id": "RV", "laneId": "book", "milestones": [{"n": 1}, {"n": 2}], "repeat": {"mode": "count", "rounds": 3}},
            {"id": "ED", "laneId": "book", "after": ["RV06", "RV07"]},
        ],
    })
    assert plan.phases[1].shareEnd == "DR01"
    assert plan.phases[2].keys() == ["RV01", "RV02", "RV03", "RV04", "RV05", "RV06"]
    assert plan.phases[3].after == ["RV06"]
    until = Phase(id="RV", milestones=[{"n": 1}], repeat=PhaseRepeat(mode="until", round=3))
    assert until.keys() == ["RV01", "RV02", "RV03"]
    assert split_key("RV04") == ("RV", 4) and split_key("rv4") is None


# ---------------------------------------------------------------- the routes and the file


def test_a_projects_plan_is_kept_beside_its_planner(client: TestClient, storage_root: Path) -> None:
    pid = client.post("/api/projects", json={"title": "The Glass Orchard"}).json()["projectId"]
    assert client.get(f"/api/projects/{pid}/plan").json()["phases"] == []
    body = {"lanes": [{"id": "book", "title": "Book one"}], "phases": [{"id": "PL", "title": "Plotting", "laneId": "book", "start": "2027-01-04",
            "deadline": {"kind": "loose", "date": "2027-02-01", "review": "2027-01-27"}, "milestones": [{"n": 1, "title": "Plot checked"}]}],
            "items": [{"id": "arc", "kind": "checklist", "phaseId": "PL", "title": "Antagonist arc", "steps": [{"id": "s1", "text": "What she wants"}]}]}
    saved = client.put(f"/api/projects/{pid}/plan", json=body)
    assert saved.status_code == 200, saved.text
    again = client.get(f"/api/projects/{pid}/plan").json()
    assert again["phases"][0]["deadline"]["review"] == "2027-01-27" and again["items"][0]["steps"][0]["text"] == "What she wants"
    assert store.load_planner(storage_root, pid).phases == []  # the older planner is left alone


def test_a_plan_that_cannot_be_read_is_set_aside_and_the_rest_loads(storage_root: Path, client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Odd"}).json()["projectId"]
    path = store.project_dir_of(storage_root, pid) / "project.json"
    import json

    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["plan"] = {"phases": "not a list", "version": "x"}
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache.clear()
    assert client.get(f"/api/projects/{pid}").status_code == 200
    assert client.get(f"/api/projects/{pid}/plan").json()["phases"] == []


def test_the_writers_pledge_library_and_own_items_are_kept_with_the_templates(client: TestClient, app_data_root: Path) -> None:
    assert client.get("/api/writer-schedule").json()["pledge"]["per"] == "week"
    pledge = {"low": 10, "high": 14, "per": "week", "times": [{"days": [0, 1, 2, 3, 4], "time": {"start": 360, "end": 480}}], "shares": {"glass": 70, "salt": 130}}
    got = client.put("/api/writer-schedule/pledge", json=pledge).json()
    assert got["pledge"]["shares"] == {"glass": 70, "salt": 100} and got["pledge"]["times"][0]["days"] == [0, 1, 2, 3, 4]
    library = [{"id": "lib1", "kind": "checklist", "title": "Launch checklist", "item": {"id": "x", "kind": "checklist", "steps": [{"id": "s", "text": "Blurb"}]}},
               {"id": "lib2", "kind": "phase", "title": "Revising"}]
    assert client.put("/api/writer-schedule/library", json=library).status_code == 422  # a phase template with no phase is refused
    got = client.put("/api/writer-schedule/library", json=library[:1])
    assert got.status_code == 200, got.text
    assert [e["id"] for e in got.json()["library"]] == ["lib1"]
    own = {"items": [{"id": "journal", "kind": "routine", "title": "Journal", "phaseId": "PL", "repeat": {"type": "regular", "days": [0, 1, 2, 3, 4, 5, 6]}}],
           "occurrences": [{"itemId": "journal", "date": "2027-01-12"}, {"itemId": "gone", "date": "2027-01-12"}]}
    got = client.put("/api/writer-schedule/own", json=own).json()
    assert got["own"]["items"][0]["phaseId"] is None and len(got["own"]["occurrences"]) == 1
    assert templates.load_schedule(app_data_root).pledge.low == 10
    assert templates.load(app_data_root) == []  # the templates are still there, and none was made


def test_the_accounts_old_planner_becomes_the_writers_own_items_once(client: TestClient, app_data_root: Path) -> None:
    from app.storage import user_settings_store

    assert client.get("/api/writer-schedule").json()["own"]["items"] == []  # no planner: nothing taken, nothing written
    assert not (app_data_root / "project-templates.json").exists()
    client.put("/api/writer-schedule/own", json={"items": [{"id": "call", "kind": "task", "title": "Call the printer"}], "occurrences": []})
    user_settings_store.set_kv(app_data_root, templates.ACCOUNT_PLANNER_KEY, {
        "routines": [{"id": "journal", "label": "Journal", "recurrence": {"kind": "daily", "anchor": "2026-12-01"}, "lastDone": "2027-01-12"}],
        "items": [{"id": "call", "label": "Call the editor", "dueDate": "2027-01-20"}],
    })
    own = client.get("/api/writer-schedule").json()["own"]
    assert [(i["id"], i["title"]) for i in own["items"]] == [("call", "Call the printer"), ("call_a", "Call the editor"), ("journal", "Journal")]
    assert [o["itemId"] for o in own["occurrences"]] == ["journal"]
    # Taken once: a later change to the planner, or to the own items, is not undone by it.
    client.put("/api/writer-schedule/own", json={"items": own["items"][:1], "occurrences": []})
    assert [i["id"] for i in client.get("/api/writer-schedule").json()["own"]["items"]] == ["call"]
    assert user_settings_store.load_user_settings(app_data_root).kv[templates.ACCOUNT_PLANNER_KEY]["items"][0]["label"] == "Call the editor"


def test_the_library_takes_a_template_once(app_data_root: Path) -> None:
    entry = LibraryEntry.model_validate({"id": "lib_a", "kind": "routine", "title": "Plot sprints", "item": {"id": "r", "kind": "routine"}})
    templates.add_to_library(app_data_root, [entry])
    templates.add_to_library(app_data_root, [entry.model_copy(update={"title": " plot SPRINTS "}), entry.model_copy(update={"title": "Daily words"})])
    library = templates.load_schedule(app_data_root).library
    assert [(e.id, e.title) for e in library] == [("lib_a", "Plot sprints"), ("lib_a_x", "Daily words")]


# ---------------------------------------------------------------- the older planner brought in


OLD = {
    "timelineStart": "2026-11-02",
    "phases": [
        {"id": "ph_plot", "title": "Plotting", "result": "Plot checked", "status": "active", "start": "2026-11-09", "end": "2027-01-18", "order": 0},
        {"id": "ph_draft", "title": "Drafting", "start": "2027-01-19", "end": "2027-04-30", "order": 1},
        {"id": "ph_rev", "title": "Revising", "order": 2, "kindId": "kind_rev"},
        {"id": "ph_book", "title": "Book one outline", "level": "book", "nodeId": "b1", "start": "2027-01-04", "fixed": True},
    ],
    "checklists": [
        {"id": "list_ph_draft", "name": "Drafting", "phaseId": "ph_draft", "order": 0},
        {"id": "list_proc_beats", "name": "Beat sheet", "ordered": True, "reusable": True, "phaseId": "ph_plot", "order": 1},
        {"id": "list_arc", "name": "Antagonist arc", "phaseId": "ph_plot", "order": 2},
        {"id": "list_exercises", "name": "Writing exercises", "order": 3},
    ],
    "items": [
        {"id": "ms_act1", "label": "Act one drafted", "listId": "list_ph_draft", "dueDate": "2027-02-18", "order": 0},
        {"id": "ms_mid", "label": "Midpoint", "listId": "list_ph_draft", "dueDate": "2027-03-23", "order": 1},
        {"id": "t_ch1", "label": "Chapter one", "listId": "list_ph_draft", "milestoneId": "ms_act1", "order": 2, "estimateMinutes": 240},
        {"id": "t_ch9", "label": "Chapter nine", "listId": "list_ph_draft", "milestoneId": "ms_mid", "order": 3},
        {"id": "b1", "label": "Opening image", "listId": "list_proc_beats", "doneOn": "2026-12-01", "order": 0, "estimateMinutes": 30},
        {"id": "b2", "label": "The call", "listId": "list_proc_beats", "order": 1, "estimateMinutes": 30},
        {"id": "a1", "label": "What she wants", "listId": "list_arc", "doneOn": "2026-12-02", "order": 0},
        {"id": "x1", "label": "A room", "notes": "A room described by what is missing", "listId": "list_exercises", "exercise": True, "estimateMinutes": 10, "perWeek": 3, "lastDone": "2027-01-10"},
        {"id": "lt", "label": "Name the lieutenant", "phaseId": "ph_plot", "dueDate": "2027-01-12", "subtasks": []},
        {"id": "syn", "label": "Update the synopsis", "subtasks": [{"id": "s1", "label": "Act one", "done": True}, {"id": "s2", "label": "Act two"}]},
    ],
    "routines": [{"id": "r_backup", "label": "Weekly backup", "recurrence": {"kind": "weekly", "days": [6], "anchor": "2026-11-01"}, "lastDone": "2027-01-10"},
                 {"id": "r_research", "label": "Research hour", "recurrence": {"kind": "interval", "every": 3, "unit": "day", "anchor": "2026-12-01"}}],
    "shifts": [{"id": "s_words", "title": "Daily words", "facet": "draft", "date": "2027-01-04", "startSlot": 36, "endSlot": 45, "target": 1000,
                "recurrence": {"kind": "weekly", "days": [0, 1, 2, 3, 4], "anchor": "2027-01-04"}, "skipped": ["2027-01-11"],
                "overrides": {"2027-01-13": {"startSlot": 42, "endSlot": 51}}},
               {"id": "s_museum", "title": "Glass museum", "facet": "project", "date": "2027-01-16", "startSlot": 78, "endSlot": 96}],
    "templates": [{"id": "tpl_sprint", "name": "Plot sprints", "facet": "plot", "startSlot": 42, "endSlot": 48, "target": 5, "days": [0, 2, 4]}],
    "goals": [{"id": "g_words", "facet": "draft", "total": 90000, "phaseId": "ph_draft"},
              {"id": "g_daily", "facet": "draft", "daily": 500},
              {"id": "g_plot", "facet": "plot", "kind": "plotpoint", "total": 300, "deadline": "2027-01-18"}],
    "passes": [{"id": "pass1", "name": "Line edit", "start": "2027-06-01", "end": "2027-06-30", "kinds": ["remove", "simplify"],
                "goals": [{"id": "pg1", "kind": "flags"}, {"id": "pg2", "kind": "words", "words": -5000}, {"id": "pg3", "kind": "read"}]}],
    "phaseKinds": [{"id": "kind_rev", "title": "Revision pass", "result": "Revised", "milestones": [{"id": "km1", "title": "Structural pass"}, {"id": "km2", "title": "Line pass"}]}],
    "restDays": [{"id": "rest1", "start": "2026-12-24", "end": "2026-12-26", "label": "Holidays"}],
}


def _converted():
    plan, library = schedule_rules.plan_from(
        Planner.model_validate(OLD), {"2027-01-12": ["s_words", "r_backup", "not-an-item"]}, {"b1": "The Glass Orchard"}, today="2027-01-13",
    )
    return plan, library, {i.id: i for i in plan.items}, {p.id: p for p in plan.phases}


def test_phases_get_letter_ids_lanes_and_follow_the_one_before_them() -> None:
    plan, _library, _items, phases = _converted()
    assert list(phases) == ["PL", "DR", "RE", "BOO", "LE"]
    assert [(l.id, l.title) for l in plan.lanes] == [("main", "The project"), ("lane_b1", "The Glass Orchard"), ("ongoing", "Ongoing")]
    pl, dr, re_, book, line = phases.values()
    assert (pl.start, pl.after, pl.deadline.kind, pl.deadline.review) == ("2026-11-09", [], "loose", "2027-01-13")
    assert pl.milestones[-1].title == "Plot checked"
    assert dr.start is None and dr.after == ["PL01"]
    assert re_.after == ["DR03"] and re_.templateId == "kind_rev"  # after Drafting's last strip, its result after the two from its list
    assert (book.laneId, book.start) == ("lane_b1", "2027-01-04")
    assert (line.start, line.deadline.date) == ("2027-06-01", "2027-06-30")
    assert [m.conditions[0].text for m in line.milestones] == ["Every one of its cuts, simplifications resolved", "5,000 words cut", "Every chapter read once"]
    assert line.milestones[1].conditions[0].words == -5000


def test_phases_that_ran_at_the_same_time_stand_side_by_side() -> None:
    old = {
        "phases": [
            {"id": "a", "title": "Plotting", "status": "done", "start": "2026-10-21", "end": "2026-11-30", "order": 0},
            {"id": "b", "title": "Outlining", "status": "active", "start": "2026-11-20", "end": "2027-01-01", "order": 1},
            {"id": "c", "title": "Drafting", "status": "active", "start": "2026-12-15", "end": "2027-04-09", "order": 2},
            {"id": "d", "title": "Revising", "end": "2027-05-19", "order": 3},
        ],
        "passes": [{"id": "p", "name": "Cut the adverbs", "start": "2026-12-10", "end": "2027-01-09"}],
    }
    plan, _library = schedule_rules.plan_from(Planner.model_validate(old), today="2026-12-21")
    # Each in the first stack free from its start; Revising follows Drafting, so it starts when Drafting ends and the first stack is free again.
    assert {p.title: p.stack for p in plan.phases} == {"Plotting": 0, "Outlining": 1, "Cut the adverbs": 0, "Drafting": 2, "Revising": 0}
    _plan, _library, _items, phases = _converted()
    assert {p.id: p.stack for p in phases.values()} == {"PL": 0, "DR": 0, "RE": 0, "BOO": 0, "LE": 0}  # one after another: one stack


def test_a_phases_milestone_list_becomes_its_strips_with_its_tasks_in_their_stages() -> None:
    _plan, _library, items, phases = _converted()
    dr = phases["DR"]
    assert [(m.n, m.title, m.date) for m in dr.milestones] == [(1, "Act one drafted", "2027-02-18"), (2, "Midpoint", "2027-03-23"), (3, "Done", None)]
    assert items["t_ch1"].phaseId == "DR" and items["t_ch1"].at == (0.0, 1 / 3)
    assert items["t_ch9"].at == (1 / 3, 2 / 3)
    assert dr.words.goal == 90000 and dr.estimate.hours == 4.0


def test_lists_become_processes_and_checklists_and_exercises_come_back() -> None:
    _plan, library, items, _phases = _converted()
    beats, arc = items["list_proc_beats"], items["list_arc"]
    assert (beats.kind, beats.phaseId, [s.done for s in beats.steps]) == ("process", "PL", [True, False])
    assert (arc.kind, arc.done, arc.steps[0].doneOn) == ("checklist", "2026-12-02", "2026-12-02")
    room = items["x1"]
    assert (room.kind, room.exercise.prompt, room.repeat.type, room.repeat.every, room.laneId) == ("exercise", "A room described by what is missing", "irregular", 2, "ongoing")
    assert items["lt"].kind == "task" and items["lt"].phaseId == "PL" and items["lt"].date == "2027-01-12"
    assert items["syn"].kind == "checklist" and [s.done for s in items["syn"].steps] == [True, False]
    kept = {e.title: e for e in library}
    assert kept["Beat sheet"].item.steps[0].done is False and kept["Beat sheet"].item.phaseId is None
    assert kept["Plot sprints"].kind == "routine" and kept["Plot sprints"].item.steps[0].text == "5 plot nodes"
    assert kept["Revision pass"].kind == "phase" and [m.title for m in kept["Revision pass"].phase.phase.milestones] == ["Structural pass", "Line pass"]


def test_sessions_and_routines_keep_their_times_and_what_was_done() -> None:
    plan, _library, items, _phases = _converted()
    words = items["s_words"]
    assert (words.kind, words.time.start, words.time.end, words.repeat.days, words.steps[0].text) == ("routine", 360, 450, [0, 1, 2, 3, 4], "1,000 words")
    museum = items["s_museum"]
    assert (museum.kind, museum.date, museum.time.start) == ("task", "2027-01-16", 780)
    assert items["r_research"].repeat.type == "irregular" and items["r_research"].repeat.countFrom == "done"
    seen = {(o.itemId, o.date, o.status) for o in plan.occurrences}
    assert {("s_words", "2027-01-11", "skipped"), ("s_words", "2027-01-13", "moved"), ("s_words", "2027-01-12", "done"),
            ("r_backup", "2027-01-10", "done"), ("r_backup", "2027-01-12", "done"), ("x1", "2027-01-10", "done")} <= seen
    assert not any(o.itemId == "not-an-item" for o in plan.occurrences)
    assert items["g_daily_d"].kind == "routine" and items["g_daily_d"].title == "500 words a day"
    assert items["g_plot"].title == "Reach 300 plotpoints" and items["g_plot"].date == "2027-01-18"
    assert [r.label for r in plan.restDays] == ["Holidays"]


def test_nothing_of_the_older_plan_is_lost() -> None:
    plan, _library, items, phases = _converted()
    old_items = {i["id"] for i in OLD["items"]}
    steps = {s.id for i in plan.items for s in i.steps}
    stones = {m.title for p in plan.phases for m in p.milestones}
    for old in OLD["items"]:
        assert old["id"] in items or old["id"] in steps or old["label"] in stones, old["id"]
    assert old_items  # (the routines and sessions are items too)
    assert {"r_backup", "r_research", "s_words", "s_museum"} <= set(items)
    assert len(phases) == len(OLD["phases"]) + len(OLD["passes"])


def test_a_project_is_brought_in_once_and_its_own_plan_is_left_alone(client: TestClient, storage_root: Path) -> None:
    pid = client.post("/api/projects", json={"title": "The Glass Orchard"}).json()["projectId"]
    assert client.put(f"/api/projects/{pid}/planner", json=OLD).status_code == 200
    pf = store.load_project(storage_root, pid)
    library = schedule_rules.upgrade_project(pf, today="2027-01-13")
    assert len(pf.plan.phases) == 5 and {e.title for e in library} >= {"Beat sheet", "Plot sprints", "Revision pass"}
    pf.plan.items = pf.plan.items[:1]
    assert schedule_rules.upgrade_project(pf) == [] and len(pf.plan.items) == 1  # a plan with something in it is not made again


def test_a_version_12_project_is_brought_in_when_read_and_the_file_it_was_kept(client: TestClient, storage_root: Path) -> None:
    pid = client.post("/api/projects", json={"title": "The Glass Orchard"}).json()["projectId"]
    assert client.put(f"/api/projects/{pid}/planner", json=OLD).status_code == 200
    path = store.project_dir_of(storage_root, pid) / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 12
    raw["plan"] = SchedulePlan().model_dump(mode="json")
    path.write_text(json.dumps(raw), encoding="utf-8")
    old = path.read_text(encoding="utf-8")
    store._cache_drop(storage_root, pid)
    kept: list[LibraryEntry] = []
    store.set_library_sink(kept.extend)
    try:
        plan = client.get(f"/api/projects/{pid}/plan").json()
    finally:
        store.set_library_sink(None)
    assert [p["id"] for p in plan["phases"]] == ["PL", "DR", "RE", "BOO", "LE"]
    assert json.loads(path.read_text(encoding="utf-8"))["schemaVersion"] == PROJECT_FILE_VERSION
    assert path.with_name("project.json.v12.bak").read_text(encoding="utf-8") == old
    assert {e.title for e in kept} >= {"Beat sheet", "Plot sprints", "Revision pass"}
    assert client.get(f"/api/projects/{pid}/planner").json()["phases"]  # the planner itself is kept as it was
    # Read again: nothing more is brought in.
    store._cache_drop(storage_root, pid)
    assert client.get(f"/api/projects/{pid}/plan").json() == plan


def test_a_version_12_planner_with_only_templates_gives_them_to_the_library(client: TestClient, storage_root: Path) -> None:
    pid = client.post("/api/projects", json={"title": "Salt Roads"}).json()["projectId"]
    assert client.put(f"/api/projects/{pid}/planner", json={"phaseKinds": OLD["phaseKinds"]}).status_code == 200
    path = store.project_dir_of(storage_root, pid) / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 12
    raw["plan"] = SchedulePlan().model_dump(mode="json")
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache_drop(storage_root, pid)
    kept: list[LibraryEntry] = []
    store.set_library_sink(kept.extend)
    try:
        plan = client.get(f"/api/projects/{pid}/plan").json()
    finally:
        store.set_library_sink(None)
    assert plan["phases"] == [] and plan["items"] == []
    assert [e.title for e in kept] == ["Revision pass"]
    assert json.loads(path.read_text(encoding="utf-8"))["schemaVersion"] == PROJECT_FILE_VERSION
    assert path.with_name("project.json.v12.bak").exists()


def test_the_writers_own_planner_becomes_their_own_items() -> None:
    own, _library = schedule_rules.own_items_from(Planner.model_validate({
        "routines": [{"id": "journal", "label": "Journal", "recurrence": {"kind": "daily", "anchor": "2026-12-01"}, "lastDone": "2027-01-12"}],
        "items": [{"id": "call", "label": "Call the editor", "dueDate": "2027-01-20"}],
    }))
    assert [(i.id, i.kind, i.laneId) for i in own.items] == [("call", "task", None), ("journal", "routine", None)]
    assert own.items[1].repeat.days == [0, 1, 2, 3, 4, 5, 6] and own.occurrences[0].date == "2027-01-12"


def test_ids_are_suggested_from_titles_and_kept_unique() -> None:
    assert schedule_rules.suggest_id("Drafting", []) == "DR"
    assert schedule_rules.suggest_id("Research", ["RE"]) == "RS"
    assert schedule_rules.suggest_id("Story structure course", []) == "SSC"
    assert schedule_rules.suggest_id("", []) == "PA"


def test_a_bad_entry_in_the_writers_file_is_left_out_and_the_rest_kept(app_data_root: Path) -> None:
    import json

    (app_data_root / "project-templates.json").write_text(json.dumps({"schemaVersion": 1, "templates": [], "oldPlanTaken": True, "schedule": {
        "pledge": {"low": 12, "high": 8},
        "library": [{"id": "a", "kind": "phase", "title": "No phase"}, {"id": "b", "kind": "task", "title": "Send to beta readers", "item": {"id": "t"}}],
        "own": {"items": [{"id": "j", "kind": "routine"}, {"kind": "no id"}]},
    }}), encoding="utf-8")
    kept = templates.load_schedule(app_data_root)
    assert (kept.pledge.low, kept.pledge.high) == (12, 12)
    assert [e.id for e in kept.library] == ["b"] and [i.id for i in kept.own.items] == ["j"]
