"""Buildings (maps slice M5): the floors of a building, and doors, windows and arches in walls."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import map_markers
from app.storage.schema import MapShape


def _building(client: TestClient) -> tuple[str, dict]:
    pid = client.post("/api/projects", json={"title": "Inn"}).json()["projectId"]
    doc = client.post(f"/api/projects/{pid}/maps", json={"title": "The Lantern Inn", "level": "architectural", "width": 16, "height": 12}).json()
    return pid, doc


def _wall(**over) -> dict:
    pts = [{"x": 2, "y": 2}, {"x": 14, "y": 2}, {"x": 14, "y": 10}]
    return {"id": "shp_w", "layerId": "shapes", "type": "line", "style": "wall", "points": pts, **over}


def test_a_floor_is_a_map_inside_its_building_with_its_place_and_name(client: TestClient) -> None:
    pid, building = _building(client)
    assert building["floor"] is None and building["base"]["biome"] == "outside"
    body = {"title": "Ground floor", "level": "architectural", "width": 16, "height": 12, "parentId": building["id"], "floor": {"order": 0, "name": ""}}
    ground = client.post(f"/api/projects/{pid}/maps", json=body).json()
    assert ground["floor"] == {"order": 0, "name": ""} and ground["parentId"] == building["id"]
    up = client.post(f"/api/projects/{pid}/maps", json={**body, "title": "Top", "floor": {"order": 99, "name": "  The attic, under the eaves of the old inn's roof  "}}).json()
    assert up["floor"]["order"] == 20 and up["floor"]["name"] == "The attic, under the eaves of the old inn's roof"[:40]
    rows = {r["title"]: r for r in client.get(f"/api/projects/{pid}/maps").json()}
    assert rows["Ground floor"]["floor"] == {"order": 0, "name": ""}
    assert rows["The Lantern Inn"]["floor"] is None


def test_a_floor_is_repaired_and_saved(client: TestClient) -> None:
    pid, building = _building(client)
    floor = client.post(f"/api/projects/{pid}/maps", json={"title": "B", "level": "architectural", "parentId": building["id"], "floor": {"order": 1}}).json()
    floor["floor"] = {"order": -9, "name": 42}
    saved = client.put(f"/api/projects/{pid}/maps/{floor['id']}", json=floor).json()
    assert saved["floor"] == {"order": -3, "name": ""}
    floor["floor"] = "upstairs"
    assert client.put(f"/api/projects/{pid}/maps/{floor['id']}", json=floor).json()["floor"] is None


def test_a_wall_keeps_its_doors_windows_and_arches_each_on_a_piece_it_has(client: TestClient) -> None:
    pid, doc = _building(client)
    openings = [
        {"id": "opn_a", "seg": 0, "t": 0.25, "width": 1.2, "kind": "door", "flip": True},
        {"id": "opn_b", "seg": 1, "t": 2, "width": 99, "kind": "porthole"},
        {"id": "opn_c", "seg": 2, "t": 0.5, "width": 1},  # no third piece: dropped
        {"id": "opn_a", "seg": 1, "t": 0.5, "width": 1},  # the same id again: dropped
        "a door",
    ]
    doc["shapes"] = [_wall(openings=openings), {**_wall(id="shp_r", type="region"), "openings": openings}]
    shapes = {s["id"]: s for s in client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["shapes"]}
    assert shapes["shp_w"]["openings"] == [
        {"id": "opn_a", "seg": 0, "t": 0.25, "width": 1.2, "kind": "door", "flip": True},
        {"id": "opn_b", "seg": 1, "t": 1.0, "width": 8.0, "kind": "door", "flip": False},
    ]
    assert shapes["shp_r"]["openings"] == []


def test_openings_are_kept_to_a_limit() -> None:
    shape = MapShape.model_validate(_wall(openings=[{"id": f"opn_{i}", "seg": 0} for i in range(200)]))
    assert len(shape.openings) == 64


def test_the_starter_shapes_have_more_building_parts_and_an_older_catalog_gets_them_once(client: TestClient, app_data_root: Path) -> None:
    assert map_markers.seed_version() >= 3
    published = {s["id"] for s in client.get("/api/map-shapes/published").json()["shapes"]}
    assert {"building:sofa", "building:desk", "building:wardrobe", "building:counter", "building:bath", "building:rug"} <= published
    path = app_data_root / "map-shapes.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["seedVersion"] = 2
    raw["draft"] = [s for s in raw["draft"] if s["id"] != "building:sofa"]
    raw["published"]["shapes"] = [s for s in raw["published"]["shapes"] if s["id"] != "building:sofa"]
    path.write_text(json.dumps(raw), encoding="utf-8")
    catalog = client.get("/api/map-shapes").json()
    assert sum(1 for s in catalog["draft"] if s["id"] == "building:sofa") == 1
    assert sum(1 for s in client.get("/api/map-shapes").json()["draft"] if s["id"] == "building:sofa") == 1


def _room(**over) -> dict:
    pts = [{"x": 2, "y": 2}, {"x": 8, "y": 2}, {"x": 8, "y": 6}, {"x": 2, "y": 6}]
    return {"id": "bio_hall", "layerId": "terrain", "type": "biome", "biome": "wood", "name": "Hall", "points": pts, **over}


def test_a_room_keeps_its_walls_and_the_openings_on_its_edges(client: TestClient) -> None:
    """ST6: a room's edges are its walls (material, height, thickness); its openings sit on its edges, the last one closing it."""
    pid, doc = _building(client)
    openings = [
        {"id": "opn_d", "seg": 3, "t": 0.5, "width": 1, "kind": "gate", "state": "locked", "mapId": "map_cellar",
         "changes": [{"id": "c1", "at": " sc1 ", "state": "open"}, {"id": "c1", "at": "sc2", "state": "bricked"}, {"id": "c2", "at": "sc3", "state": "ajar"}]},
        {"id": "opn_s", "seg": 1, "t": 0.5, "width": 1, "kind": "secret"},
        {"id": "opn_x", "seg": 4, "t": 0.5, "width": 1},  # a room of four points has four edges: dropped
    ]
    doc["shapes"] = [
        _room(wall={"material": "brick", "height": 4.5, "thickness": 0.4}, openings=openings),
        _room(id="bio_bad", wall={"material": "cheese", "height": -2, "thickness": 99}),
        # A floor without walls has no openings; a wall line keeps its wall, any other line loses it.
        _room(id="bio_yard", openings=openings),
        _wall(wall={"material": "timber", "height": 2}),
        _wall(id="shp_road", style="road", wall={"material": "stone"}),
        # A thick wall shape: a closed shape drawn as wall, with no openings.
        {**_room(id="shp_keep", type="region", layerId="shapes", style="wall", wall={"material": "stone"}), "openings": openings},
    ]
    shapes = {s["id"]: s for s in client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["shapes"]}
    hall = shapes["bio_hall"]
    assert hall["wall"] == {"material": "brick", "height": 4.5, "thickness": 0.4}
    assert hall["openings"] == [
        {"id": "opn_d", "seg": 3, "t": 0.5, "width": 1.0, "kind": "gate", "flip": False, "state": "locked", "mapId": "map_cellar",
         "changes": [{"id": "c1", "at": "sc1", "state": "open"}, {"id": "c2", "at": "sc3", "state": "closed"}]},
        # One from before ST6 is written as before: no state, changes nor map.
        {"id": "opn_s", "seg": 1, "t": 0.5, "width": 1.0, "kind": "secret", "flip": False},
    ]
    assert shapes["bio_bad"]["wall"] == {"material": "stone", "height": 0.0, "thickness": 4.0}
    assert shapes["bio_yard"]["wall"] is None and shapes["bio_yard"]["openings"] == []
    assert shapes["shp_w"]["wall"] == {"material": "timber", "height": 2.0, "thickness": 0.25}
    assert shapes["shp_road"]["wall"] is None
    assert shapes["shp_keep"]["wall"]["material"] == "stone" and shapes["shp_keep"]["openings"] == []


def test_an_opening_from_before_st6_reads_as_closed() -> None:
    shape = MapShape.model_validate(_wall(openings=[{"id": "opn_a", "seg": 0, "kind": "door"}]))
    assert shape.openings[0].state == "closed" and shape.openings[0].changes == [] and shape.openings[0].mapId is None
    assert "state" not in shape.model_dump()["openings"][0]


def test_a_shape_keeps_how_far_below_the_surface_it_lies(client: TestClient) -> None:
    """ST6: a tunnel, a cave, or a road or a river under the land, has a depth (0 = on the surface); a map of land can have a map below it."""
    pid = client.post("/api/projects", json={"title": "Caves"}).json()["projectId"]
    land = client.post(f"/api/projects/{pid}/maps", json={"title": "Vale", "level": "regional", "width": 40, "height": 30}).json()
    below = client.post(f"/api/projects/{pid}/maps", json={"title": "Vale: Underground", "level": "regional", "width": 40, "height": 30, "parentId": land["id"],
                                                          "floor": {"order": -1, "name": ""}, "base": {"biome": "rocky", "height": 0}}).json()
    assert below["floor"] == {"order": -1, "name": ""} and below["parentId"] == land["id"]
    below["shapes"] = [
        _wall(id="shp_t", style="road", depth=40),
        _wall(id="shp_deep", style="road", depth=-5),
        _wall(id="shp_far", style="road", depth=1e9),
        {**_room(id="shp_cave", type="region", layerId="shapes", biome=None), "depth": 25, "kind": "way:entrance", "mapIds": [land["id"]]},
    ]
    shapes = {s["id"]: s for s in client.put(f"/api/projects/{pid}/maps/{below['id']}", json=below).json()["shapes"]}
    assert shapes["shp_t"]["depth"] == 40.0
    assert shapes["shp_deep"]["depth"] == 0.0 and shapes["shp_far"]["depth"] == 100000.0
    assert shapes["shp_cave"]["kind"] == "way:entrance" and shapes["shp_cave"]["mapIds"] == [land["id"]]
    # The map below is no place of its own.
    assert all(n.get("mapId") != below["id"] for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"])
