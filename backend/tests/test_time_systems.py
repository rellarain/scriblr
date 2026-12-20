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


def test_new_projects_get_the_standard_time_system(client: TestClient) -> None:
    project_id = _create_project(client)
    systems = client.get(f"/api/projects/{project_id}").json()["index"]["settings"]["timeSystems"]
    assert len(systems) == 1
    standard = systems[0]
    assert standard["id"] == "standard"
    assert [u["id"] for u in standard["units"]] == ["year", "month", "day", "time"]
    assert [u["kind"] for u in standard["units"]] == ["number", "named", "number", "clock"]
    assert standard["units"][1]["names"][0] == "January"
    assert len(standard["units"][1]["names"]) == 12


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


def test_book_time_system_and_scene_time_value_round_trip(client: TestClient) -> None:
    project_id = _create_project(client)
    nodes = [
        _node("b1", "book", None, 0, timeSystemId="standard"),
        _node("c1", "chapter", "b1", 0),
        _node("s1", "scene", "c1", 0, timeValue={"year": 1024, "month": 2, "day": 9, "time": 570}, location="Harbor"),
        _node("s2", "scene", "c1", 1),
    ]
    assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 200
    saved = {n["id"]: n for n in client.get(f"/api/projects/{project_id}/outline").json()["nodes"]}
    assert saved["b1"]["timeSystemId"] == "standard"
    assert saved["s1"]["timeValue"] == {"year": 1024, "month": 2, "day": 9, "time": 570}
    assert saved["s2"]["timeValue"] == {}


def test_old_free_text_time_is_dropped(client: TestClient) -> None:
    project_id = _create_project(client)
    nodes = [
        _node("b1", "book", None, 0),
        _node("c1", "chapter", "b1", 0),
        _node("s1", "scene", "c1", 0, time="Dusk", location="Harbor"),
    ]
    client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes})
    scene = next(n for n in client.get(f"/api/projects/{project_id}/outline").json()["nodes"] if n["id"] == "s1")
    assert "time" not in scene
    assert scene["timeValue"] == {}
    assert scene["location"] == "Harbor"


def test_book_preview_format_round_trips_and_is_bounded(client: TestClient) -> None:
    project_id = _create_project(client)
    fmt = {"fontFamily": "sans", "fontSize": 20, "fontStyle": "italic", "fontWeight": "bold", "textAlign": "left",
           "lineSpacing": 2.0, "paragraphIndentSpaces": 6, "paragraphSpacing": 0.5}
    nodes = [_node("b1", "book", None, 0, previewFormat=fmt), _node("b2", "book", None, 1)]
    assert client.put(f"/api/projects/{project_id}/outline", json={"schemaVersion": 2, "nodes": nodes}).status_code == 200
    saved = {n["id"]: n for n in client.get(f"/api/projects/{project_id}/outline").json()["nodes"]}
    assert saved["b1"]["previewFormat"] == fmt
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
