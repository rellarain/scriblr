"""The admin's plot elements in every project (SL4): an element preset, once published, stands locked in each project's plot."""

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
