import pytest
from fastapi.testclient import TestClient

pytestmark = pytest.mark.usefixtures("starting_book")


def _create_project(client: TestClient) -> str:
    return client.post("/api/projects", json={"title": "Timeline"}).json()["projectId"]


def _node(id: str, kind: str, parent: str | None, order: int, **extra) -> dict:
    base = {
        "id": id, "kind": kind, "parentId": parent, "order": order, "title": "", "synopsis": "",
        "draftRef": None, "flag": None, "color": None, "chapterCountTarget": None,
        "plotlineIds": [], "wordCountGoal": None,
    }
    base.update(extra)
    return base


def test_new_projects_get_the_gregorian_calendar(client: TestClient) -> None:
    project_id = _create_project(client)
    settings = client.get(f"/api/projects/{project_id}").json()["index"]["settings"]
    systems = settings["timeSystems"]
    assert settings["timeBase"] == "hour"
    assert len(systems) == 1
    standard = systems[0]
    assert standard["id"] == "standard"
    assert [u["id"] for u in standard["units"]] == ["year", "month", "day", "hour", "minute"]
    assert [u["holds"] for u in standard["units"]] == [12, 30, 24, 60, None]
    month = standard["units"][1]
    assert month["kind"] == "named" and month["names"][0] == "January" and len(month["names"]) == 12
    assert month["lengths"] == [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    assert standard["leaps"] == [{"unit": "month", "name": 1, "add": 1, "per": "year", "every": 4, "skip": 100, "keep": 400}]
    assert standard["cycle"]["names"][0] == "Monday" and standard["cycle"]["index"] == 5
    assert standard["precision"] == "day" and standard["baseLength"] == 1 / 60


def test_a_system_keeps_only_what_its_units_can_mean(client: TestClient) -> None:
    project_id = _create_project(client)
    system = {
        "id": "venus", "name": "Venus", "units": [{"id": "year", "label": "Year", "holds": 2}, {"id": "day", "label": "Day"}],
        "precision": "hour", "leaps": [{"unit": "year", "per": "day", "every": 4}, {"unit": "day", "per": "year", "every": 3}],
        "cycle": {"unit": "week", "names": ["A"]}, "anchor": {"system": "standard", "at": {"year": 1}, "equals": {"year": 1884}}, "baseLength": 2802,
    }
    resp = client.patch(f"/api/projects/{project_id}", json={"timeSystems": [client.get(f"/api/projects/{project_id}").json()["index"]["settings"]["timeSystems"][0], system]})
    assert resp.status_code == 200
    venus = resp.json()["settings"]["timeSystems"][1]
    # A precision that is no unit of it, a leap counted by a smaller unit, weekdays over a unit it lacks: dropped.
    assert venus["precision"] is None
    assert venus["leaps"] == [{"unit": "day", "name": None, "add": 1, "per": "year", "every": 3, "skip": None, "keep": None}]
    assert venus["cycle"] is None
    assert venus["anchor"] == {"system": "standard", "at": {"year": 1}, "equals": {"year": 1884}}
    assert venus["baseLength"] == 2802
    # An anchor to a system the project does not have goes.
    resp = client.patch(f"/api/projects/{project_id}", json={"timeSystems": [system]})
    assert resp.json()["settings"]["timeSystems"][0]["anchor"] is None


def test_time_systems_can_be_replaced_through_the_project(client: TestClient) -> None:
    project_id = _create_project(client)
    custom = [
        {"id": "standard", "name": "Standard date & time", "units": [{"id": "day", "label": "Day", "kind": "number", "names": []}]},
        {
            "id": "seasons", "name": "Seasons",
            "units": [
                {"id": "year", "label": "Year", "kind": "number", "names": []},
                {"id": "season", "label": "Season", "kind": "named", "names": ["Spring", "Summer", "Autumn", "Winter"]},
            ],
        },
    ]
    resp = client.patch(f"/api/projects/{project_id}", json={"timeSystems": custom})
    assert resp.status_code == 200
    assert [s["id"] for s in resp.json()["settings"]["timeSystems"]] == ["standard", "seasons"]
    reloaded = client.get(f"/api/projects/{project_id}").json()["index"]["settings"]["timeSystems"]
    assert reloaded[1]["units"][1]["names"] == ["Spring", "Summer", "Autumn", "Winter"]


def test_patching_other_settings_keeps_the_time_systems(client: TestClient) -> None:
    project_id = _create_project(client)
    client.patch(f"/api/projects/{project_id}", json={"wordCountTarget": 50000})
    systems = client.get(f"/api/projects/{project_id}").json()["index"]["settings"]["timeSystems"]
    assert systems[0]["id"] == "standard"


def test_a_time_system_links_its_largest_unit_to_another(client: TestClient) -> None:
    project_id = _create_project(client)
    tides = {
        "id": "tides", "name": "The Tidal Reckoning", "units": [{"id": "year", "label": "Year", "kind": "number", "names": []}],
        "link": {"systemId": "standard", "at": 412, "equals": 1871},
    }
    systems = client.get(f"/api/projects/{project_id}").json()["index"]["settings"]["timeSystems"]
    resp = client.patch(f"/api/projects/{project_id}", json={"timeSystems": [*systems, tides]})
    assert resp.status_code == 200
    reloaded = client.get(f"/api/projects/{project_id}").json()["index"]["settings"]["timeSystems"]
    assert reloaded[0]["link"] is None
    assert reloaded[1]["link"] == {"systemId": "standard", "at": 412, "equals": 1871}


def test_a_link_to_a_missing_system_or_to_itself_is_dropped(client: TestClient) -> None:
    project_id = _create_project(client)
    unit = [{"id": "day", "label": "Day", "kind": "number", "names": []}]
    systems = [
        {"id": "watch", "name": "Ship's watch", "units": unit, "link": {"systemId": "gone", "at": 1, "equals": 2}},
        {"id": "self", "name": "Itself", "units": unit, "link": {"systemId": "self", "at": 1, "equals": 2}},
    ]
    resp = client.patch(f"/api/projects/{project_id}", json={"timeSystems": systems})
    assert [s["link"] for s in resp.json()["settings"]["timeSystems"]] == [None, None]


def test_a_scene_time_and_a_chapter_s_times_round_trip_with_their_systems(client: TestClient) -> None:
    project_id = _create_project(client)
    moment = {"system": "standard", "values": {"year": 1884, "month": 9, "day": 12}}
    nodes = [
        _node("b1", "book", None, 0),
        _node("c1", "chapter", "b1", 0, times=[{"system": "standard", "values": {"year": 1885}}]),
        _node("s1", "scene", "c1", 0, time=moment, location="Harbor"),
        _node("s2", "scene", "c1", 1),
    ]
    assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 200
    saved = {n["id"]: n for n in client.get(f"/api/projects/{project_id}/outline").json()["nodes"]}
    assert saved["s1"]["time"] == moment
    assert saved["s2"]["time"] is None
    assert saved["c1"]["times"] == [{"system": "standard", "values": {"year": 1885}}]


def test_old_free_text_time_is_dropped(client: TestClient) -> None:
    project_id = _create_project(client)
    nodes = [
        _node("b1", "book", None, 0),
        _node("c1", "chapter", "b1", 0),
        _node("s1", "scene", "c1", 0, time="Dusk", location="Harbor"),
    ]
    client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes})
    scene = next(n for n in client.get(f"/api/projects/{project_id}/outline").json()["nodes"] if n["id"] == "s1")
    assert scene["time"] is None
    assert scene["timeValue"] == {}
    assert scene["location"] == "Harbor"


def test_book_preview_format_round_trips_and_is_bounded(client: TestClient) -> None:
    project_id = _create_project(client)
    fmt = {"fontFamily": "sans", "fontSize": 20, "fontStyle": "italic", "fontWeight": "bold", "textAlign": "left",
           "lineSpacing": 2.0, "paragraphIndentSpaces": 6, "paragraphSpacing": 0.5}
    nodes = [_node("b1", "book", None, 0, previewFormat=fmt), _node("b2", "book", None, 1)]
    assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 200
    saved = {n["id"]: n for n in client.get(f"/api/projects/{project_id}/outline").json()["nodes"]}
    assert saved["b1"]["previewFormat"] == {**fmt, "page": None, "matter": None}  # the desk's page (D1): none until Read sets one
    assert saved["b2"]["previewFormat"] is None  # none = the preview's own look

    # A partial format fills in the defaults.
    nodes = [_node("b1", "book", None, 0, previewFormat={"fontSize": 14})]
    assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 200
    saved = client.get(f"/api/projects/{project_id}/outline").json()["nodes"][0]
    assert saved["previewFormat"]["fontSize"] == 14 and saved["previewFormat"]["fontFamily"] == "serif"

    for bad in ({"fontSize": 5}, {"fontSize": 99}, {"lineSpacing": 0.5}, {"paragraphIndentSpaces": -1}, {"paragraphIndentSpaces": 17},
                {"paragraphIndentSpaces": 1.5}, {"paragraphIndent": -1}, {"paragraphIndent": 5}, {"paragraphIndent": "wide"}, {"fontFamily": "comic"}):
        nodes = [_node("b1", "book", None, 0, previewFormat=bad)]
        assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 422


def test_a_legacy_paragraph_indent_in_em_becomes_the_same_width_in_spaces(client: TestClient) -> None:
    """Before format 5 the indent was `paragraphIndent` in em; the same visual width is now a number of spaces of the book's font."""
    project_id = _create_project(client)
    cases = [
        ({"fontFamily": "serif", "paragraphIndent": 1.5}, 6),   # 1.5em at 0.25em a space
        ({"fontFamily": "sans", "paragraphIndent": 1.5}, 5),    # 1.5 / 0.28 = 5.36
        ({"fontFamily": "mono", "paragraphIndent": 1.5}, 3),    # 1.5 / 0.6 = 2.5, rounded up
        ({"paragraphIndent": 0}, 0),
        ({"paragraphIndent": 4}, 16),
    ]
    for fmt, spaces in cases:
        nodes = [_node("b1", "book", None, 0, previewFormat=fmt)]
        assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 200
        saved = client.get(f"/api/projects/{project_id}/outline").json()["nodes"][0]["previewFormat"]
        assert saved["paragraphIndentSpaces"] == spaces, fmt
        assert "paragraphIndent" not in saved

    # The new field wins when both are sent.
    nodes = [_node("b1", "book", None, 0, previewFormat={"paragraphIndent": 4, "paragraphIndentSpaces": 2})]
    assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 200
    assert client.get(f"/api/projects/{project_id}/outline").json()["nodes"][0]["previewFormat"]["paragraphIndentSpaces"] == 2


def test_a_project_file_saved_before_format_5_is_read_and_rewritten_with_spaces(storage_root) -> None:
    import json

    from app.storage import project_store as store
    from app.storage.schema import PROJECT_FILE_VERSION

    index = store.create_project(storage_root, "Old indent")
    path = storage_root / index.projectId / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 4
    book = raw["outline"]["nodes"][0]
    book["previewFormat"] = {"fontFamily": "serif", "fontSize": 18, "paragraphIndent": 2.0}
    path.write_text(json.dumps(raw), encoding="utf-8")

    outline = store.load_outline(storage_root, index.projectId)
    assert outline.nodes[0].previewFormat.paragraphIndentSpaces == 8
    # The next write saves it in the new form and keeps the format-4 file beside it.
    store.save_outline(storage_root, index.projectId, outline)
    rewritten = json.loads(path.read_text(encoding="utf-8"))
    assert rewritten["schemaVersion"] == PROJECT_FILE_VERSION
    assert rewritten["outline"]["nodes"][0]["previewFormat"]["paragraphIndentSpaces"] == 8
    assert "paragraphIndent" not in rewritten["outline"]["nodes"][0]["previewFormat"]
    assert (storage_root / index.projectId / "project.json.v4.bak").exists()


def test_plotpoints_have_times_plotlines_spans_and_a_time_field_one_or_several_moments(client: TestClient) -> None:
    project_id = _create_project(client)
    tree = client.get(f"/api/projects/{project_id}/plot").json()
    # The Timeline is the eighth element (ST9), between Setting and Style.
    assert [n["id"] for n in tree["nodes"]][:5] == ["el-character", "el-items", "el-setting", "el-timeline", "el-style"]
    born = {"system": "standard", "values": {"year": 1850, "month": 2, "day": 1}}
    tree["nodes"] += [
        {"id": "cat", "kind": "category", "parentId": None, "order": 0, "title": "Lives", "body": "",
         "customFieldDefs": [{"id": "f_born", "name": "Born", "kind": "time"}, {"id": "f_visits", "name": "Visits", "kind": "time", "many": True},
                             {"id": "f_plain", "name": "Notes"}]},
        {"id": "pl", "kind": "plotline", "parentId": "cat", "order": 0, "title": "Ada", "body": "",
         "span": {"start": born, "end": {"system": "standard", "values": {"year": 1900}}}},
        {"id": "pp_born", "kind": "plotpoint", "parentId": "pl", "order": 0, "title": "", "body": "", "fieldId": "f_born", "time": born},
        {"id": "pp", "kind": "plotpoint", "parentId": "pl", "order": 1, "title": "The letter", "body": "",
         "time": {"system": "standard", "values": {"year": 1884, "month": 9, "day": 12}}},
    ]
    resp = client.put(f"/api/projects/{project_id}/plot", json=tree)
    assert resp.status_code == 200
    nodes = {n["id"]: n for n in client.get(f"/api/projects/{project_id}/plot").json()["nodes"]}
    fields = {d["id"]: d for d in nodes["cat"]["customFieldDefs"]}
    assert fields["f_born"]["kind"] == "time" and "many" not in fields["f_born"]
    assert fields["f_visits"]["many"] is True
    assert "many" not in fields["f_plain"]
    assert nodes["pl"]["span"] == {"start": born, "end": {"system": "standard", "values": {"year": 1900}}}
    assert nodes["pp_born"]["time"] == born
    assert nodes["pp"]["time"]["values"]["day"] == 12
    assert nodes["cat"]["span"] is None and nodes["cat"]["time"] is None


def test_the_timeline_keeps_its_eras_each_a_named_span_with_a_colour(client: TestClient) -> None:
    # ST10: eras are bands on the Timeline's lanes, kept on its element; a broken one is dropped, its siblings kept.
    project_id = _create_project(client)
    tree = client.get(f"/api/projects/{project_id}/plot").json()
    timeline = next(n for n in tree["nodes"] if n["id"] == "el-timeline")
    start = {"system": "standard", "values": {"year": 1880}}
    timeline["eras"] = [
        {"id": "era_1", "name": "  The eighties  ", "start": start, "end": {"system": "standard", "values": {"year": 1889}}, "hue": 400.4},
        {"id": "era_2", "name": "Still going", "start": start},
        {"id": "era_1", "name": "A second with the same id", "start": start},
        {"id": "era_3", "name": "No start"},
    ]
    resp = client.put(f"/api/projects/{project_id}/plot", json=tree)
    assert resp.status_code == 200, resp.text
    nodes = {n["id"]: n for n in client.get(f"/api/projects/{project_id}/plot").json()["nodes"]}
    eras = nodes["el-timeline"]["eras"]
    assert [e["id"] for e in eras] == ["era_1", "era_2"]
    assert eras[0]["name"] == "The eighties"
    assert eras[0]["hue"] == 39
    assert eras[1].get("end") is None
