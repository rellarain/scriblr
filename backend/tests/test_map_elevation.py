"""Elevation (Setting and Timeline ST8): contour shapes and spot heights, a map's contour step, and the file version that keeps the file from before."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage.schema import PROJECT_FILE_VERSION, MapShape


def _land(client: TestClient) -> tuple[str, dict]:
    pid = client.post("/api/projects", json={"title": "Vale"}).json()["projectId"]
    doc = client.post(f"/api/projects/{pid}/maps", json={"title": "Tarrow Vale", "level": "regional", "width": 40, "height": 30}).json()
    return pid, doc


def _ring(id: str, x0: float, y0: float, x1: float, y1: float, **over) -> dict:
    pts = [{"x": x0, "y": y0}, {"x": x1, "y": y0}, {"x": x1, "y": y1}, {"x": x0, "y": y1}]
    return {"id": id, "layerId": "terrain", "type": "biome", "points": pts, **over}


def test_a_contour_is_a_line_of_the_land_with_no_biome_height_name_or_maps(client: TestClient) -> None:
    pid, doc = _land(client)
    doc["shapes"] = [
        _ring("bio_c", 5, 5, 20, 20, biome="forest", heightMode="raise", height=300, name="Tor Hill", mapIds=["map_x"], contour={"height": 250}),
        _ring("bio_s", 10, 10, 10.2, 10.2, name="  Tor Hill top ", contour={"height": 267.4, "spot": True}),
        _ring("bio_odd", 1, 1, 3, 3, contour={"height": "high", "spot": "yes"}),
        {"id": "shp_l", "layerId": "shapes", "type": "line", "points": [{"x": 0, "y": 0}, {"x": 4, "y": 4}], "contour": {"height": 10}},
    ]
    shapes = {s["id"]: s for s in client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["shapes"]}
    c = shapes["bio_c"]
    assert (c["biome"], c["heightMode"], c["height"], c["name"], c["mapIds"], c["contour"]) == (None, "none", 0.0, "", [], {"height": 250.0})
    assert (shapes["bio_s"]["name"], shapes["bio_s"]["contour"]) == ("Tor Hill top", {"height": 267.4, "spot": True})
    assert shapes["bio_odd"]["contour"] == {"height": 0.0}
    assert shapes["shp_l"]["contour"] is None
    # A named spot height is no place: no map is made for it.
    titles = [m["title"] for m in client.get(f"/api/projects/{pid}/maps").json()]
    assert "Tor Hill top" not in titles


def test_a_contour_height_is_held_to_its_bounds() -> None:
    shape = MapShape.model_validate(_ring("c", 0, 0, 2, 2, contour={"height": -1e9}))
    assert shape.contour is not None and shape.contour.height == -100000.0
    assert shape.model_dump()["contour"] == {"height": -100000.0}


def test_a_map_keeps_its_contour_step(client: TestClient) -> None:
    pid, doc = _land(client)
    assert doc["heightStep"] is None
    doc["heightStep"] = 50
    assert client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["heightStep"] == 50.0
    for bad in (0, -5, "tall", True):
        doc["heightStep"] = bad
        assert client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["heightStep"] is None


def test_a_file_from_before_st8_is_kept_beside_it_when_written(client: TestClient, storage_root: Path) -> None:
    pid, doc = _land(client)
    path = storage_root / pid / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 14
    path.write_text(json.dumps(raw), encoding="utf-8")
    old = path.read_text(encoding="utf-8")
    doc["heightStep"] = 25
    client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc)
    assert PROJECT_FILE_VERSION >= 15
    assert json.loads(path.read_text(encoding="utf-8"))["schemaVersion"] == PROJECT_FILE_VERSION
    assert path.with_name("project.json.v14.bak").read_text(encoding="utf-8") == old
