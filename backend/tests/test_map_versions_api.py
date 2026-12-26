from fastapi.testclient import TestClient

from app.storage.schema import MAP_MAX_STOPS, PROJECT_FILE_VERSION, MapDoc, MapJourney


def _project(client: TestClient) -> str:
    return client.post("/api/projects", json={"title": "Versions"}).json()["projectId"]


def _map(client: TestClient, pid: str, **body) -> dict:
    resp = client.post(f"/api/projects/{pid}/maps", json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()


def _with_place(client: TestClient, pid: str, doc: dict) -> dict:
    layer = next(x["id"] for x in doc["layers"] if x["kind"] == "symbols")
    doc["symbols"] = [{"id": "port", "layerId": layer, "kind": "town", "x": 3, "y": 3, "name": "Port Veyra"}]
    return client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()


# ---- journeys are repaired, never refused ----

def test_a_journey_keeps_its_good_stops_and_drops_the_rest() -> None:
    doc = MapDoc.model_validate({"id": "m", "journeys": [
        {"id": "j1", "characterId": "chr_a", "color": "red", "stops": [
            {"id": "s1", "x": 3, "y": 4, "at": " c1 ", "note": "Arrives"}, {"id": "s1", "x": 9}, {"id": "s2", "x": "far", "y": float("inf")}, "junk", {"x": 1},
        ]},
        {"id": "j1", "characterId": "chr_b"}, {"id": "j2"}, "nonsense",
    ]})
    assert [j.id for j in doc.journeys] == ["j1"]
    journey = doc.journeys[0]
    assert journey.color is None and [s.id for s in journey.stops] == ["s1", "s2"]
    assert (journey.stops[0].x, journey.stops[0].y, journey.stops[0].at) == (3.0, 4.0, "c1")
    assert (journey.stops[1].x, journey.stops[1].y) == (0.0, 0.0)


def test_there_are_at_most_so_many_stops_on_a_journey() -> None:
    journey = MapJourney.model_validate({"id": "j", "characterId": "c", "stops": [{"id": f"s{i}", "x": i} for i in range(MAP_MAX_STOPS + 30)]})
    assert len(journey.stops) == MAP_MAX_STOPS


def test_journeys_are_saved_with_the_map(client: TestClient) -> None:
    pid = _project(client)
    doc = _map(client, pid, title="World")
    doc["journeys"] = [{"id": "j1", "characterId": "chr_a", "color": "#aa3355", "stops": [{"id": "s1", "x": 2, "y": 2, "at": "c1", "note": "Leaves"}]}]
    saved = client.put(f"/api/projects/{pid}/maps/{doc['id']}", json=doc).json()
    assert saved["journeys"][0]["stops"][0]["note"] == "Leaves"
    assert client.get(f"/api/projects/{pid}/maps/{doc['id']}").json()["journeys"][0]["color"] == "#aa3355"


# ---- versions are folded into shape changes (ST10) ----

def _shape(sid: str, x: float, name: str = "") -> dict:
    return {"id": sid, "type": "region", "layerId": "lyr_shapes", "name": name, "points": [{"x": x, "y": 0}, {"x": x + 2, "y": 0}, {"x": x + 2, "y": 2}]}


def test_versions_become_changes_of_the_first_maps_shapes_in_the_order_of_the_story() -> None:
    from app.storage.map_versions import fold_versions

    layers = [{"id": "lyr_shapes", "kind": "shapes", "name": "Shapes"}]

    base = MapDoc.model_validate({"id": "b", "layers": layers, "shapes": [_shape("keep", 0), _shape("burn", 4), _shape("move", 8)]})
    later = MapDoc.model_validate({"id": "v2", "layers": layers, "versionOf": "b", "appliesFrom": "c7", "title": "Later", "shapes": [_shape("keep", 0), _shape("move", 9), _shape("new", 20)]})
    sooner = MapDoc.model_validate({"id": "v1", "layers": layers, "versionOf": "b", "appliesFrom": "c3", "title": "Sooner", "shapes": [_shape("keep", 0), _shape("move", 8)]})
    lost = MapDoc.model_validate({"id": "v0", "layers": layers, "versionOf": "b", "title": "Nowhere", "shapes": []})
    opener = MapDoc.model_validate({"id": "o", "layers": layers, "shapes": [{**_shape("door", 0, "Door"), "mapIds": ["v1", "b"]}]})
    maps = {m.id: m for m in (base, later, sooner, lost, opener)}
    changed, removed = fold_versions(maps, {"c3": 3, "c7": 7})
    assert removed == {"v0", "v1", "v2"} and set(maps) == {"b", "o"} and changed == {"b", "o"}
    shapes = {s.id: s for s in maps["b"].shapes}
    hist = {sid: [(c.at, c.state) for c in s.history] for sid, s in shapes.items()}
    # burn is gone at c3 (Sooner lacks it); move is changed at c7 (Later moved it); new is built at c7; keep never changed.
    assert hist == {"keep": [], "burn": [("c3", "gone")], "move": [("c7", "changed")], "new": [("c7", "built")]}
    assert shapes["move"].history[0].points[0].x == 9
    assert "Sooner, Later" in maps["b"].notice and maps["o"].shapes[0].mapIds == ["b"]


def test_a_file_from_before_has_its_versions_folded_and_is_kept_as_it_was(client: TestClient, storage_root) -> None:
    import json

    pid = _project(client)
    base = _map(client, pid, title="Veyra")
    base["shapes"] = [{**_shape("hall", 0, "Hall"), "layerId": next(x["id"] for x in base["layers"] if x["kind"] == "shapes")}]
    client.put(f"/api/projects/{pid}/maps/{base['id']}", json=base)
    path = storage_root / pid / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 16
    raw["outline"]["nodes"] = [{"id": "c1", "kind": "chapter", "parentId": None, "order": 0, "title": "One"}]
    version = json.loads(json.dumps(raw["maps"][base["id"]]))
    version.update({"id": "map_old", "versionOf": base["id"], "appliesFrom": "c1", "title": "After", "shapes": []})
    raw["maps"]["map_old"] = version
    path.write_text(json.dumps(raw), encoding="utf-8")
    got = client.get(f"/api/projects/{pid}/maps/{base['id']}").json()
    hall = next(s for s in got["shapes"] if s["id"] == "hall")
    assert [(c["at"], c["state"]) for c in hall["history"]] == [("c1", "gone")] and "After" in got["notice"]
    kept = json.loads(path.read_text(encoding="utf-8"))
    assert "map_old" not in kept["maps"] and kept["schemaVersion"] == PROJECT_FILE_VERSION
    assert (path.parent / "project.json.v16.bak").exists()


def test_a_places_span_is_its_outlines_built_and_gone_and_a_map_save_keeps_them(client: TestClient) -> None:
    pid = _project(client)
    plot = client.get(f"/api/projects/{pid}/plot").json()
    when = lambda y: {"system": "standard", "values": {"year": y, "month": 0, "day": 1}}  # noqa: E731
    plot["nodes"].append({"id": "vale", "kind": "place", "parentId": None, "order": 0, "title": "Tarrow Vale", "body": "", "level": "regional",
                          "customFieldDefs": [], "customFieldValues": {}, "keywords": [], "span": {"start": when(1840), "end": when(1901)}})
    saved = client.put(f"/api/projects/{pid}/plot", json={"nodes": plot["nodes"]})
    assert saved.status_code == 200, saved.text
    vale = next(n for n in saved.json()["nodes"] if n["id"] == "vale")
    holder = next(m for m in client.get(f"/api/projects/{pid}/maps").json() if m["id"] != vale["mapId"])
    doc = client.get(f"/api/projects/{pid}/maps/{holder['id']}").json()
    outline = next(s for s in doc["shapes"] if s.get("outlineOf") == vale["mapId"])
    assert [(c["id"], c["state"], c["time"]["values"]["year"]) for c in outline["history"]] == [("span-start", "built", 1840), ("span-end", "gone", 1901)]
    # A save cannot move the span (it is changed through the place), but keeps a note given to it; a span change on another shape goes.
    outline["history"][0]["time"] = when(1700)
    outline["history"][0]["note"] = "Founded by the salt guild"
    doc["shapes"].append({**_shape("other", 30), "layerId": outline["layerId"], "history": [{"id": "span-end", "state": "gone", "time": when(1)}]})
    back = client.put(f"/api/projects/{pid}/maps/{holder['id']}", json=doc).json()
    again = next(s for s in back["shapes"] if s.get("outlineOf") == vale["mapId"])
    assert again["history"][0]["time"]["values"]["year"] == 1840 and again["history"][0]["note"] == "Founded by the salt guild"
    assert next(s for s in back["shapes"] if s["id"] == "other")["history"] == []
