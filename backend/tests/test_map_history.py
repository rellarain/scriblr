"""A place over the story (maps slice M3): a shape's changes at points of the story (built, changed, ruined, gone), kept with the map."""

from fastapi.testclient import TestClient

from app.storage.schema import MAP_MAX_CHANGES, MapShape

PTS = [{"x": 2, "y": 2}, {"x": 4, "y": 2}, {"x": 4, "y": 4}, {"x": 2, "y": 4}]


def _mill(**over) -> dict:
    return {"id": "shp_mill", "layerId": "shapes", "type": "region", "points": PTS, "name": "The Mill", **over}


def test_a_place_keeps_its_changes_and_a_bad_one_is_repaired_or_dropped() -> None:
    shape = MapShape.model_validate(_mill(history=[
        {"id": "a", "at": "c2", "state": "changed", "note": "  a new wing  ", "points": [{"x": 1, "y": 2}, {"x": 6, "y": 2}, {"x": 6, "y": 4}]},
        {"id": "b", "at": "c3", "state": "flooded", "note": "x" * 300},
        {"id": "a", "at": "c4", "state": "gone"},
        {"id": "c", "at": "", "state": "gone"},
        {"id": "d", "at": "c5", "state": "ruined", "points": [{"x": 1, "y": 1}]},
        "not a change",
    ]))
    assert [(c.id, c.at, c.state) for c in shape.history] == [("a", "c2", "changed"), ("b", "c3", "changed"), ("d", "c5", "ruined")]
    assert shape.history[0].note == "a new wing" and len(shape.history[0].points) == 3
    assert len(shape.history[1].note) == 200
    # One point is no shape: none, so it is drawn as before.
    assert shape.history[2].points == []
    many = MapShape.model_validate(_mill(history=[{"id": f"c{i}", "at": "c1", "state": "ruined"} for i in range(MAP_MAX_CHANGES + 10)]))
    assert len(many.history) == MAP_MAX_CHANGES
    assert MapShape.model_validate(_mill()).history == []


def test_a_places_history_is_saved_with_its_map(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Riverlands"}).json()["projectId"]
    doc = client.post(f"/api/projects/{pid}/maps", json={"title": "Millford", "level": "local", "width": 16, "height": 12}).json()
    history = [{"id": "chg_a", "at": "c7", "state": "ruined", "note": "the fire", "points": []}, {"id": "chg_b", "at": "c15", "state": "gone", "note": "", "points": []}]
    doc["shapes"] = [_mill(history=history)]
    saved = client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()
    assert saved["shapes"][0]["history"] == history
    again = client.get(f"/api/projects/{pid}/maps/{doc['id']}").json()
    assert again["shapes"][0]["history"] == history
