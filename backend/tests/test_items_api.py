import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage.schema import ITEM_KINDS, ITEM_MAX_AMOUNT, ITEM_MAX_HOLDERS, ITEM_MAX_HOLDINGS, ITEM_MAX_SET_ASIDE, PROJECT_FILE_VERSION, ItemDoc


def _project(client: TestClient) -> str:
    return client.post("/api/projects", json={"title": "Items"}).json()["projectId"]


def _url(pid: str, tail: str = "") -> str:
    return f"/api/projects/{pid}/items{tail}"


def _new(client: TestClient, pid: str, **body) -> dict:
    resp = client.post(_url(pid), json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_an_item_is_created_listed_saved_and_deleted(client: TestClient) -> None:
    pid = _project(client)
    sword = _new(client, pid, name="The Sunblade", kind="weapon")
    ring = _new(client, pid, name="A ring")
    assert [i["name"] for i in client.get(_url(pid)).json()] == ["The Sunblade", "A ring"]
    assert sword["kind"] == "weapon" and sword["holdings"] == [] and ring["kind"] == "other"
    sword["description"] = "Forged at dawn."
    sword["holdings"] = [{"id": "h1", "holder": "", "at": "", "note": "In the forge"}]
    saved = client.put(_url(pid, f"/{sword['id']}"), json=sword)
    assert saved.status_code == 200 and saved.json()["holdings"][0]["note"] == "In the forge"
    assert client.get(_url(pid, "/all")).json()[0]["description"] == "Forged at dawn."
    assert client.delete(_url(pid, f"/{ring['id']}")).status_code == 204
    assert [i["id"] for i in client.get(_url(pid)).json()] == [sword["id"]]
    assert client.get(_url(pid, f"/{ring['id']}")).status_code == 404
    assert client.put(_url(pid, f"/{sword['id']}"), json={**sword, "id": "other"}).status_code == 422


def test_an_item_is_repaired_never_refused() -> None:
    doc = ItemDoc.model_validate({
        "id": "i1", "name": "   ", "kind": " Weapon ", "color": "red", "description": 5,
        "holdings": [{"id": "a", "holders": ["char:c1"]}, {"id": "a", "holders": ["char:c2"]}, {"id": "b", "holders": ["nonsense"], "at": "n1"}, "junk", {"holders": ["char:c3"]}],
    })
    assert doc.name == "Unnamed item" and doc.kind == "weapon" and doc.color == "" and doc.description == ""
    assert [(h.id, h.holders) for h in doc.holdings] == [("a", ["char:c1"]), ("b", [])]
    # A kind is any short id (the admin's list says what is offered); one that is not an id is "other".
    assert ItemDoc.model_validate({"id": "i2", "kind": "wand"}).kind == "wand"
    assert ItemDoc.model_validate({"id": "i2", "kind": "Not a kind!"}).kind == "other"
    assert ItemDoc.model_validate({"id": "i2", "color": "#AABBCC"}).color == "#aabbcc"
    # A picture is an id of the creator's library, kept as it is; anything else is none.
    assert ItemDoc.model_validate({"id": "i3", "picture": "item.key"}).picture == "item.key"
    assert ItemDoc.model_validate({"id": "i4", "picture": "not an id!"}).picture == ""
    assert ItemDoc.model_validate({"id": "i5", "states": [{"id": "s1", "picture": "item.brokencutlass"}, {"id": "s2", "picture": 7}]}).states[0].picture == "item.brokencutlass"
    assert ItemDoc.model_validate({"id": "i6", "states": [{"id": "s2", "picture": 7}]}).states[0].picture == ""
    # Worn as: an accessory or a garment of the creator's library (an id), kept as it is; anything else is not worn.
    assert ItemDoc.model_validate({"id": "i7", "wornAs": "accessory.bag"}).wornAs == "accessory.bag"
    assert ItemDoc.model_validate({"id": "i8", "wornAs": ["accessory.bag"]}).wornAs == ""
    assert ItemDoc.model_validate({"id": "i9"}).wornAs == ""
    many = ItemDoc.model_validate({"id": "i3", "holdings": [{"id": f"h{n}"} for n in range(ITEM_MAX_HOLDINGS + 20)]})
    assert len(many.holdings) == ITEM_MAX_HOLDINGS


def test_a_holding_names_characters_together_or_one_place_or_one_item() -> None:
    def holders(refs: object) -> list[str]:
        return ItemDoc.model_validate({"id": "i1", "holdings": [{"id": "h", "holders": refs}]}).holdings[0].holders

    assert holders(["char:a", "char:b", "char:a"]) == ["char:a", "char:b"]
    assert holders(["char:a", "place:m/p", "char:b"]) == ["char:a", "char:b"]
    assert holders(["place:m/p", "char:a"]) == ["place:m/p"]
    assert holders(["item:bag", "item:box"]) == ["item:bag"]
    assert holders([f"char:c{n}" for n in range(ITEM_MAX_HOLDERS + 5)]) == [f"char:c{n}" for n in range(ITEM_MAX_HOLDERS)]
    assert holders("char:a") == [] and holders([]) == []
    # An item is never inside itself.
    assert ItemDoc.model_validate({"id": "bag", "holdings": [{"id": "h", "holders": ["item:bag"]}]}).holdings[0].holders == []


def test_a_counted_item_has_an_amount_in_each_holding_and_states_over_the_story() -> None:
    coins = ItemDoc.model_validate({"id": "c", "counted": True, "holdings": [
        {"id": "a", "holders": ["char:m"], "amount": 30}, {"id": "b", "holders": ["char:t"], "amount": 12.7}, {"id": "c", "amount": -4}, {"id": "d", "amount": True},
        {"id": "e", "amount": ITEM_MAX_AMOUNT * 10},
    ]})
    assert [h.amount for h in coins.holdings] == [30, 12, 0, None, ITEM_MAX_AMOUNT]
    # A thing that is not counted has no amounts.
    letter = ItemDoc.model_validate({"id": "l", "counted": "yes", "holdings": [{"id": "a", "amount": 3}]})
    assert letter.counted is False and letter.holdings[0].amount is None
    sword = ItemDoc.model_validate({"id": "s", "states": [{"id": "s1", "at": "c12", "text": "Broken.", "color": "#AA0000"}, {"id": "s1", "text": "again"}, {"id": "s2", "color": "grey"}, 7]})
    assert [(st.id, st.at, st.text, st.color) for st in sword.states] == [("s1", "c12", "Broken.", "#aa0000"), ("s2", "", "", "")]


def test_an_item_keeps_the_scenes_where_a_word_is_set_aside(client: TestClient) -> None:
    doc = ItemDoc.model_validate({"id": "k", "setAside": ["sc_1", "sc_1", "not an id!", 5, "ch_2"]})
    assert doc.setAside == ["sc_1", "ch_2"]
    assert ItemDoc.model_validate({"id": "k", "setAside": "sc_1"}).setAside == []
    assert len(ItemDoc.model_validate({"id": "k", "setAside": [f"s{n}" for n in range(ITEM_MAX_SET_ASIDE + 10)]}).setAside) == ITEM_MAX_SET_ASIDE
    pid = _project(client)
    key = _new(client, pid, name="Brass key")
    assert key["setAside"] == []
    saved = client.put(_url(pid, f"/{key['id']}"), json={**key, "setAside": ["sc_3"]}).json()
    assert saved["setAside"] == ["sc_3"]
    assert client.get(_url(pid, f"/{key['id']}")).json()["setAside"] == ["sc_3"]


def test_a_project_file_of_format_9_reads_its_holders_and_saves_the_new_shape(client: TestClient, storage_root: Path) -> None:
    pid = _project(client)
    item = _new(client, pid, name="Letter")
    path = storage_root / pid / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["schemaVersion"] = 9
    raw["items"][item["id"]]["holdings"] = [{"id": "h1", "holder": "char:ada", "at": "", "note": "hers"}, {"id": "h2", "holder": "", "at": "c2", "note": ""}]
    for key in ("counted", "states"):
        raw["items"][item["id"]].pop(key, None)
    path.write_text(json.dumps(raw), encoding="utf-8")
    loaded = client.get(_url(pid, f"/{item['id']}")).json()
    assert [(h["holders"], h["note"]) for h in loaded["holdings"]] == [(["char:ada"], "hers"), ([], "")]
    assert loaded["counted"] is False and loaded["states"] == []
    assert client.put(_url(pid, f"/{item['id']}"), json=loaded).status_code == 200
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert saved["schemaVersion"] == PROJECT_FILE_VERSION == 11 and (storage_root / pid / "project.json.v9.bak").exists()
    assert "holder" not in saved["items"][item["id"]]["holdings"][0] and saved["items"][item["id"]]["holdings"][0]["holders"] == ["char:ada"]


def test_deleting_a_character_leaves_their_items_with_whoever_shared_them_or_nobody_known(client: TestClient) -> None:
    pid = _project(client)
    ada = client.post(f"/api/projects/{pid}/characters", json={"name": "Ada"}).json()
    bram = client.post(f"/api/projects/{pid}/characters", json={"name": "Bram"}).json()
    item = _new(client, pid, name="Letter")
    item["holdings"] = [
        {"id": "h1", "holders": [f"char:{ada['id']}"], "at": ""}, {"id": "h2", "holders": ["place:m/p"], "at": "n2"},
        {"id": "h3", "holders": [f"char:{ada['id']}", f"char:{bram['id']}"], "at": "n3"},
    ]
    client.put(_url(pid, f"/{item['id']}"), json=item)
    client.delete(f"/api/projects/{pid}/characters/{ada['id']}")
    held = client.get(_url(pid, f"/{item['id']}")).json()["holdings"]
    assert [h["holders"] for h in held] == [[], ["place:m/p"], [f"char:{bram['id']}"]]


def test_deleting_an_item_leaves_what_was_inside_it_with_nobody_known(client: TestClient) -> None:
    pid = _project(client)
    bag = _new(client, pid, name="Satchel")
    letter = _new(client, pid, name="Letter")
    letter["holdings"] = [{"id": "h1", "holders": ["char:x"], "at": ""}, {"id": "h2", "holders": [f"item:{bag['id']}"], "at": "c7"}]
    client.put(_url(pid, f"/{letter['id']}"), json=letter)
    client.delete(_url(pid, f"/{bag['id']}"))
    assert [h["holders"] for h in client.get(_url(pid, f"/{letter['id']}")).json()["holdings"]] == [["char:x"], []]


def test_the_kinds_of_item_are_the_admins_list_or_the_starting_eight(client: TestClient, app_data_root: Path) -> None:
    kinds = client.get("/api/item-kinds").json()["kinds"]
    assert [k["id"] for k in kinds] == list(ITEM_KINDS) and kinds[0] == {"id": "weapon", "name": "Weapon"}
    (app_data_root / "item-kinds.json").write_text(json.dumps({"kinds": [{"id": "spell", "name": "Spell"}, {"id": "spell", "name": "Again"}, {"id": "Bad Id", "name": "x"}]}), encoding="utf-8")
    assert client.get("/api/item-kinds").json()["kinds"] == [{"id": "spell", "name": "Spell"}]
    (app_data_root / "item-kinds.json").write_text("{not json", encoding="utf-8")
    assert [k["id"] for k in client.get("/api/item-kinds").json()["kinds"]] == list(ITEM_KINDS)


def test_an_item_links_to_a_character_a_scene_and_a_plot_node_and_the_link_goes_with_it(client: TestClient) -> None:
    pid = _project(client)
    outline = {"schemaVersion": 2, "nodes": [{"id": "ch1", "kind": "chapter", "parentId": None, "order": 0, "title": "One"}]}
    assert client.put(f"/api/projects/{pid}/outline", json=outline).status_code == 200
    ada = client.post(f"/api/projects/{pid}/characters", json={"name": "Ada"}).json()
    item = _new(client, pid, name="Key")
    links = f"/api/projects/{pid}/world-links"
    ref = f"item:{item['id']}"
    assert client.post(links, json={"a": ref, "b": f"char:{ada['id']}"}).status_code == 200
    assert client.post(links, json={"a": ref, "b": "scene:ch1"}).status_code == 200
    assert client.post(links, json={"a": ref, "b": "scene:nope"}).status_code == 422
    assert client.post(links, json={"a": ref, "b": "item:other"}).status_code == 422
    assert len(client.get(links).json()) == 2
    client.delete(_url(pid, f"/{item['id']}"))
    assert client.get(links).json() == []


def test_an_item_that_cannot_be_read_is_set_aside_and_the_others_still_load(client: TestClient, storage_root: Path) -> None:
    pid = _project(client)
    good = _new(client, pid, name="Good")
    bad = _new(client, pid, name="Bad")
    path = storage_root / pid / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["items"][bad["id"]]["order"] = "first"
    path.write_text(json.dumps(raw), encoding="utf-8")
    assert [r["name"] for r in client.get(_url(pid)).json()] == ["Good"]
    assert client.get(_url(pid, f"/{good['id']}")).status_code == 200
    assert client.get(_url(pid, f"/{bad['id']}")).status_code == 409


def test_a_project_saved_before_items_loads_with_none(client: TestClient, storage_root: Path) -> None:
    pid = _project(client)
    path = storage_root / pid / "project.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw.pop("items", None)
    path.write_text(json.dumps(raw), encoding="utf-8")
    assert client.get(_url(pid)).json() == []
