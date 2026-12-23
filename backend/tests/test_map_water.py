"""Water and roads (Setting and Timeline ST7): rivers with their widths and stretches, lakes that fill a hollow to a level, roads with their surface
and what is at their crossings of rivers, and names on lines."""

from fastapi.testclient import TestClient

from app.storage.schema import MapShape


def _land(client: TestClient) -> tuple[str, dict]:
    pid = client.post("/api/projects", json={"title": "Vale"}).json()["projectId"]
    doc = client.post(f"/api/projects/{pid}/maps", json={"title": "Tarrow Vale", "level": "regional", "width": 40, "height": 30}).json()
    return pid, doc


def _line(**over) -> dict:
    return {"id": "shp_l", "layerId": "shapes", "type": "line", "points": [{"x": 2, "y": 2}, {"x": 20, "y": 10}, {"x": 38, "y": 28}], **over}


def _lake(**over) -> dict:
    ring = [{"x": 10, "y": 10}, {"x": 16, "y": 10}, {"x": 16, "y": 15}, {"x": 10, "y": 15}]
    return {"id": "shp_lake", "layerId": "terrain", "type": "biome", "biome": "freshwater", "points": ring, **over}


def test_a_river_keeps_its_widths_and_its_stretches_in_order(client: TestClient) -> None:
    pid, doc = _land(client)
    river = {
        "source": 0.2, "mouth": 999, "ribbon": True,
        "stretches": [
            {"id": "st_b", "start": 0.8, "end": 0.5, "pace": "rapids", "speed": 12},
            {"id": "st_a", "start": 0.1, "end": 0.1, "pace": "falls"},
            {"id": "st_c", "start": -2, "end": 0.3, "pace": "whirlpool", "speed": -5},
            {"id": "st_a", "start": 0.4, "end": 0.6},  # the same id again: dropped
            "a stretch",
        ],
    }
    doc["shapes"] = [_line(name="  The Tarrow  ", river=river)]
    shape = client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["shapes"][0]
    assert shape["name"] == "The Tarrow" and shape["mapIds"] == []
    assert shape["river"] == {
        "source": 0.2, "mouth": 60.0, "ribbon": True,
        "stretches": [
            {"id": "st_c", "start": 0.0, "end": 0.3, "pace": "steady", "speed": 0.0},
            {"id": "st_a", "start": 0.1, "end": 0.1, "pace": "falls"},
            {"id": "st_b", "start": 0.5, "end": 0.8, "pace": "rapids", "speed": 12.0},
        ],
    }


def test_a_plain_river_is_written_lean() -> None:
    shape = MapShape.model_validate(_line(river={"source": 0.1, "mouth": 0.4}))
    assert shape.model_dump()["river"] == {"source": 0.1, "mouth": 0.4}
    many = MapShape.model_validate(_line(river={"stretches": [{"id": f"s{i}", "start": i / 100} for i in range(40)]}))
    assert len(many.river.stretches) == 30


def test_only_a_line_that_is_not_a_route_is_a_river_or_a_road() -> None:
    region = MapShape.model_validate({**_line(type="region"), "river": {"source": 1}, "road": {"surface": "dirt"}})
    assert region.river is None and region.road is None
    route = MapShape.model_validate(_line(river={"source": 1}, route={"from": "a", "to": "b"}))
    assert route.river is None
    both = MapShape.model_validate(_line(river={"source": 1}, road={"surface": "dirt"}))
    assert both.river is not None and both.road is None
    assert MapShape.model_validate(_line(river="wide")).river is None


def test_a_road_keeps_its_surface_and_only_the_crossings_that_are_not_bridges(client: TestClient) -> None:
    pid, doc = _land(client)
    crossings = [
        {"river": "shp_r", "n": 0, "kind": "ford"},
        {"river": "shp_r", "n": 1, "kind": "bridge"},  # a bridge is what is there anyway: dropped
        {"river": "shp_r", "n": 0, "kind": "ferry"},  # the same crossing again: dropped
        {"river": "up:shp_big", "n": 2.6, "kind": "ferry"},
        {"river": "shp_r", "n": 3, "kind": "tunnel"},  # not a kind: a bridge, dropped
        {"n": 4, "kind": "none"},  # no river: dropped
    ]
    doc["shapes"] = [_line(style="road", road={"surface": "cobbled", "crossings": crossings}), _line(id="shp_t", style="dotted", road={"surface": "tarmac"})]
    shapes = {s["id"]: s for s in client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["shapes"]}
    assert shapes["shp_l"]["road"] == {"surface": "cobbled", "crossings": [{"river": "shp_r", "n": 0, "kind": "ford"}, {"river": "up:shp_big", "n": 3, "kind": "ferry"}]}
    assert shapes["shp_t"]["road"] == {"surface": "paved"}


def test_a_lake_keeps_its_level_and_the_point_it_was_filled_from(client: TestClient) -> None:
    pid, doc = _land(client)
    doc["shapes"] = [
        _lake(name="The Mere", lake={"level": 92.5, "x": 12, "y": 12}),
        _lake(id="shp_sea", lake={"level": 1e9, "x": "here"}),
        {**_line(id="shp_x"), "lake": {"level": 3}},  # a line holds no water
    ]
    shapes = {s["id"]: s for s in client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()["shapes"]}
    assert shapes["shp_lake"]["lake"] == {"level": 92.5, "x": 12.0, "y": 12.0} and shapes["shp_lake"]["name"] == "The Mere"
    assert shapes["shp_sea"]["lake"] == {"level": 100000.0, "x": 0.0, "y": 0.0}
    assert shapes["shp_x"]["lake"] is None


def test_a_named_line_is_no_place_and_opens_no_map(client: TestClient) -> None:
    pid, doc = _land(client)
    doc["shapes"] = [_line(name="The King's Road", style="road", mapIds=["map_x"])]
    saved = client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()
    assert saved["shapes"][0]["name"] == "The King's Road" and saved["shapes"][0]["mapIds"] == []
    # It is not made into a place of Setting, nor given a map of its own.
    titles = [m["title"] for m in client.get(f"/api/projects/{pid}/maps").json()]
    assert "The King's Road" not in titles
