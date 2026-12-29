"""The admin's plot elements in every project (SL4): an element preset, once published, stands locked in each project's plot. And the
elements as nodes (PE1): every project's plot has an element node for each of the seven."""

from fastapi.testclient import TestClient

from app.storage import plot_elements
from app.storage.schema import PlotNode, PresetCatalog

CAST = {
    "name": "Main cast",
    "description": "The characters the story follows most closely.",
    "element": "character",
    "writerAdds": ["cluster", "plotline"],
    "fields": [{"name": "Role", "kind": "dropdown", "options": ["Protagonist", "Antagonist"]}, "Want"],
    "subcategories": [{"id": "leads", "name": "Leads", "clusters": [{"id": "house", "name": "The household"}]}],
}
ROMANCE = {"name": "Romance", "description": "A preset for Custom."}


def _publish(client: TestClient, drafts: list[dict]) -> None:
    body = {"presets": [{"id": d.pop("_id"), "draft": d} for d in drafts]}
    assert client.put("/api/presets", json=body).status_code == 200
    for p in body["presets"]:
        assert client.post(f"/api/presets/{p['id']}/publish").status_code == 200


def _plot(client: TestClient, pid: str) -> dict[str, dict]:
    return {n["id"]: n for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"]}


def test_a_published_element_preset_stands_locked_in_every_project_and_is_not_offered_as_a_preset(client: TestClient) -> None:
    _publish(client, [{"_id": "cast", **CAST}, {"_id": "romance", **ROMANCE}])
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    nodes = _plot(client, pid)
    cat, sub, cluster = nodes["adm-cast"], nodes["adm-cast-leads"], nodes["adm-cast-house"]
    assert (cat["kind"], cat["element"], cat["locked"], cat["writerAdds"]) == ("category", "character", True, ["cluster", "plotline"])
    assert cat["title"] == "Main cast" and cat["body"].startswith("The characters")
    assert [(f["id"], f["name"], f.get("kind")) for f in cat["customFieldDefs"]] == [("adm-cast-f-role", "Role", "dropdown"), ("adm-cast-f-want", "Want", None)]
    assert [o["id"] for o in cat["customFieldDefs"][0]["options"]] == ["adm-cast-f-role-o-protagonist", "adm-cast-f-role-o-antagonist"]
    assert (sub["parentId"], sub["locked"], sub["element"]) == ("adm-cast", True, None)
    assert cluster["parentId"] == "adm-cast-leads"
    assert not any(n["title"] == "Romance" for n in nodes.values())  # a Custom preset is only offered
    offered = [p["content"]["name"] for p in client.get("/api/presets/published").json()["presets"]]
    assert offered == ["Romance"]


def test_the_admins_words_come_back_after_a_save_and_the_writers_plotlines_and_colour_stay(client: TestClient) -> None:
    _publish(client, [{"_id": "cast", **CAST}])
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    tree = client.get(f"/api/projects/{pid}/plot").json()
    for n in tree["nodes"]:
        if n["id"] == "adm-cast":
            n["title"], n["hue"] = "Renamed by the writer", 120
    tree["nodes"].append({"id": "wren", "kind": "plotline", "parentId": "adm-cast", "order": 0, "title": "Wren Ashby"})
    saved = {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json=tree).json()["nodes"]}
    assert saved["adm-cast"]["title"] == "Main cast"
    assert saved["adm-cast"]["hue"] == 120
    assert saved["wren"]["parentId"] == "adm-cast" and not saved["wren"]["locked"]


def test_a_new_version_is_brought_in_and_an_unpublished_one_leaves_only_what_the_writer_built_on(client: TestClient) -> None:
    _publish(client, [{"_id": "cast", **CAST}])
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    tree = client.get(f"/api/projects/{pid}/plot").json()
    tree["nodes"].append({"id": "wren", "kind": "plotline", "parentId": "adm-cast", "order": 0, "title": "Wren Ashby"})
    client.put(f"/api/projects/{pid}/plot", json=tree)

    _publish(client, [{"_id": "cast", **{**CAST, "description": "Who the story follows."}}])
    assert _plot(client, pid)["adm-cast"]["body"] == "Who the story follows."

    assert client.post("/api/presets/cast/unpublish").status_code == 200
    nodes = _plot(client, pid)
    assert nodes["adm-cast"]["locked"] is False  # the writer's plotline is under it: it stays, theirs now
    assert "adm-cast-leads" not in nodes and "adm-cast-house" not in nodes  # nothing of the writer's under these
    assert nodes["wren"]["parentId"] == "adm-cast"


def test_the_sync_changes_nothing_the_second_time_and_names_are_unique_within_an_element() -> None:
    catalog = PresetCatalog.model_validate({"presets": [{"id": "cast", "draft": CAST, "published": {"version": 1, "content": CAST}, "nextVersion": 2}]})
    desired = plot_elements.admin_nodes(catalog)
    once, changed = plot_elements.sync([PlotNode(id="mine", kind="category", order=0, title="Mine")], desired)
    assert changed and [n.id for n in once] == ["mine", "adm-cast", "adm-cast-leads", "adm-cast-house"]
    twice, changed_again = plot_elements.sync(once, desired)
    assert not changed_again and twice == once


def test_a_preset_for_custom_and_an_elements_category_may_share_a_name(client: TestClient) -> None:
    body = {"presets": [{"id": "a", "draft": {"name": "Main cast"}}, {"id": "b", "draft": {"name": "Main cast", "element": "character"}}]}
    assert client.put("/api/presets", json=body).status_code == 200
    body["presets"].append({"id": "c", "draft": {"name": "main cast", "element": "character"}})
    assert client.put("/api/presets", json=body).status_code == 422


def test_every_character_is_a_plotline_of_character_titled_with_its_name(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Cast"}).json()["projectId"]
    wren = client.post(f"/api/projects/{pid}/characters", json={"name": "Wren Ashby"}).json()
    nodes = _plot(client, pid)
    home = nodes["sys-character"]
    assert (home["kind"], home["element"], home["title"], home["locked"]) == ("category", "character", "Characters", True)
    line = next(n for n in nodes.values() if n.get("characterId") == wren["id"])
    assert (line["kind"], line["parentId"], line["title"]) == ("plotline", "sys-character", "Wren Ashby")

    # renamed, the plotline follows; the writer's title for it does not stick
    client.put(f"/api/projects/{pid}/characters/{wren['id']}", json={**wren, "name": "Wren Vane"})
    assert _plot(client, pid)[line["id"]]["title"] == "Wren Vane"
    tree = client.get(f"/api/projects/{pid}/plot").json()
    for n in tree["nodes"]:
        if n["id"] == line["id"]:
            n["title"] = "Someone else"
    assert {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json=tree).json()["nodes"]}[line["id"]]["title"] == "Wren Vane"


def test_a_characters_plotline_goes_down_the_admins_character_category_and_goes_when_the_character_does(client: TestClient) -> None:
    _publish(client, [{"_id": "cast", **CAST}])
    pid = client.post("/api/projects", json={"title": "Cast"}).json()["projectId"]
    tom = client.post(f"/api/projects/{pid}/characters", json={"name": "Tom"}).json()
    mara = client.post(f"/api/projects/{pid}/characters", json={"name": "Mara"}).json()
    nodes = _plot(client, pid)
    assert "sys-character" not in nodes
    tom_line = next(n for n in nodes.values() if n.get("characterId") == tom["id"])
    mara_line = next(n for n in nodes.values() if n.get("characterId") == mara["id"])
    # The first open spot: the category, its first subcategory, then its first cluster.
    assert tom_line["parentId"] == "adm-cast-house"
    # Mara's plotline holds a plotpoint; Tom's holds nothing
    tree = client.get(f"/api/projects/{pid}/plot").json()
    tree["nodes"].append({"id": "pp1", "kind": "plotpoint", "parentId": mara_line["id"], "order": 0, "title": "Leaves"})
    client.put(f"/api/projects/{pid}/plot", json=tree)
    client.delete(f"/api/projects/{pid}/characters/{tom['id']}")
    client.delete(f"/api/projects/{pid}/characters/{mara['id']}")
    nodes = _plot(client, pid)
    assert tom_line["id"] not in nodes
    assert nodes[mara_line["id"]]["characterId"] is None and nodes["pp1"]["parentId"] == mara_line["id"]


def test_a_new_things_plotline_stops_where_the_levels_take_no_plotlines() -> None:
    def node(id: str, kind: str, parent: str | None, order: int = 0, **more) -> PlotNode:
        return PlotNode(id=id, kind=kind, parentId=parent, order=order, title=id, **more)

    nodes = [
        node("mine", "category", None, 0, element="character"),
        node("adm-cast", "category", None, 1, element="character", locked=True, writerAdds=["plotline"]),
        node("adm-cast-b", "subcategory", "adm-cast", 1, locked=True, writerAdds=["plotline"]),
        node("adm-cast-a", "subcategory", "adm-cast", 0, locked=True, writerAdds=["plotline"]),
        node("adm-cast-a-1", "cluster", "adm-cast-a", 0, locked=True, writerAdds=["plotline"]),
    ]
    assert plot_elements._home(nodes, "character", "sys-character") == "adm-cast-a-1"
    # Clusters only, for writers: the plotline stays on the subcategory.
    closed = [n.model_copy(update={"writerAdds": ["cluster"]}) if n.kind == "cluster" else n for n in nodes]
    assert plot_elements._home(closed, "character", "sys-character") == "adm-cast-a"
    # The writer's own category, when the admin has none.
    assert plot_elements._home(nodes[:1], "character", "sys-character") == "mine"
    assert plot_elements._home([], "character", "sys-character") is None


def test_the_sync_of_the_cast_is_steady() -> None:
    from app.storage.schema import CharacterDoc

    cast = [CharacterDoc(id="c1", name="Wren", order=0), CharacterDoc(id="c2", name="", order=1)]
    once, changed = plot_elements.sync_characters([], cast)
    assert changed and [n.title for n in once] == ["Characters", "Wren", "Unnamed character"]
    twice, again = plot_elements.sync_characters(once, cast)
    assert not again and twice == once


def test_every_item_is_a_plotline_of_items(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Things"}).json()["projectId"]
    ledger = client.post(f"/api/projects/{pid}/items", json={"name": "The orchard ledger"}).json()
    nodes = _plot(client, pid)
    assert (nodes["sys-items"]["element"], nodes["sys-items"]["title"]) == ("items", "Items")
    line = next(n for n in nodes.values() if n.get("itemId") == ledger["id"])
    assert (line["parentId"], line["title"], line["characterId"]) == ("sys-items", "The orchard ledger", None)
    client.delete(f"/api/projects/{pid}/items/{ledger['id']}")
    assert line["id"] not in _plot(client, pid)


def test_every_map_of_its_own_is_a_place_of_setting(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Places"}).json()["projectId"]
    orchard = client.post(f"/api/projects/{pid}/maps", json={"title": "The Glass Orchard"}).json()
    inside = client.post(f"/api/projects/{pid}/maps", json={"title": "The east greenhouse", "parentId": orchard["id"], "level": "local"}).json()
    nodes = _plot(client, pid)
    # Setting is a tree of places (ST3): no "Places" category; a map inside another is a place inside the other's.
    assert "sys-setting" not in nodes
    places = sorted((n for n in nodes.values() if n["kind"] == "place"), key=lambda n: n["title"])
    top = f"pm-{orchard['id']}"
    assert [(n["id"], n["mapId"], n["title"], n["parentId"], n["level"], n["element"]) for n in places] == [
        (top, orchard["id"], "The Glass Orchard", None, "planetary", "setting"),
        (f"pm-{inside['id']}", inside["id"], "The east greenhouse", top, "local", "setting"),
    ]
    # The element has a map, one level above its top place, and the top place's map is inside it.
    element_map = client.get(f"/api/projects/{pid}/maps/{nodes['el-setting']['mapId']}").json()
    assert (element_map["level"], element_map["parentId"]) == ("galactic", None)
    assert client.get(f"/api/projects/{pid}/maps/{orchard['id']}").json()["parentId"] == element_map["id"]



ELEMENTS = ("character", "items", "setting", "timeline", "style", "conflict", "theme", "custom")
LABELS = ("Character", "Items", "Setting", "Timeline", "Style", "Conflict", "Theme", "Custom")


def test_every_plot_has_an_element_node_for_each_of_the_seven_in_their_order(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    nodes = [n for n in client.get(f"/api/projects/{pid}/plot").json()["nodes"] if n["kind"] == "element"]
    assert [(n["id"], n["title"], n["element"], n["parentId"], n["order"]) for n in nodes] == [
        (f"el-{e}", label, e, None, i) for i, (e, label) in enumerate(zip(ELEMENTS, LABELS))
    ]


def test_an_element_keeps_what_it_holds_but_never_its_own_name_colour_links_or_flag(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    tree = client.get(f"/api/projects/{pid}/plot").json()
    for n in tree["nodes"]:
        if n["id"] == "el-conflict":
            n.update(title="Renamed", hue=120, hueRange=60, links=["el-theme"], flag={"type": "review", "note": ""}, locked=True, body="What is at stake.",
                     keywords=["tension"], customFieldDefs=[{"id": "f-turns", "name": "Turning points", "setId": "s-acts"}],
                     customFieldSets=[{"id": "s-acts", "name": "Acts"}])
    # a value of the element's own field: a plotpoint under it, which every plotline under Conflict references
    tree["nodes"].append({"id": "v1", "kind": "plotpoint", "parentId": "el-conflict", "order": 0, "title": "The frost-tithe falls due", "fieldId": "f-turns"})
    # a stray element node, and a second Theme, go
    tree["nodes"] += [{"id": "el-weather", "kind": "element", "parentId": None, "order": 9, "title": "Weather"},
                      {"id": "el-theme", "kind": "element", "parentId": None, "order": 5, "title": "Theme again"}]
    saved = client.put(f"/api/projects/{pid}/plot", json=tree).json()["nodes"]
    by_id = {n["id"]: n for n in saved}
    el = by_id["el-conflict"]
    assert (el["title"], el["hue"], el["hueRange"], el["links"], el["flag"], el["locked"]) == ("Conflict", None, None, [], None, False)
    assert (el["body"], el["keywords"], [f["name"] for f in el["customFieldDefs"]], [s["name"] for s in el["customFieldSets"]]) == (
        "What is at stake.", ["tension"], ["Turning points"], ["Acts"])
    assert by_id["v1"]["parentId"] == "el-conflict" and by_id["v1"]["fieldId"] == "f-turns"
    assert "el-weather" not in by_id
    assert [n["title"] for n in saved if n["id"] == "el-theme"] == ["Theme"]


def test_the_sync_of_the_element_nodes_is_steady_and_mends_a_wrong_kind() -> None:
    nodes, changed = plot_elements.sync_element_nodes([])
    assert changed and [n.id for n in nodes] == [f"el-{e}" for e in ELEMENTS]
    again, changed = plot_elements.sync_element_nodes(nodes)
    assert not changed and again == nodes
    odd = [PlotNode(id="el-items", kind="category", parentId=None, order=3, title="Stuff")]
    mended, changed = plot_elements.sync_element_nodes(odd)
    assert changed and [(n.kind, n.title, n.element, n.order) for n in mended if n.id == "el-items"] == [("element", "Items", "items", 1)]



# --------------------------------------------------------------------------- the admin's element (PE3)

CHARACTER_CARD = {
    "description": "Everyone the story follows.",
    "keywords": ["cast", "people"],
    "fields": [{"name": "Rank", "kind": "dropdown", "options": ["Protagonist", "Foil"]}, "Want"],
    "fieldsets": [{"name": "Tongue", "fields": ["Speech"]}],
}


def _card_fields(el: dict) -> list[dict]:
    """The Character element's fields without the app's own areas (R3: built in, first; tests/test_character_rules.py)."""
    from app.storage.character_areas import AREAS, field_id

    built_in = {field_id(a.id) for a in AREAS}
    return [f for f in el["customFieldDefs"] if f["id"] not in built_in]


def _card_sets(el: dict) -> list[dict]:
    from app.storage.character_areas import SETS, set_id

    built_in = {set_id(s) for s, _ in SETS}
    return [s for s in el["customFieldSets"] if s["id"] not in built_in]


def _publish_card(client: TestClient, element: str, card: dict) -> None:
    body = {"presets": [], "elements": [{"element": element, "draft": {"name": "", "subcategories": [], **card}}]}
    assert client.put("/api/presets", json=body).status_code == 200
    assert client.post(f"/api/presets/elements/{element}/publish").status_code == 200


def test_a_published_elements_card_stands_locked_in_every_projects_element_beside_the_writers_own(client: TestClient) -> None:
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    tree = client.get(f"/api/projects/{pid}/plot").json()
    for n in tree["nodes"]:
        if n["id"] == "el-character":
            n.update(body="The Ashbys first.", keywords=["the Ashbys"], customFieldDefs=[{"id": "f-debts", "name": "Debts owed"}])
    client.put(f"/api/projects/{pid}/plot", json=tree)

    _publish_card(client, "character", CHARACTER_CARD)
    el = _plot(client, pid)["el-character"]
    assert (el["adminBody"], el["adminKeywords"], el["body"], el["keywords"]) == (
        "Everyone the story follows.", ["cast", "people"], "The Ashbys first.", ["the Ashbys"])
    assert [(f["id"], f["name"], f["locked"], f["setId"]) for f in _card_fields(el)] == [
        ("el-character-f-rank", "Rank", True, None), ("el-character-f-want", "Want", True, None),
        ("el-character-f-speech", "Speech", True, "el-character-s-tongue"), ("f-debts", "Debts owed", False, None)]
    assert [o["label"] for o in _card_fields(el)[0]["options"]] == ["Protagonist", "Foil"]
    assert [(s["id"], s["name"], s["locked"]) for s in _card_sets(el)] == [("el-character-s-tongue", "Tongue", True)]
    # (R3) the app's own areas come before the card's, locked
    assert el["customFieldDefs"][0]["id"] == "el-character-f-build" and el["customFieldSets"][0]["id"] == "el-character-s-body"
    # another element, and a project made after, have only what is theirs
    assert _plot(client, pid)["el-theme"]["adminBody"] is None
    later = client.post("/api/projects", json={"title": "Later"}).json()["projectId"]
    assert _plot(client, later)["el-character"]["adminKeywords"] == ["cast", "people"]


def test_the_admins_parts_of_an_element_come_back_after_a_save_and_the_writers_stay(client: TestClient) -> None:
    _publish_card(client, "character", CHARACTER_CARD)
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    tree = client.get(f"/api/projects/{pid}/plot").json()
    for n in tree["nodes"]:
        if n["id"] == "el-character":
            n["adminBody"], n["adminKeywords"] = "Changed by the writer", []
            n["customFieldDefs"] = [{**f, "name": "Renamed"} for f in _card_fields(n)[1:]] + [{"id": "f-own", "name": "Mine", "locked": True}]
            n["customFieldSets"] = []
    saved = {n["id"]: n for n in client.put(f"/api/projects/{pid}/plot", json=tree).json()["nodes"]}
    el = saved["el-character"]
    assert (el["adminBody"], el["adminKeywords"]) == ("Everyone the story follows.", ["cast", "people"])
    # the admin's three are back as the admin has them; a field the writer marked locked (not one of the admin's, answered by nothing) goes
    assert [f["name"] for f in _card_fields(el)] == ["Rank", "Want", "Speech"]
    assert [s["name"] for s in _card_sets(el)] == ["Tongue"]
    # (R3) and the app's own areas, taken out by the writer's save, are back too
    assert el["customFieldDefs"][0]["name"] == "Build" and el["customFieldSets"][0]["name"] == "Body"


def test_an_unpublished_card_leaves_only_the_fields_something_answers_as_the_writers(client: TestClient) -> None:
    _publish_card(client, "character", CHARACTER_CARD)
    pid = client.post("/api/projects", json={"title": "Orchard"}).json()["projectId"]
    tree = client.get(f"/api/projects/{pid}/plot").json()
    # a plotline under the element answers Speech (in the set Voice)
    tree["nodes"] += [{"id": "cat", "kind": "category", "parentId": None, "order": 9, "title": "Leads", "element": "character"},
                      {"id": "wren", "kind": "plotline", "parentId": "cat", "order": 0, "title": "Wren"},
                      {"id": "ans", "kind": "plotpoint", "parentId": "wren", "order": 0, "title": "Clipped", "fieldId": "el-character-f-speech"}]
    client.put(f"/api/projects/{pid}/plot", json=tree)

    assert client.post("/api/presets/elements/character/unpublish").status_code == 200
    el = _plot(client, pid)["el-character"]
    assert (el["adminBody"], el["adminKeywords"]) == (None, [])
    assert [(f["name"], f["locked"], f["setId"]) for f in _card_fields(el)] == [("Speech", False, "el-character-s-tongue")]
    assert [(s["name"], s["locked"]) for s in _card_sets(el)] == [("Tongue", False)]

    # published again, Speech is the admin's once more, its answer still in it
    assert client.post("/api/presets/elements/character/publish").status_code == 200
    nodes = _plot(client, pid)
    assert [f["locked"] for f in nodes["el-character"]["customFieldDefs"] if f["name"] == "Speech"] == [True]
    assert nodes["ans"]["fieldId"] == "el-character-f-speech"


def test_the_sync_of_the_admins_parts_is_steady_and_custom_never_has_them() -> None:
    from app.storage.schema import PresetContent
    card = PresetContent.model_validate({"name": "", **CHARACTER_CARD})
    once, changed = plot_elements.sync_element_nodes([], {"character": card, "custom": card})
    assert changed
    twice, changed_again = plot_elements.sync_element_nodes(once, {"character": card})
    assert not changed_again and twice == once
    custom = next(n for n in once if n.id == "el-custom")
    assert (custom.adminBody, custom.adminKeywords, custom.customFieldDefs) == (None, [], [])
    # the catalog could not be read: the six keep their admin parts as they are
    kept, changed = plot_elements.sync_element_nodes(once, None)
    assert not changed and kept == once
