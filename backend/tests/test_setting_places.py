"""Setting as a tree of places (ST3; docs/requirements/setting-timeline-v1.md, storage/setting_places.py)."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import project_store as store
from app.storage import setting_places
from app.storage.schema import MAP_LEVELS, NEW_PROJECT_SETTING_LEVELS, PROJECT_FILE_VERSION, PlotNode, ProjectSettings

NOW = "2026-01-01T00:00:00Z"


def _map(map_id: str, title: str, level: str, parent: str | None = None, shapes: list | None = None, **over) -> dict:
    return {
        "id": map_id, "title": title, "level": level, "parentId": parent, "mapFormat": 3, "width": 40, "height": 30, "updatedAt": NOW,
        "layers": [{"id": "terrain", "kind": "terrain"}, {"id": "shapes", "kind": "shapes"}, {"id": "symbols", "kind": "symbols"}],
        "shapes": shapes or [], **over,
    }


def _region(shape_id: str, name: str, map_ids: list[str] | None = None, **over) -> dict:
    points = [{"x": 2, "y": 2}, {"x": 9, "y": 2}, {"x": 9, "y": 8}, {"x": 2, "y": 8}]
    return {"id": shape_id, "layerId": "shapes", "type": "region", "name": name, "mapIds": map_ids or [], "points": points, **over}


MAPS = [
    _map("map_kesh", "Kesh", "continental", shapes=[_region("sh_vale", "Tarrow Vale", ["map_vale"]), _region("sh_sea", "")]),
    _map("map_vale", "Tarrow Vale", "regional", "map_kesh", shapes=[_region("sh_bren", "Brenford", kind="marker:town")]),
    _map("map_inn", "The Lantern Inn", "local"),
    _map("map_hall", "The hall", "architectural"),
    _map("map_hall_1", "Ground floor", "architectural", "map_hall", floor={"order": 0, "name": "Ground"}),
    _map("map_kesh_2", "Kesh, later", "continental", versionOf="map_kesh", appliesFrom="c1"),
]


def _plot(node_id: str, kind: str, title: str, parent: str | None = None, order: int = 0, **over) -> dict:
    return {"id": node_id, "kind": kind, "parentId": parent, "order": order, "title": title, **over}


PLOT = [
    _plot("lands", "category", "Lands", element="setting", hue=200),
    _plot("north", "subcategory", "The North", "lands"),
    _plot("pl_kesh", "plotline", "Kesh", "north", mapId="map_kesh", keywords=["the harbour"]),
    _plot("road", "plotline", "The coast road", "north", 1),
    _plot("pp_kesh", "plotpoint", "Founded by the salt guild", "pl_kesh"),
    _plot("sys-setting", "category", "Places", None, 1, element="setting", locked=True, writerAdds=["cluster", "plotline"]),
    _plot("pm-map_inn", "plotline", "The Lantern Inn", "sys-setting", mapId="map_inn"),
    _plot("pm-map_hall", "plotline", "The hall", "sys-setting", 1, mapId="map_hall"),
    _plot("cast", "category", "Cast", None, 2, element="character"),
]


def _scene(node_id: str, location: str = "", order: int = 0, **over) -> dict:
    return {"id": node_id, "kind": "scene", "parentId": "c1", "order": order, "title": node_id, "location": location, **over}


OUTLINE = [
    {"id": "b1", "kind": "book", "parentId": None, "order": 0, "title": "Book"},
    {"id": "c1", "kind": "chapter", "parentId": "b1", "order": 0, "title": "One"},
    _scene("s1", "brenford"),
    _scene("s2", "The Harbour", 1),
    _scene("s3", "map_vale/sh_bren", 2),
    _scene("s4", "Nowhere much", 3),
    _scene("s5", "nowhere  MUCH", 4),
    _scene("s6", "Somewhere else", 5, placeIds=["road"]),
    _scene("s7", "map_gone/sh_x", 6),
]


def _old_project(storage_root: Path) -> tuple[str, Path]:
    """A project's file as the Writer wrote it before Setting was a tree of places (version 12)."""
    pid = store.create_project(storage_root, "Before places").projectId
    path = store._project_file_path(store.project_dir_of(storage_root, pid))
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 12
    raw["outline"]["nodes"] = OUTLINE
    raw["plot"]["nodes"] = PLOT
    raw["maps"] = {m["id"]: m for m in MAPS}
    path.write_text(json.dumps(raw), encoding="utf-8")
    store._cache_drop(storage_root, pid)
    return pid, path


def _read(storage_root: Path, pid: str):
    return store.read_project(storage_root, pid, lambda pf: pf)


def _nodes(client: TestClient, pid: str) -> dict[str, dict]:
    return {n["id"]: n for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"]}


def _maps(client: TestClient, pid: str) -> dict[str, dict]:
    return {m["id"]: client.get(f"/api/projects/{pid}/maps/{m['id']}").json() for m in client.get(f"/api/projects/{pid}/maps").json()}


def _outlines(maps: dict[str, dict]) -> dict[str, tuple[str, str]]:
    """Map id -> (the map its outline is on, the outline's id)."""
    return {s["outlineOf"]: (m["id"], s["id"]) for m in maps.values() for s in m["shapes"] if s.get("outlineOf")}


def test_an_old_project_becomes_a_tree_of_places_once_and_the_file_it_was_is_kept(storage_root: Path) -> None:
    pid, path = _old_project(storage_root)
    old = path.read_text(encoding="utf-8")
    pf = _read(storage_root, pid)
    nodes = {n.id: n for n in pf.plot.nodes}

    # Setting's groups and plotlines are places at levels: a group one above what is in it, a plain plotline one below its group, a map's
    # plotline at its map's level. The "Places" category gives its places to the top and goes.
    assert "sys-setting" not in nodes
    setting = [n for n in pf.plot.nodes if n.element == "setting" or n.kind == "place"]
    assert all(n.kind == "place" for n in setting)
    assert {n.id: (n.parentId, n.level) for n in setting if n.id in ("lands", "north", "pl_kesh", "road", "pm-map_inn", "pm-map_hall")} == {
        "lands": (None, "galactic"), "north": ("lands", "planetary"), "pl_kesh": ("north", "continental"), "road": ("north", "continental"),
        "pm-map_inn": (None, "local"), "pm-map_hall": (None, "architectural"),
    }
    assert (nodes["lands"].hue, nodes["lands"].locked, nodes["pp_kesh"].parentId) == (200, False, "pl_kesh")
    assert nodes["cast"].kind == "category" and nodes["cast"].element == "character"

    # Every place has a map of its own; a map inside another is a place inside the other's; the named places on a map are places too (their
    # shape the outline); floors and versions are not places.
    places = {n.id: n for n in pf.plot.nodes if n.kind == "place"}
    by_map = {p.mapId: p for p in places.values()}
    assert len(by_map) == len(places) and all(p.mapId in pf.maps for p in places.values())
    vale, bren = by_map["map_vale"], next(p for p in places.values() if p.title == "Brenford")
    assert (vale.parentId, vale.level) == ("pl_kesh", "regional")
    assert (bren.parentId, bren.level) == (vale.id, "local")
    assert "map_hall_1" not in by_map and "map_kesh_2" not in by_map
    assert pf.maps["map_kesh"].parentId == nodes["north"].mapId and pf.maps["map_vale"].parentId == "map_kesh"
    assert pf.maps[bren.mapId].parentId == "map_vale" and pf.maps["map_hall_1"].parentId == "map_hall"
    kesh = {s.id: s for s in pf.maps["map_kesh"].shapes}
    assert (kesh["sh_vale"].outlineOf, kesh["sh_sea"].outlineOf) == ("map_vale", None)
    assert next(s for s in pf.maps["map_vale"].shapes if s.id == "sh_bren").outlineOf == bren.mapId
    # A place drawn nowhere yet gets a plain rectangle on its parent's map.
    road = pf.maps[nodes["road"].mapId]
    outline = next(s for s in pf.maps[nodes["north"].mapId].shapes if s.outlineOf == road.id)
    assert (outline.type, outline.name, len(outline.points), outline.mapIds) == ("region", "The coast road", 4, [road.id])

    # The names in Places to sort are linked: by a place's name or keyword, by the key of a place on a map; any other name is a new place.
    outline_nodes = {n.id: n for n in pf.outline.nodes}
    assert outline_nodes["s1"].placeIds == [bren.id] and outline_nodes["s3"].placeIds == [bren.id]
    assert outline_nodes["s2"].placeIds == ["pl_kesh"]
    nowhere = places[outline_nodes["s4"].placeIds[0]]
    assert (nowhere.title, nowhere.parentId, nowhere.level, outline_nodes["s5"].placeIds) == ("Nowhere much", None, "local", [nowhere.id])
    assert all(outline_nodes[i].location == "" for i in ("s1", "s2", "s3", "s4", "s5"))
    assert (outline_nodes["s6"].placeIds, outline_nodes["s6"].location) == (["road"], "Somewhere else")
    assert (outline_nodes["s7"].placeIds, outline_nodes["s7"].location) == ([], "map_gone/sh_x")

    stored = json.loads(path.read_text(encoding="utf-8"))
    assert stored["schemaVersion"] == PROJECT_FILE_VERSION
    assert path.with_name("project.json.v12.bak").read_text(encoding="utf-8") == old

    # Read again, and brought up again by hand: nothing more changes.
    store._cache_drop(storage_root, pid)
    again = _read(storage_root, pid)
    assert again.model_dump(mode="json") == pf.model_dump(mode="json")
    again.schemaVersion = 12
    assert not setting_places.upgrade_project(again, store.new_id)


def test_reading_the_plot_gives_the_element_its_map_and_keeps_places_and_maps_in_step(client: TestClient, storage_root: Path) -> None:
    pid, _ = _old_project(storage_root)
    nodes = _nodes(client, pid)
    maps = _maps(client, pid)
    element_map = maps[nodes["el-setting"]["mapId"]]
    # One level above the top places (Lands is galactic); the top places' maps are inside it, each outlined on it.
    assert (element_map["title"], element_map["level"], element_map["parentId"]) == ("Setting", "intergalactic", None)
    tops = [n for n in nodes.values() if n["kind"] == "place" and n["parentId"] is None]
    outlines = _outlines(maps)
    assert all(maps[t["mapId"]]["parentId"] == element_map["id"] and outlines[t["mapId"]][0] == element_map["id"] for t in tops)
    # Every place's outline is on its parent's map.
    for place in (n for n in nodes.values() if n["kind"] == "place" and n["parentId"]):
        assert outlines[place["mapId"]][0] == nodes[place["parentId"]]["mapId"]
    # Steady: a second read changes nothing.
    assert _nodes(client, pid) == nodes and _maps(client, pid) == maps


def test_a_new_place_made_as_the_plot_tile_makes_one_gets_its_outline(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "New places"}).json()["projectId"]
    plot = client.get(f"/api/projects/{pid}/plot").json()
    world = client.post(f"/api/projects/{pid}/maps", json={"title": "Aster", "level": "planetary"}).json()
    plot["nodes"].append({"id": f"pm-{world['id']}", "kind": "place", "parentId": None, "order": 0, "title": "Aster", "level": "planetary", "mapId": world["id"]})
    plot = client.put(f"/api/projects/{pid}/plot", json=plot).json()
    town = client.post(f"/api/projects/{pid}/maps", json={"title": "Brenford", "level": "local", "parentId": world["id"]}).json()
    plot["nodes"].append({"id": f"pm-{town['id']}", "kind": "place", "parentId": f"pm-{world['id']}", "order": 0, "title": "Brenford",
                          "level": "local", "mapId": town["id"]})
    nodes = {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json=plot).json()["nodes"]}
    places = [n for n in nodes.values() if n["kind"] == "place"]
    assert sorted(n["id"] for n in places) == sorted([f"pm-{world['id']}", f"pm-{town['id']}"])  # no second place for a map
    maps = _maps(client, pid)
    outlines = _outlines(maps)
    assert outlines[town["id"]][0] == world["id"] and outlines[world["id"]][0] == nodes["el-setting"]["mapId"]
    assert maps[nodes["el-setting"]["mapId"]]["level"] == "galactic"


def test_a_place_without_a_map_gets_one_and_a_moved_place_takes_its_map_and_outline_along(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Moves"}).json()["projectId"]
    plot = client.get(f"/api/projects/{pid}/plot").json()
    plot["nodes"] += [
        {"id": "a", "kind": "place", "parentId": None, "order": 0, "title": "Ardel", "level": "national"},
        {"id": "b", "kind": "place", "parentId": None, "order": 1, "title": "Bray", "level": "national"},
        {"id": "c", "kind": "place", "parentId": "a", "order": 0, "title": "Corrow", "level": "local"},
    ]
    nodes = {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json=plot).json()["nodes"]}
    maps = _maps(client, pid)
    c_map = nodes["c"]["mapId"]
    assert (maps[c_map]["title"], maps[c_map]["level"], maps[c_map]["parentId"], maps[c_map]["width"]) == ("Corrow", "local", nodes["a"]["mapId"], 400)
    assert _outlines(maps)[c_map][0] == nodes["a"]["mapId"]

    nodes["c"]["parentId"] = "b"
    nodes = {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json={"nodes": list(nodes.values())}).json()["nodes"]}
    maps = _maps(client, pid)
    assert maps[c_map]["parentId"] == nodes["b"]["mapId"] and _outlines(maps)[c_map][0] == nodes["b"]["mapId"]
    # On Ardel's map, the shape that was Corrow's outline is a plain shape now.
    assert not any(s.get("outlineOf") for s in maps[nodes["a"]["mapId"]]["shapes"])


def test_a_map_made_inside_a_places_map_is_a_place_and_its_name_and_level_follow_the_map(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Old editor"}).json()["projectId"]
    world = client.post(f"/api/projects/{pid}/maps", json={"title": "Aster", "level": "planetary"}).json()
    client.get(f"/api/projects/{pid}/plot")
    inn = client.post(f"/api/projects/{pid}/maps", json={"title": "The inn", "level": "local", "parentId": world["id"]}).json()
    floor = client.post(f"/api/projects/{pid}/maps", json={"title": "Cellar", "level": "architectural", "parentId": inn["id"],
                                                          "floor": {"order": -1, "name": "Cellar"}}).json()
    nodes = _nodes(client, pid)
    place = nodes[f"pm-{inn['id']}"]
    assert (place["parentId"], place["level"], place["title"]) == (f"pm-{world['id']}", "local", "The inn")
    assert floor["id"] not in {n.get("mapId") for n in nodes.values()}
    doc = client.get(f"/api/projects/{pid}/maps/{inn['id']}").json()
    client.put(f"/api/projects/{pid}/maps/{inn['id']}", json={**doc, "title": "The Lantern", "level": "architectural"})
    place = _nodes(client, pid)[f"pm-{inn['id']}"]
    assert (place["title"], place["level"]) == ("The Lantern", "architectural")


def test_a_deleted_map_takes_its_outline_with_it(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Gone"}).json()["projectId"]
    world = client.post(f"/api/projects/{pid}/maps", json={"title": "Aster", "level": "planetary"}).json()
    town = client.post(f"/api/projects/{pid}/maps", json={"title": "Brenford", "level": "local", "parentId": world["id"]}).json()
    nodes = _nodes(client, pid)
    assert _outlines(_maps(client, pid))[town["id"]][0] == world["id"]
    client.delete(f"/api/projects/{pid}/maps/{town['id']}")
    plot = {"nodes": [n for n in nodes.values() if n["id"] != f"pm-{town['id']}"]}
    client.put(f"/api/projects/{pid}/plot", json=plot)
    shapes = client.get(f"/api/projects/{pid}/maps/{world['id']}").json()["shapes"]
    assert not any(s.get("outlineOf") == town["id"] for s in shapes) and town["id"] not in {m["id"] for m in client.get(f"/api/projects/{pid}/maps").json()}
    assert f"pm-{town['id']}" not in _nodes(client, pid)


def test_the_admins_setting_presets_are_not_put_in(client: TestClient) -> None:
    lands = {"_id": "lands", "name": "Lands", "element": "setting", "writerAdds": ["plotline"], "subcategories": [{"id": "north", "name": "North"}]}
    body = {"presets": [{"id": lands.pop("_id"), "draft": lands}]}
    assert client.put("/api/presets", json=body).status_code == 200
    assert client.post("/api/presets/lands/publish").status_code == 200
    pid = client.post("/api/projects", json={"title": "No presets"}).json()["projectId"]
    nodes = _nodes(client, pid)
    assert not any(n["id"].startswith("adm-lands") for n in nodes.values())


def test_places_settings_and_levels_read_what_they_can() -> None:
    assert MAP_LEVELS[0] == "dimensional" and len(MAP_LEVELS) == 10
    place = PlotNode(id="p", kind="place", order=0, title="Here", mapId="m", element="custom", characterId="x")
    assert (place.element, place.level, place.mapId, place.characterId) == ("setting", "local", "m", None)
    assert PlotNode(id="c", kind="category", order=0, title="C", level="local", mapId="m").level is None
    assert PlotNode(id="el-setting", kind="element", order=0, title="Setting", element="setting", mapId="m").mapId == "m"
    assert PlotNode(id="el-theme", kind="element", order=0, title="Theme", element="theme", mapId="m").mapId is None
    settings = ProjectSettings(settingLevels=["local", "dimensional", "nowhere", "local"], settingLevelHues={"local": 75, "bogus": 3, "regional": 999})
    assert (settings.settingLevels, settings.settingLevelHues) == (["dimensional", "local"], {"local": 75})
    assert ProjectSettings(settingLevels=[]).settingLevels == list(MAP_LEVELS)


def test_a_map_saved_by_an_editor_that_does_not_know_places_keeps_their_outlines_and_where_it_is(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Old saves"}).json()["projectId"]
    world = client.post(f"/api/projects/{pid}/maps", json={"title": "Aster", "level": "planetary"}).json()
    stale = client.get(f"/api/projects/{pid}/maps/{world['id']}").json()
    town = client.post(f"/api/projects/{pid}/maps", json={"title": "Brenford", "level": "local", "parentId": world["id"]}).json()
    nodes = _nodes(client, pid)
    # The editor saves the map as it had it: from before the town's outline and the element's map.
    saved = client.put(f"/api/projects/{pid}/maps/{world['id']}", json={**stale, "parentId": None, "title": "Aster, drawn"}).json()
    assert saved["parentId"] == nodes["el-setting"]["mapId"] and saved["title"] == "Aster, drawn"
    assert [s["outlineOf"] for s in saved["shapes"] if s.get("outlineOf")] == [town["id"]]
    # A shape cannot be made an outline by a save.
    drawn = {"id": "sh_new", "layerId": "shapes", "type": "region", "name": "", "outlineOf": world["id"],
             "points": [{"x": 1, "y": 1}, {"x": 4, "y": 1}, {"x": 4, "y": 4}]}
    saved = client.put(f"/api/projects/{pid}/maps/{world['id']}", json={**saved, "shapes": [*saved["shapes"], drawn]}).json()
    assert next(s for s in saved["shapes"] if s["id"] == "sh_new")["outlineOf"] is None


def test_a_projects_setting_levels_and_their_hues_are_saved_as_they_read(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Levels"}).json()["projectId"]
    index = client.patch(f"/api/projects/{pid}", json={"settingLevels": ["local", "planetary", "elsewhere"], "settingLevelHues": {"local": 60, "x": 1}}).json()
    assert (index["settings"]["settingLevels"], index["settings"]["settingLevelHues"]) == (["planetary", "local"], {"local": 60})


def test_a_new_outline_takes_a_spot_no_other_outline_covers(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Spots"}).json()["projectId"]
    world = client.post(f"/api/projects/{pid}/maps", json={"title": "Aster", "level": "planetary", "width": 60, "height": 30}).json()
    for title in ("One", "Two", "Three"):
        client.post(f"/api/projects/{pid}/maps", json={"title": title, "level": "national", "parentId": world["id"]})
    client.get(f"/api/projects/{pid}/plot")
    shapes = [s for s in client.get(f"/api/projects/{pid}/maps/{world['id']}").json()["shapes"] if s.get("outlineOf")]
    boxes = [(min(p["x"] for p in s["points"]), min(p["y"] for p in s["points"]), max(p["x"] for p in s["points"]), max(p["y"] for p in s["points"])) for s in shapes]
    assert len(boxes) == 3
    assert all(a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1] for i, a in enumerate(boxes) for b in boxes[i + 1:])


def test_a_map_is_no_larger_than_the_map_it_is_inside(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Sizes"}).json()["projectId"]
    small = client.post(f"/api/projects/{pid}/maps", json={"title": "Kesh", "level": "continental", "width": 40, "height": 30}).json()
    # Made inside it: held to its 40 squares, the shape kept.
    town = client.post(f"/api/projects/{pid}/maps", json={"title": "Brenford", "level": "local", "width": 400, "height": 300, "parentId": small["id"]}).json()
    assert (town["width"], town["height"]) == (40, 30)
    # Made larger by a save: refused past the map above; a map that was larger before keeps its size.
    doc = client.get(f"/api/projects/{pid}/maps/{town['id']}").json()
    assert client.put(f"/api/projects/{pid}/maps/{town['id']}", json={**doc, "width": 60}).status_code == 422
    assert client.put(f"/api/projects/{pid}/maps/{town['id']}", json={**doc, "width": 20}).status_code == 200
    # A place made in the tree under a small place's map gets a map held to it; the Setting element's map is the largest there is.
    plot = client.get(f"/api/projects/{pid}/plot").json()
    plot["nodes"].append({"id": "inn", "kind": "place", "parentId": f"pm-{small['id']}", "order": 9, "title": "The inn", "level": "architectural"})
    nodes = {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json=plot).json()["nodes"]}
    inn = client.get(f"/api/projects/{pid}/maps/{nodes['inn']['mapId']}").json()
    assert max(inn["width"], inn["height"]) <= 40
    element = client.get(f"/api/projects/{pid}/maps/{nodes['el-setting']['mapId']}").json()
    assert (element["width"], element["height"]) == (2400, 2400)


def test_the_outlines_of_every_map_at_a_glance(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Outlines"}).json()["projectId"]
    kesh = client.post(f"/api/projects/{pid}/maps", json={"title": "Kesh", "level": "continental", "width": 80, "height": 60}).json()
    vale = client.post(f"/api/projects/{pid}/maps", json={"title": "Tarrow Vale", "level": "regional", "parentId": kesh["id"]}).json()
    client.post(f"/api/projects/{pid}/maps", json={"title": "Ground", "level": "architectural", "parentId": vale["id"], "floor": {"order": 0, "name": ""}})
    client.get(f"/api/projects/{pid}/plot")
    rows = {r["mapId"]: r for r in client.get(f"/api/projects/{pid}/maps/outlines/all").json()}
    # Each map once (not its floors), with its size and level, and the outline of each place on it: the vale's on Kesh.
    assert kesh["id"] in rows and vale["id"] in rows
    assert all(r["level"] != "architectural" for r in rows.values())
    assert (rows[kesh["id"]]["width"], rows[kesh["id"]]["level"]) == (80, "continental")
    [outline] = rows[kesh["id"]]["outlines"]
    assert outline["mapId"] == vale["id"] and outline["type"] == "region" and len(outline["points"]) >= 3
    assert rows[vale["id"]]["outlines"] == []


def test_a_drawn_shape_is_made_a_place(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Drawn"}).json()["projectId"]
    kesh = client.post(f"/api/projects/{pid}/maps", json={"title": "Kesh", "level": "continental", "width": 80, "height": 60}).json()
    doc = client.get(f"/api/projects/{pid}/maps/{kesh['id']}").json()
    doc["shapes"] = [
        _region("sh_marsh", "", points=[{"x": 10, "y": 10}, {"x": 30, "y": 10}, {"x": 30, "y": 25}, {"x": 10, "y": 25}]),
        {"id": "sh_road", "layerId": "shapes", "type": "line", "points": [{"x": 1, "y": 1}, {"x": 9, "y": 9}]},
    ]
    assert client.put(f"/api/projects/{pid}/maps/{kesh['id']}", json=doc).status_code == 200
    made = client.post(f"/api/projects/{pid}/maps/{kesh['id']}/shapes/sh_marsh/place", json={"title": "The Fen"})
    assert made.status_code == 201, made.text
    place_id, map_id = made.json()["placeId"], made.json()["mapId"]
    # The place comes back as the plot holds it, for the Writer to take in.
    assert made.json()["place"]["id"] == place_id and made.json()["place"]["mapId"] == map_id
    # The place is in the tree under Kesh's place, at the level below, with a map inside Kesh no larger than it; the shape is its outline.
    nodes = {n["id"]: n for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"]}
    kesh_place = next(n for n in nodes.values() if n.get("mapId") == kesh["id"])
    assert nodes[place_id]["parentId"] == kesh_place["id"]
    assert (nodes[place_id]["title"], nodes[place_id]["level"]) == ("The Fen", "national")
    child = client.get(f"/api/projects/{pid}/maps/{map_id}").json()
    assert child["parentId"] == kesh["id"] and max(child["width"], child["height"]) <= 80
    shapes = {s["id"]: s for s in client.get(f"/api/projects/{pid}/maps/{kesh['id']}").json()["shapes"]}
    assert shapes["sh_marsh"]["outlineOf"] == map_id and shapes["sh_marsh"]["name"] == "The Fen"
    assert sum(1 for s in shapes.values() if s.get("outlineOf") == map_id) == 1
    # Twice, a line, an unknown shape: refused.
    assert client.post(f"/api/projects/{pid}/maps/{kesh['id']}/shapes/sh_marsh/place", json={}).status_code == 422
    assert client.post(f"/api/projects/{pid}/maps/{kesh['id']}/shapes/sh_road/place", json={}).status_code == 422
    assert client.post(f"/api/projects/{pid}/maps/{kesh['id']}/shapes/sh_none/place", json={}).status_code == 404


def test_welds_and_mirrors_are_kept_and_repaired(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Welds"}).json()["projectId"]
    m = client.post(f"/api/projects/{pid}/maps", json={"title": "Kesh", "level": "continental", "width": 40, "height": 30}).json()
    doc = client.get(f"/api/projects/{pid}/maps/{m['id']}").json()
    a = _region("sh_a", "", points=[{"x": 2, "y": 2}, {"x": 9, "y": 2, "weld": "w1"}, {"x": 9, "y": 8, "weld": "w2"}, {"x": 2, "y": 8, "weld": "w9"}])
    b = _region("sh_b", "", points=[{"x": 9, "y": 2, "weld": "w1"}, {"x": 15, "y": 2}, {"x": 15, "y": 8}, {"x": 9, "y": 8, "weld": "w2"}],
                mirror={"x": 99, "y": 5, "angle": 270})
    doc["shapes"] = [a, b]
    saved = client.put(f"/api/projects/{pid}/maps/{m['id']}", json=doc).json()
    shapes = {s["id"]: s for s in saved["shapes"]}
    # A weld two points hold is kept; one only one point holds is let go (and an unwelded point has no `weld` at all).
    assert [p.get("weld") for p in shapes["sh_a"]["points"]] == [None, "w1", "w2", None]
    assert "weld" not in shapes["sh_a"]["points"][0]
    # The line of symmetry is held to the map, its angle kept 0 up to 180.
    assert shapes["sh_b"]["mirror"] == {"x": 40.0, "y": 5.0, "angle": 90.0}
    assert shapes["sh_a"]["mirror"] is None


def test_a_place_map_is_pinned_where_its_outline_is(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Frames"}).json()["projectId"]
    kesh = client.post(f"/api/projects/{pid}/maps", json={"title": "Kesh", "level": "continental", "width": 80, "height": 60}).json()
    doc = client.get(f"/api/projects/{pid}/maps/{kesh['id']}").json()
    doc["shapes"] = [_region("sh_fen", "", points=[{"x": 10, "y": 10}, {"x": 30, "y": 10}, {"x": 30, "y": 20}, {"x": 10, "y": 20}])]
    client.put(f"/api/projects/{pid}/maps/{kesh['id']}", json=doc)
    made = client.post(f"/api/projects/{pid}/maps/{kesh['id']}/shapes/sh_fen/place", json={"title": "The Fen", "level": "local"}).json()
    child = client.get(f"/api/projects/{pid}/maps/{made['mapId']}").json()
    # A 40 by 30 map (held to Kesh: 80 is its longer side; the local size 400 by 300 held to 80 is 80 by 60) fitted into the 20 by 10 outline, centred.
    frame = child["frame"]
    assert frame["parent"] == kesh["id"]
    k = min(20 / child["width"], 10 / child["height"])
    assert frame["scale"] == round(k, 6)
    assert frame["x"] == round(10 + (20 - child["width"] * k) / 2, 4) and frame["y"] == round(10 + (10 - child["height"] * k) / 2, 4)
    # Reshaping the outline does not move it; a save of the place's map does not either.
    kdoc = client.get(f"/api/projects/{pid}/maps/{kesh['id']}").json()
    for s in kdoc["shapes"]:
        if s["id"] == "sh_fen":
            s["points"][1]["x"] = 40
    client.put(f"/api/projects/{pid}/maps/{kesh['id']}", json=kdoc)
    client.get(f"/api/projects/{pid}/plot")
    assert client.put(f"/api/projects/{pid}/maps/{made['mapId']}", json={**child, "frame": None}).json()["frame"] == frame
    assert client.get(f"/api/projects/{pid}/maps/{made['mapId']}").json()["frame"] == frame
    rows = {r["mapId"]: r for r in client.get(f"/api/projects/{pid}/maps/outlines/all").json()}
    assert rows[made["mapId"]]["frame"] == frame


def test_canyons_bridges_and_refined_lines(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Lines"}).json()["projectId"]
    m = client.post(f"/api/projects/{pid}/maps", json={"title": "Vale", "level": "regional", "width": 40, "height": 30}).json()
    doc = client.get(f"/api/projects/{pid}/maps/{m['id']}").json()
    line = {"layerId": "shapes", "type": "line", "points": [{"x": 1, "y": 1}, {"x": 9, "y": 9}]}
    doc["shapes"] = [
        {**line, "id": "sh_gorge", "style": "canyon"}, {**line, "id": "sh_span", "style": "bridge", "refines": "sh_up_river"},
        _region("sh_area", "", refines="sh_x"),
    ]
    shapes = {s["id"]: s for s in client.put(f"/api/projects/{pid}/maps/{m['id']}", json=doc).json()["shapes"]}
    assert (shapes["sh_gorge"]["style"], shapes["sh_span"]["style"], shapes["sh_span"]["refines"]) == ("canyon", "bridge", "sh_up_river")
    # Only a line refines one from above.
    assert shapes["sh_area"]["refines"] is None


# ---- R0 FX3: from the world down (docs/requirements/characters-maps-items.md)


def test_a_new_project_starts_with_five_setting_levels_and_one_from_before_keeps_its_own(client: TestClient) -> None:
    assert NEW_PROJECT_SETTING_LEVELS == ("planetary", "regional", "local", "architectural", "interior")
    made = client.post("/api/projects", json={"title": "Fresh"}).json()
    assert made["settings"]["settingLevels"] == list(NEW_PROJECT_SETTING_LEVELS)
    # A project that says nothing of its levels (a file from before) reads as every one, as it did.
    assert ProjectSettings().settingLevels == list(MAP_LEVELS)


def test_a_place_set_at_another_level_starts_a_blank_map_over_and_keeps_a_drawn_one(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Levels by the node"}).json()["projectId"]
    plot = client.get(f"/api/projects/{pid}/plot").json()
    plot["nodes"].append({"id": "aster", "kind": "place", "parentId": None, "order": 0, "title": "Aster", "level": "planetary"})
    plot["nodes"].append({"id": "bren", "kind": "place", "parentId": "aster", "order": 0, "title": "Brenford", "level": "dimensional"})
    nodes = {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json=plot).json()["nodes"]}
    star = client.get(f"/api/projects/{pid}/maps/{nodes['bren']['mapId']}").json()
    assert (star["level"], star["unit"], star["base"]["biome"]) == ("dimensional", "ly", "space")

    # Nothing drawn on it yet: it starts over as a town's map, held to the world it is inside, and the place follows.
    town = client.put(f"/api/projects/{pid}/maps/{star['id']}/level", json={"level": "local"}).json()
    assert (town["id"], town["title"], town["level"], town["cellSize"], town["unit"], town["base"]["biome"]) == (star["id"], "Brenford", "local", 2, "m", "plain")
    assert (town["width"], town["height"]) == (400, 300) and town["parentId"] == nodes["aster"]["mapId"]
    assert town["frame"] is not None and town["frame"]["parent"] == nodes["aster"]["mapId"]
    after = {n["id"]: n for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"]}
    assert (after["bren"]["level"], after["bren"]["mapId"], after["bren"]["parentId"]) == ("local", star["id"], "aster")
    world = client.get(f"/api/projects/{pid}/maps/{nodes['aster']['mapId']}").json()
    assert [s["outlineOf"] for s in world["shapes"] if s.get("outlineOf")] == [star["id"]]
    # The same level again changes nothing.
    assert client.put(f"/api/projects/{pid}/maps/{star['id']}/level", json={"level": "local"}).json()["updatedAt"] == town["updatedAt"]

    # Something drawn on it: it keeps its size, its squares and its shapes, and only says it is of that level.
    drawn = {"id": "sh_mill", "layerId": "shapes", "type": "region", "name": "The mill", "points": [{"x": 1, "y": 1}, {"x": 4, "y": 1}, {"x": 4, "y": 4}]}
    client.put(f"/api/projects/{pid}/maps/{star['id']}", json={**town, "shapes": [drawn]})
    kept = client.put(f"/api/projects/{pid}/maps/{star['id']}/level", json={"level": "regional"}).json()
    assert (kept["level"], kept["width"], kept["height"], kept["cellSize"], kept["unit"]) == ("regional", 400, 300, 2, "m")
    assert [s["id"] for s in kept["shapes"]] == ["sh_mill"]
    assert {n["id"]: n for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"]}["bren"]["level"] == "regional"

    # A world with a place inside it is not blank (the place's outline is on it): it keeps its map too.
    before = client.get(f"/api/projects/{pid}/maps/{nodes['aster']['mapId']}").json()
    moved = client.put(f"/api/projects/{pid}/maps/{before['id']}/level", json={"level": "continental"}).json()
    assert (moved["level"], moved["width"], moved["height"], moved["unit"]) == ("continental", before["width"], before["height"], before["unit"])

    # A level that is none, and a floor: refused.
    assert client.put(f"/api/projects/{pid}/maps/{star['id']}/level", json={"level": "nowhere"}).status_code == 422
    floor = client.post(f"/api/projects/{pid}/maps", json={"title": "Ground", "level": "architectural", "parentId": star["id"], "floor": {"order": 0, "name": "Ground"}}).json()
    assert client.put(f"/api/projects/{pid}/maps/{floor['id']}/level", json={"level": "interior"}).status_code == 422
    assert client.put(f"/api/projects/{pid}/maps/map_none/level", json={"level": "local"}).status_code == 404
