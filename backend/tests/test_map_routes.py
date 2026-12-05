"""Routes and travel (maps slice M4): a line that is a route between two places, and a day's travel by cart, on horseback and by ship."""

from fastapi.testclient import TestClient

from app.storage.schema import MapDoc, MapShape

PTS = [{"x": 1, "y": 3}, {"x": 7, "y": 3}]


def test_a_route_keeps_its_ends_and_ways_and_a_bad_one_is_repaired() -> None:
    shape = MapShape.model_validate({"id": "r", "layerId": "shapes", "type": "line", "points": PTS, "route": {"start": " port ", "end": 5, "modes": ["ship", "fly", "foot", "foot"]}})
    assert shape.route is not None and shape.route.model_dump() == {"start": "port", "end": "", "modes": ["foot", "ship"]}
    assert MapShape.model_validate({"id": "r", "layerId": "shapes", "type": "line", "points": PTS, "route": {"modes": []}}).route.modes == ["foot"]
    assert MapShape.model_validate({"id": "r", "layerId": "shapes", "type": "line", "points": PTS, "route": "yes"}).route is None


def test_a_days_travel_by_each_way_is_a_positive_number_or_none() -> None:
    doc = MapDoc.model_validate({"id": "m", "title": "Riverlands", "travel": {"cart": 40, "horse": -3, "ship": "fast", "boat": 9}})
    assert doc.travel is not None and doc.travel.model_dump() == {"cart": 40.0, "horse": None, "ship": None}
    assert MapDoc.model_validate({"id": "m", "title": "Riverlands", "travel": [1]}).travel is None


def test_a_route_and_the_travel_are_saved_with_the_map(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Riverlands"}).json()["projectId"]
    doc = client.post(f"/api/projects/{pid}/maps", json={"title": "Millford", "level": "regional", "width": 16, "height": 12}).json()
    route = {"start": "port", "end": "mill", "modes": ["foot", "cart", "horse"]}
    doc["shapes"] = [{"id": "r", "layerId": "shapes", "type": "line", "points": PTS, "name": "Port to Mill", "route": route}]
    doc["pace"] = 30
    doc["travel"] = {"cart": 40, "horse": None, "ship": 120}
    saved = client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()
    assert saved["shapes"][0]["route"] == route and saved["travel"] == {"cart": 40.0, "horse": None, "ship": 120.0}
