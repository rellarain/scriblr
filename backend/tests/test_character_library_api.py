import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import character_library_store
from app.storage.character_library_schema import CREATOR_LIMBS, CharacterLibrary, CreatorItemPicture, CreatorPart, CreatorShape
from app.storage.schema import ITEM_KINDS


def test_the_library_is_the_starter_set_until_the_admin_keeps_one(client: TestClient, app_data_root: Path) -> None:
    lib = client.get("/api/character-library").json()
    seed = character_library_store.seed_library()
    assert lib["seedVersion"] == seed.seedVersion >= 1
    assert set(lib["body"]["limbs"]) == set(CREATOR_LIMBS)
    assert {p["category"] for p in lib["parts"]} >= {"body", "head"}
    assert any(p["slot"] == "skin" and p["swatches"] for p in lib["palettes"])
    # A kept library of the same seed is what is served; one that cannot be read, or made from an older seed, gives way to the seed.
    kept = seed.model_copy(deep=True)
    kept.parts = kept.parts[:1]
    (app_data_root / "character-library.json").write_text(kept.model_dump_json(), encoding="utf-8")
    assert len(client.get("/api/character-library").json()["parts"]) == 1
    (app_data_root / "character-library.json").write_text(kept.model_copy(update={"seedVersion": seed.seedVersion - 1}).model_dump_json(), encoding="utf-8")
    assert len(client.get("/api/character-library").json()["parts"]) == len(seed.parts)
    (app_data_root / "character-library.json").write_text("{ not json", encoding="utf-8")
    assert len(client.get("/api/character-library").json()["parts"]) == len(seed.parts)


def test_every_starter_part_reads_whole() -> None:
    # The starter set (a hairstyle of braids is a few hundred shapes, long hair reaches far below the head) is within every limit: nothing is cut or dropped.
    raw = json.loads(character_library_store._seed_path().read_text(encoding="utf-8"))
    seed = character_library_store.seed_library()
    assert [p.id for p in seed.parts] == [p["id"] for p in raw["parts"]]
    for kept, part in zip(seed.parts, raw["parts"]):
        assert [len(s.points) for s in kept.shapes] == [len(s["points"]) for s in part["shapes"]]
    assert {p.category for p in seed.parts} >= {"body", "head", "ears", "eyes", "brows", "nose", "mouth", "facialHair", "marks", "hair", "top", "bottom", "dress", "outer", "shoes", "accessory"}
    # A garment's shapes lie in several areas (a shirt's body on the torso, its sleeves on the arms).
    shirt = next(p for p in seed.parts if p.id == "top.shirt")
    assert {s.area or shirt.area for s in shirt.shapes} == {"torso", "upperArm", "foreArm"}
    assert [p.id for p in seed.poses] == ["standing", "sitting", "walking", "crossed", "hips", "pointing"]
    # The item pictures, each whole, of every kind of the admin's starting list.
    assert [i.id for i in seed.items] == [i["id"] for i in raw["items"]]
    for kept, item in zip(seed.items, raw["items"]):
        assert [len(s.points) for s in kept.shapes] == [len(s["points"]) for s in item["shapes"]]
    assert {i.kind for i in seed.items} == set(ITEM_KINDS)


def test_an_item_picture_is_repaired_or_dropped_never_refused() -> None:
    pic = CreatorItemPicture.model_validate({
        "id": "item.x", "name": " ", "kind": "Not A Kind!", "colors": ["#ABCDEF", "red", "#abcdef", "#123456"],
        "shapes": [{"points": [[0, 0], [1, 0], [1, 1]], "tone": "glow", "color": "#C9A54A"}, {"points": [[0, 0], [1, 1]]}, {"points": [[0, 0], [1, 0], [0, 1]], "color": "gold"}, "junk"],
    })
    assert (pic.name, pic.kind, pic.colors) == ("Item", "other", ["#abcdef", "#123456"])
    assert [(s.tone, s.color) for s in pic.shapes] == [("base", "#c9a54a"), ("base", None)]
    lib = CharacterLibrary.model_validate({**json.loads(character_library_store._seed_path().read_text(encoding="utf-8")), "items": [pic.model_dump(), {"id": "bad id!"}, pic.model_dump()]})
    assert [i.id for i in lib.items] == ["item.x"]


def test_a_part_is_repaired_or_dropped_never_refused() -> None:
    shape = CreatorShape.model_validate({
        "points": [[0, 0], [1, 0, 1], ["x", 2], [0.5, float("inf")], [0.5, 1, 7], [99, 0]], "tone": "glow", "slot": "nope", "side": "M",
        "pins": {"0": {"area": "torso", "u": 1, "v": 0.5}, "1": {"landmark": "mouthCorner", "du": 0.1}, "2": {"area": "tail"}, "x": {"area": "neck"}}, "area": "tail",
    })
    assert shape.area is None
    assert CreatorShape.model_validate({"points": [[0, 0], [1, 0], [1, 1]], "area": "thigh"}).area == "thigh"
    assert shape.points == [[0, 0], [1, 0, 1], [0.5, 1], [40, 0]]
    assert (shape.tone, shape.slot, shape.side) == ("base", None, None)
    assert shape.pins == {"0": {"area": "torso", "u": 1, "v": 0.5}, "1": {"landmark": "mouthCorner", "du": 0.1, "dv": 0}}
    part = CreatorPart.model_validate({"id": "p", "category": "hair", "area": "head", "paired": "yes", "slot": "nope", "shapes": [{"points": [[0, 0], [1, 1]]}, shape.model_dump(), "junk"]})
    assert (part.paired, part.slot, len(part.shapes)) == (False, "skin", 1)
    seed = json.loads(character_library_store._seed_path().read_text(encoding="utf-8"))
    seed["parts"].append({"id": "bad", "category": "wings", "area": "head", "shapes": []})
    seed["parts"].append({"id": seed["parts"][0]["id"], "category": "body", "area": "torso"})
    seed["palettes"][0]["swatches"].append({"id": "x", "color": "red"})
    lib = CharacterLibrary.model_validate(seed)
    assert len(lib.parts) == len(seed["parts"]) - 2
    assert all(s.color.startswith("#") for s in lib.palettes[0].swatches)
