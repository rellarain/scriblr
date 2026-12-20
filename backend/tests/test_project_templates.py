"""Project templates and timed writing exercises (the Writer as a bookcase, B3)."""

import datetime

import pytest
from fastapi.testclient import TestClient

from app.storage import project_templates as templates
from app.storage import project_store as store


def _outline(*nodes: dict) -> dict:
    return {"schemaVersion": 2, "nodes": [{"title": n["id"], "order": 0, "parentId": None, **n} for n in nodes]}


PLAN = {
    "timelineStart": "2026-01-05",
    "phases": [
        {"id": "ph_a", "title": "Draft", "status": "active", "start": "2026-01-05", "end": "2026-02-04"},
        {"id": "ph_b", "title": "Book one", "level": "book", "nodeId": "b1", "start": "2026-01-10", "end": "2026-01-20"},
    ],
    "checklists": [{"id": "list_a", "name": "Before drafting", "phaseId": "ph_a"}, {"id": "list_exercises", "name": "Writing exercises"}],
    "items": [
        {"id": "item_a", "label": "Read it", "listId": "list_a", "dueDate": "2026-01-12", "doneOn": "2026-01-11", "targetNodeId": "c1", "targetTree": "outline", "subtasks": [{"id": "s", "label": "Half", "done": True}]},
        {"id": "item_x", "label": "A room", "listId": "list_exercises", "exercise": True, "estimateMinutes": 10, "timesDone": 4, "lastDone": "2026-01-06"},
    ],
    "routines": [{"id": "routine_a", "label": "Back up", "recurrence": {"kind": "weekly", "days": [4], "anchor": "2026-01-05"}, "lastDone": "2026-01-09"}],
    "shifts": [{"id": "shift_a", "title": "Morning", "facet": "draft", "date": "2026-01-06", "startSlot": 48, "endSlot": 60, "recurrence": {"kind": "weekly", "days": [1], "anchor": "2026-01-06"}, "skipped": ["2026-01-13"]}],
    "goals": [{"id": "goal_a", "facet": "draft", "daily": 500, "deadline": "2026-03-05"}, {"id": "goal_b", "facet": "draft", "scope": "chapter", "nodeId": "c1", "total": 3000}],
}
PLOT = {"nodes": [
    {"id": "cat", "kind": "category", "parentId": None, "order": 0, "title": "Main plots", "hue": 40, "customFieldDefs": [{"id": "f-beat", "name": "Beat"}]},
    {"id": "line", "kind": "plotline", "parentId": "cat", "order": 0, "title": "The heist", "links": ["folk-line"], "customFieldValues": {"f-beat": "x"}},
    {"id": "point", "kind": "plotpoint", "parentId": "line", "order": 0, "title": "A beat", "fieldId": "f-beat", "placements": [{"id": "p", "targetId": "c1"}]},
    {"id": "folk", "kind": "category", "parentId": None, "order": 1, "title": "Harbor folk", "element": "character"},
    {"id": "folk-line", "kind": "plotline", "parentId": "folk", "order": 0, "title": "Mara"},
]}


@pytest.fixture
def source(client: TestClient) -> str:
    pid = client.post("/api/projects", json={"title": "The Glass Harbor"}).json()["projectId"]
    nodes = _outline(
        {"id": "b1", "kind": "book", "synopsis": "Mara comes home.", "wordCountGoal": 90000, "plotlineIds": ["line"]},
        {"id": "c1", "kind": "chapter", "parentId": "b1", "title": "The ferry", "wordCountGoal": 3000}, {"id": "m1", "kind": "moment", "parentId": "c1", "draftRef": "m1"},
        {"id": "free", "kind": "moment", "parentId": "b1", "order": 5, "freeDraft": True},
    )
    assert client.put(f"/api/projects/{pid}/outline", json=nodes).status_code == 200
    assert client.put(f"/api/projects/{pid}/plot", json=PLOT).status_code == 200
    assert client.put(f"/api/projects/{pid}/planner", json=PLAN).status_code == 200
    client.put(f"/api/projects/{pid}/draft/chapter/c1/moment/m1", json={"outlineNodeId": "m1", "body": "Private words."})
    client.patch(f"/api/projects/{pid}", json={"smartTyping": False, "bookWordCountTarget": 70000, "draftFormat": {"paragraphIndentSpaces": 4}})
    return pid


def _template(client: TestClient, source: str, **body) -> dict:
    made = client.post("/api/project-templates", json={"projectId": source, "name": "Novel", "parts": ["plan", "plot", "outline", "format", "settings"], **body})
    assert made.status_code == 200, made.text
    return made.json()


def _new(client: TestClient, template_id: str) -> str:
    made = client.post("/api/projects", json={"title": "Next", "templateId": template_id})
    assert made.status_code == 200, made.text
    return made.json()["projectId"]


def test_a_project_made_from_a_template_has_its_shape_and_none_of_its_story(client: TestClient, source: str) -> None:
    template = _template(client, source)
    assert template["parts"] == ["plan", "plot", "outline", "format", "settings"] and template["source"] == "The Glass Harbor"
    pid = _new(client, template["id"])
    project = client.get(f"/api/projects/{pid}").json()

    outline = project["outline"]["nodes"]
    assert [(n["kind"], n["title"], n["wordCountGoal"]) for n in outline] == [("book", "b1", 90000), ("chapter", "The ferry", 3000), ("moment", "m1", None)]
    assert not {"b1", "c1", "m1"} & {n["id"] for n in outline}
    assert outline[1]["parentId"] == outline[0]["id"]
    assert all(n["synopsis"] == "" and n["plotlineIds"] == [] and n["draftRef"] is None for n in outline)

    plot = [n for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"] if n["kind"] != "element"]
    assert sorted((n["kind"], n["title"]) for n in plot) == [("category", "Harbor folk"), ("category", "Main plots"), ("plotline", "The heist")]
    line = next(n for n in plot if n["kind"] == "plotline")
    assert line["links"] == [] and line["customFieldValues"] == {} and line["parentId"] == next(n["id"] for n in plot if n["title"] == "Main plots")

    settings = project["index"]["settings"]
    assert (settings["smartTyping"], settings["bookWordCountTarget"], settings["draftFormat"]["paragraphIndentSpaces"]) == (False, 70000, 4)


def test_the_plan_starts_over_on_the_day_the_project_is_made(client: TestClient, source: str) -> None:
    pid = _new(client, _template(client, source)["id"])
    plan = client.get(f"/api/projects/{pid}/planner").json()
    today = datetime.date.today()

    def on(days: int) -> str:
        return (today + datetime.timedelta(days=days)).isoformat()

    assert plan["timelineStart"] == on(0)
    assert [(p["title"], p["status"], p["start"], p["end"]) for p in plan["phases"]] == [("Draft", "planned", on(0), on(30)), ("Book one", "planned", on(5), on(15))]
    nodes = client.get(f"/api/projects/{pid}/outline").json()["nodes"]
    book, chapter = nodes[0]["id"], nodes[1]["id"]
    assert plan["phases"][1]["nodeId"] == book
    item, exercise = plan["items"]
    assert (item["doneOn"], item["dueDate"], item["targetNodeId"], item["subtasks"][0]["done"]) == (None, on(7), chapter, False)
    assert item["listId"] == next(c["id"] for c in plan["checklists"] if c["name"] == "Before drafting") != "list_a"
    assert plan["checklists"][0]["phaseId"] == plan["phases"][0]["id"]
    assert (exercise["timesDone"], exercise["lastDone"], exercise["listId"]) == (0, None, "list_exercises")
    assert (plan["routines"][0]["lastDone"], plan["routines"][0]["recurrence"]["anchor"], plan["routines"][0]["recurrence"]["days"]) == (None, on(0), [4])
    assert (plan["shifts"][0]["skipped"], plan["shifts"][0]["date"]) == ([], on(1))
    assert [(g["deadline"], g["nodeId"]) for g in plan["goals"]] == [(on(59), None), (None, chapter)]
    # The project it came from is as it was.
    assert client.get(f"/api/projects/{source}/planner").json()["items"][0]["doneOn"] == "2026-01-11"


def test_parts_stand_alone(client: TestClient, source: str) -> None:
    pid = _new(client, _template(client, source, parts=["plan"])["id"])
    plan = client.get(f"/api/projects/{pid}/planner").json()
    # With no outline to be on, a book's phase is the project's, a session is on nothing in particular, and a chapter's goal is left out.
    assert [(p["level"], p["nodeId"]) for p in plan["phases"]] == [("project", None), ("project", None)]
    assert plan["items"][0]["targetNodeId"] is None and [g["scope"] for g in plan["goals"]] == ["project"]
    assert client.get(f"/api/projects/{pid}").json()["index"]["settings"]["smartTyping"] is True


def test_a_template_is_renamed_cut_down_made_again_and_deleted(client: TestClient, source: str) -> None:
    template = _template(client, source)
    url = f"/api/project-templates/{template['id']}"
    assert client.patch(url, json={"name": "  Long novel "}).json()["name"] == "Long novel"
    assert client.patch(url, json={"parts": ["plan", "plot"]}).json()["parts"] == ["plan", "plot"]
    assert client.patch(url, json={"parts": ["format"]}).status_code == 422
    again = client.patch(url, json={"projectId": source, "parts": ["outline"]}).json()
    assert (again["name"], again["parts"], again["createdAt"]) == ("Long novel", ["outline"], template["createdAt"])
    assert client.post("/api/project-templates", json={"projectId": "none", "parts": ["plan"]}).status_code == 404
    assert client.delete(url).status_code == 204
    assert client.delete(url).status_code == 404
    assert client.get("/api/project-templates").json() == []
    assert client.post("/api/projects", json={"title": "No", "templateId": template["id"]}).status_code == 404
    assert len(client.get("/api/projects").json()) == 1


def test_the_plan_template_from_before_is_taken_in_once(client: TestClient, app_data_root) -> None:
    old = {
        "phases": [{"id": "p", "title": "Outline", "offsetDays": 3, "lengthDays": 7}],
        "milestones": [{"id": "m", "title": "Half way", "phaseId": "p", "offsetDays": 5}],
        "exercises": [{"id": "e", "title": "A room", "durationMinutes": 10}],
    }
    assert client.put(f"/api/user-settings/kv/{templates.OLD_PLAN_KEY}", json={"value": old}).status_code == 200
    listed = client.get("/api/project-templates").json()
    assert [(t["name"], t["parts"]) for t in listed] == [("My plan", ["plan"])]
    plan = client.get(f"/api/projects/{_new(client, listed[0]['id'])}/planner").json()
    start = datetime.date.today() + datetime.timedelta(days=3)
    assert (plan["phases"][0]["start"], plan["phases"][0]["end"]) == (start.isoformat(), (start + datetime.timedelta(days=6)).isoformat())
    assert [c["name"] for c in plan["checklists"]] == ["Outline", "Writing exercises"] and plan["milestones"] == []
    client.delete(f"/api/project-templates/{listed[0]['id']}")
    assert client.get("/api/project-templates").json() == []


def test_an_exercise_is_kept_as_a_note_counted_and_logged(client: TestClient, source: str) -> None:
    url = f"/api/projects/{source}/exercises"
    client.put(f"/api/projects/{source}/notes", json={"notes": [{"id": "n1", "title": "First"}]})
    kept = client.post(url, json={"prompt": "A room", "body": "The chair was gone.", "itemId": "item_x"}).json()
    assert kept["note"]["title"] == "A room"
    assert [n["title"] for n in client.get(f"/api/projects/{source}/notes").json()["notes"]] == ["A room", "First"]
    item = next(i for i in kept["planner"]["items"] if i["id"] == "item_x")
    today = datetime.date.today().isoformat()
    assert (item["timesDone"], item["lastDone"], item["doneOn"]) == (5, today, today)
    event = client.get(f"/api/projects/{source}/activity/facets").json()["events"][-1]
    assert (event["kind"], event["label"], event["amount"]) == ("exercise", "A room", 4)
    # A prompt made from the project is no item of the plan.
    assert client.post(url, json={"prompt": "Where is Idris?", "body": "Asleep."}).status_code == 200
    assert client.post(url, json={"prompt": "Nothing", "body": ""}).status_code == 422


def test_an_exercise_for_every_week_stays_on_its_list(client: TestClient, source: str) -> None:
    plan = client.get(f"/api/projects/{source}/planner").json()
    plan["items"][1]["perWeek"] = 2
    plan["routines"][0]["exerciseId"] = "item_x"
    client.put(f"/api/projects/{source}/planner", json=plan)
    kept = client.post(f"/api/projects/{source}/exercises", json={"prompt": "A room", "body": "One.", "itemId": "item_x"}).json()
    assert kept["planner"]["items"][1]["doneOn"] is None
    assert kept["planner"]["routines"][0]["lastDone"] == datetime.date.today().isoformat()


def test_the_activity_names_what_was_written_and_ticked(client: TestClient, source: str, storage_root) -> None:
    client.put(f"/api/projects/{source}/draft/chapter/b1/moment/free", json={"outlineNodeId": "free", "body": "Loose words of the book."})
    client.put(f"/api/projects/{source}/schedule/2026-01-12", json={"completedItemIds": ["item_a"]})
    words, tick = store.load_project(storage_root, source).facets.events[-2:]
    assert (words.kind, words.label, words.amount) == ("book", "b1", 5)
    assert (tick.kind, tick.label) == ("item", "Read it")
