"""Garments of the character models (slice 9f-5): what makes an object a garment (its template, layer, part, fit and ease, fabric, folds and the folds the admin
changed), kept and repaired on a save, and the fault that stops a model publishing when a garment names a shape it does not have. Same pretend app data as
test_character_models_api.py."""

from fastapi.testclient import TestClient

from app.storage.schema import GARMENT_EDITS_MAX, GARMENT_FOLD_POINTS_MAX, ModelGarment
from tests.test_character_models_api import complete, entry_of, save


def worn(**garment) -> dict:
    """A publishable model whose one object is a garment."""
    base = complete()
    base["objects"][0]["layer"] = "clothing"
    base["objects"][0]["garment"] = {
        "kind": "tshirt", "layer": "base", "part": "top", "fit": "regular", "ease": {"chest": 10, "waist": 10, "hip": 8, "arm": 5, "sleeve": 0},
        "fabric": "knit", "stiffness": 20, "weight": 250, "folds": True, "causes": ["bend", "hang"], "depth": 60,
        "parts": [{"shape": "s1", "role": "body"}], "edits": [{"id": "bend:s1:j:0", "keep": True, "pts": [[1, 2], [3, 4]]}],
        **garment,
    }
    return base


def saved(client: TestClient, c: dict) -> dict:
    resp = save(client, {"id": "m1", "draft": c})
    assert resp.status_code == 200, resp.text
    return entry_of(resp.json(), "m1")["draft"]


def test_an_object_that_is_not_a_garment_has_no_garment_field(client: TestClient) -> None:
    out = saved(client, complete())
    assert "garment" not in out["objects"][0]


def test_a_garment_round_trips(client: TestClient) -> None:
    out = saved(client, worn())
    g = out["objects"][0]["garment"]
    assert g["kind"] == "tshirt" and g["layer"] == "base" and g["part"] == "top" and g["fit"] == "regular"
    assert g["ease"] == {"chest": 10, "waist": 10, "hip": 8, "arm": 5, "sleeve": 0}
    assert g["fabric"] == "knit" and g["stiffness"] == 20 and g["weight"] == 250
    assert g["causes"] == ["bend", "hang"] and g["depth"] == 60
    assert g["parts"] == [{"shape": "s1", "role": "body"}]
    assert g["edits"][0]["id"] == "bend:s1:j:0" and g["edits"][0]["keep"] is True and g["edits"][0]["pts"] == [[1, 2], [3, 4]]


def test_a_garment_is_repaired_on_a_save(client: TestClient) -> None:
    out = saved(client, worn(
        layer="cape", part="tail", fit="baggy", fabric="", stiffness=400, weight=5000, depth=-3, causes=["bend", "wind", "bend"],
        ease={"chest": 200, "waist": "x", "hip": -50, "arm": 3.14159, "sleeve": 99},
        parts=[{"shape": "s1", "role": "body"}, {"shape": "s1", "role": "again"}],
        edits=[{"id": "a", "dx": 9999, "pts": [[0, 0]] * 40}, {"id": "a", "deleted": True}],
    ))
    g = out["objects"][0]["garment"]
    assert g["layer"] == "base" and g["part"] == "top" and g["fit"] == "regular" and g["fabric"] == "cotton"
    assert g["stiffness"] == 100 and g["weight"] == 900 and g["depth"] == 0
    assert g["causes"] == ["bend"]
    assert g["ease"]["chest"] == 80 and g["ease"]["hip"] == -10 and g["ease"]["arm"] == 3.1 and g["ease"]["sleeve"] == 30
    assert [p["role"] for p in g["parts"]] == ["body"]
    assert len(g["edits"]) == 1 and g["edits"][0]["dx"] == 500 and len(g["edits"][0]["pts"]) == GARMENT_FOLD_POINTS_MAX


def test_the_limits() -> None:
    g = ModelGarment.model_validate({"edits": [{"id": f"e{k}"} for k in range(GARMENT_EDITS_MAX)]})
    assert len(g.edits) == GARMENT_EDITS_MAX


def test_a_garment_naming_a_shape_it_does_not_have_does_not_publish(client: TestClient) -> None:
    save(client, {"id": "m1", "draft": worn(parts=[{"shape": "s1", "role": "body"}, {"shape": "s404", "role": "sleeve"}])})
    resp = client.post("/api/character-models/m1/publish")
    assert resp.status_code == 422
    assert "Garment Head names a shape it does not have." in resp.json()["detail"]
    save(client, {"id": "m1", "draft": worn()})
    assert client.post("/api/character-models/m1/publish").status_code == 200
