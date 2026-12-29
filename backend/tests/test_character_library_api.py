import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.storage import character_library_store
from app.storage.character_library_schema import CREATOR_LIMBS, CharacterLibrary, CreatorItemPicture, CreatorPart, CreatorShape
from app.storage.schema import ITEM_KINDS


def test_the_library_is_the_starter_set_until_the_admin_publishes(client: TestClient, app_data_root: Path) -> None:
    lib = client.get("/api/character-library").json()
    seed = character_library_store.seed_library()
    assert lib["seedVersion"] == seed.seedVersion >= 1
    assert set(lib["body"]["limbs"]) == set(CREATOR_LIMBS)
    assert {p["category"] for p in lib["parts"]} >= {"body", "head"}
    assert any(p["slot"] == "skin" and p["swatches"] for p in lib["palettes"])
    # A file of the admin's changes that cannot be read is set aside, and writers get the starter set.
    (app_data_root / "character-library-edits.json").write_text("{ not json", encoding="utf-8")
    assert len(client.get("/api/character-library").json()["parts"]) == len(seed.parts)


EMPTY_LAYER = {
    "parts": [], "items": [], "poses": [], "expressions": [], "hands": [], "removedParts": [], "removedItems": [], "removedPoses": [], "removedExpressions": [],
    "removedHands": [], "emotions": [], "removedEmotions": [], "kinds": None,
}


def _part(part_id: str, name: str, category: str = "outer") -> dict:
    return {"id": part_id, "name": name, "category": category, "area": "torso", "slot": "cloth3", "z": 11, "shapes": [{"points": [[0, 0], [1, 0], [1, 1]], "tone": "base"}]}


def test_the_admin_keeps_a_draft_and_publishes_it_part_by_part(client: TestClient, app_data_root: Path) -> None:
    seed = character_library_store.seed_library()
    editor = client.get("/api/character-library/editor").json()
    assert [p["id"] for p in editor["library"]["parts"]] == [p.id for p in seed.parts]
    assert editor["draft"] == EMPTY_LAYER and editor["publishedAt"] is None
    blazer = next(p for p in seed.parts if p.id == "outer.blazer").model_dump(mode="json")
    untouched = next(p for p in seed.parts if p.id == "outer.coat").model_dump(mode="json")
    draft = client.put("/api/character-library/draft", json={
        "parts": [_part("outer.cape", "Cape"), {**blazer, "name": "Long blazer"}, untouched],
        "removedParts": ["hair.buzz", "not.a.part", "bad id!"],
    }).json()
    # A part the same as published, or a removal of one there is not, changes nothing and is not kept.
    assert [p["id"] for p in draft["parts"]] == ["outer.cape", "outer.blazer"]
    assert draft["removedParts"] == ["hair.buzz"]
    # Writers do not see a draft.
    writers = client.get("/api/character-library").json()
    assert "outer.cape" not in {p["id"] for p in writers["parts"]} and "hair.buzz" in {p["id"] for p in writers["parts"]}
    # Publishing one part: writers get it (a new part after the others), and the rest of the draft waits.
    editor = client.post("/api/character-library/publish", json={"parts": ["outer.cape"]}).json()
    assert editor["library"]["parts"][-1]["name"] == "Cape" and editor["publishedAt"]
    assert [p["id"] for p in editor["draft"]["parts"]] == ["outer.blazer"] and editor["draft"]["removedParts"] == ["hair.buzz"]
    assert client.get("/api/character-library").json()["parts"][-1]["id"] == "outer.cape"
    # Putting one back: it is as published again.
    editor = client.post("/api/character-library/discard", json={"parts": ["outer.blazer"]}).json()
    assert editor["draft"]["parts"] == [] and editor["draft"]["removedParts"] == ["hair.buzz"]
    # Publishing the rest (none named is all of it): a starter part taken out is gone for writers; a changed one keeps its place.
    client.put("/api/character-library/draft", json={"parts": [{**blazer, "name": "Long blazer"}], "removedParts": ["hair.buzz"]})
    editor = client.post("/api/character-library/publish", json={}).json()
    ids = [p["id"] for p in editor["library"]["parts"]]
    assert "hair.buzz" not in ids and ids.index("outer.blazer") == [p.id for p in seed.parts if p.id != "hair.buzz"].index("outer.blazer")
    assert editor["draft"] == EMPTY_LAYER
    writers = client.get("/api/character-library").json()
    assert next(p for p in writers["parts"] if p["id"] == "outer.blazer")["name"] == "Long blazer" and "hair.buzz" not in {p["id"] for p in writers["parts"]}
    # A part taken out and drawn again under its id is back.
    client.put("/api/character-library/draft", json={"parts": [_part("hair.buzz", "Buzz again", "hair")]})
    editor = client.post("/api/character-library/publish", json={"parts": ["hair.buzz"]}).json()
    assert next(p for p in editor["library"]["parts"] if p["id"] == "hair.buzz")["name"] == "Buzz again"
    # Only the changes are kept, so a newer starter set comes in under them.
    edits = character_library_store.load_edits(app_data_root)
    newer = seed.model_copy(update={"parts": [*seed.parts, CreatorPart.model_validate(_part("outer.poncho", "Poncho"))]})
    merged = character_library_store.apply_layer(newer, edits.published)
    assert {"outer.poncho", "outer.cape"} <= {p.id for p in merged.parts}
    assert next(p for p in merged.parts if p.id == "outer.blazer").name == "Long blazer"


def test_the_admin_draft_of_item_pictures(client: TestClient) -> None:
    seed = character_library_store.seed_library()
    first = seed.items[0].model_dump(mode="json")
    draft = client.put("/api/character-library/draft", json={"items": [{**first, "name": "Old key"}, {"id": "item.lamp", "name": "Lamp", "kind": "tool", "colors": ["#c9a54a"], "shapes": [{"points": [[0.2, 0.2], [0.8, 0.2], [0.5, 0.9]]}]}], "removedItems": [seed.items[1].id]}).json()
    assert [i["id"] for i in draft["items"]] == [first["id"], "item.lamp"] and draft["removedItems"] == [seed.items[1].id]
    editor = client.post("/api/character-library/publish", json={"items": ["item.lamp", seed.items[1].id]}).json()
    ids = [i["id"] for i in editor["library"]["items"]]
    assert ids[-1] == "item.lamp" and seed.items[1].id not in ids and editor["draft"]["items"][0]["name"] == "Old key"


def test_an_item_pictures_shapes_have_names(client: TestClient) -> None:
    lamp = {"id": "item.lamp", "name": "Lamp", "kind": "tool", "colors": ["#c9a54a"], "shapes": [
        {"name": "  Glass  ", "points": [[0.2, 0.2], [0.8, 0.2], [0.5, 0.9]], "color": "#F3D27A"},
        {"name": "", "points": [[0.2, 0.2], [0.8, 0.2], [0.5, 0.9]], "tone": "shadow"},
        {"name": "x" * 80, "points": [[0.2, 0.2], [0.8, 0.2], [0.5, 0.9]]},
    ]}
    shapes = client.put("/api/character-library/draft", json={"items": [lamp]}).json()["items"][0]["shapes"]
    assert [s["name"] for s in shapes] == ["Glass", None, "x" * 40]
    assert shapes[0]["color"] == "#f3d27a" and shapes[1]["tone"] == "shadow"


def test_the_list_of_item_kinds_is_kept_in_the_draft_and_published_like_the_rest(client: TestClient, app_data_root: Path) -> None:
    starting = [{"id": k, "name": k.capitalize()} for k in ITEM_KINDS]
    editor = client.get("/api/character-library/editor").json()
    assert editor["kinds"] == starting and editor["draft"]["kinds"] is None
    # Reordered, one renamed, one added and one taken off: a draft writers do not get.
    mine = [{"id": "tool", "name": "Tool"}, {"id": "weapon", "name": "Arms"}, {"id": "spell", "name": "Spell"}, *[k for k in starting if k["id"] not in ("tool", "weapon", "other")]]
    draft = client.put("/api/character-library/draft", json={"kinds": [*mine, {"id": "spell", "name": "Again"}, {"id": "Bad id", "name": "x"}]}).json()
    assert draft["kinds"] == mine
    assert client.get("/api/item-kinds").json()["kinds"] == starting
    # A publish that names only pictures leaves the list as a draft; one that names the kinds publishes it.
    editor = client.post("/api/character-library/publish", json={"items": []}).json()
    assert editor["draft"]["kinds"] == mine and editor["kinds"] == starting
    editor = client.post("/api/character-library/publish", json={"kinds": True}).json()
    assert editor["kinds"] == mine and editor["draft"]["kinds"] is None
    assert client.get("/api/item-kinds").json()["kinds"] == mine
    # A draft the same as the list published is no change; an empty one is none; and a put back forgets a change.
    assert client.put("/api/character-library/draft", json={"kinds": mine}).json()["kinds"] is None
    assert client.put("/api/character-library/draft", json={"kinds": []}).json()["kinds"] is None
    client.put("/api/character-library/draft", json={"kinds": starting})
    editor = client.post("/api/character-library/discard", json={"kinds": True}).json()
    assert editor["draft"]["kinds"] is None and editor["kinds"] == mine
    # Publishing the starting eight again is the same as none published.
    client.put("/api/character-library/draft", json={"kinds": starting})
    client.post("/api/character-library/publish", json={})
    edits = json.loads((app_data_root / "character-library-edits.json").read_text(encoding="utf-8"))
    assert edits["published"]["kinds"] is None and client.get("/api/item-kinds").json()["kinds"] == starting


def test_every_starter_part_reads_whole() -> None:
    # The starter set (a hairstyle of braids is a few hundred shapes, long hair reaches far below the head) is within every limit: nothing is cut or dropped.
    raw = json.loads(character_library_store._seed_path().read_text(encoding="utf-8"))
    seed = character_library_store.seed_library()
    assert [p.id for p in seed.parts] == [p["id"] for p in raw["parts"]]
    for kept, part in zip(seed.parts, raw["parts"]):
        assert [len(s.points) for s in kept.shapes] == [len(s["points"]) for s in part["shapes"]]
    assert {p.category for p in seed.parts} >= {"body", "head", "ears", "eyes", "brows", "nose", "mouth", "facialHair", "marks", "hair", "top", "bottom", "dress", "outer", "shoes", "accessory"}
    # A garment's shapes lie in several areas (a shirt's body on the torso, its sleeves on the arms).
    # (FG4) A sleeve is one piece on the upper arm, its far ends pinned to the forearm.
    shirt = next(p for p in seed.parts if p.id == "top.shirt")
    assert {s.area or shirt.area for s in shirt.shapes} == {"torso", "upperArm"}
    assert {pin["area"] for s in shirt.shapes if s.area == "upperArm" for pin in s.pins.values()} == {"foreArm"}
    # (R2: the stances; the emotions' bodies are poses too.)
    assert [p.id for p in seed.poses if not p.emotion] == ["standing", "sitting", "walking", "crossed", "hips", "pointing"]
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
    assert shape.area is None and shape.name is None
    assert CreatorShape.model_validate({"points": [], "name": "  Down the right side  "}).name == "Down the right side"
    assert CreatorShape.model_validate({"points": [[0, 0], [1, 0], [1, 1]], "area": "thigh"}).area == "thigh"
    assert shape.points == [[0, 0], [1, 0, 1], [0.5, 1], [40, 0]]
    assert (shape.tone, shape.slot, shape.side) == ("base", None, None)
    assert shape.pins == {"0": {"area": "torso", "u": 1, "v": 0.5}, "1": {"landmark": "mouthCorner", "du": 0.1, "dv": 0}}
    follow = CreatorShape.model_validate({"points": [], "pins": {"0": {"follow": {"browIn": 0.7, "browOut": 1.4, "bad id!": 0.5, "lidUp": 0}}, "1": {"follow": {}}, "2": {"follow": "x"}}})
    assert follow.pins == {"0": {"follow": {"browIn": 0.7, "browOut": 1}}}
    part = CreatorPart.model_validate({"id": "p", "category": "hair", "area": "head", "paired": "yes", "slot": "nope", "shapes": [{"points": [[0, 0], [1, 1]]}, shape.model_dump(), "junk"]})
    assert (part.paired, part.slot, len(part.shapes)) == (False, "skin", 1)
    seed = json.loads(character_library_store._seed_path().read_text(encoding="utf-8"))
    seed["parts"].append({"id": "bad", "category": "wings", "area": "head", "shapes": []})
    seed["parts"].append({"id": seed["parts"][0]["id"], "category": "body", "area": "torso"})
    seed["palettes"][0]["swatches"].append({"id": "x", "color": "red"})
    lib = CharacterLibrary.model_validate(seed)
    assert len(lib.parts) == len(seed["parts"]) - 2
    assert all(s.color.startswith("#") for s in lib.palettes[0].swatches)


def test_the_admin_draft_of_poses_and_expressions_is_published_by_kind(client: TestClient) -> None:
    seed = character_library_store.seed_library()
    hips = next(p for p in seed.poses if p.id == "hips").model_dump(mode="json")
    blazer = next(p for p in seed.parts if p.id == "outer.blazer").model_dump(mode="json")
    draft = client.put("/api/character-library/draft", json={
        "poses": [{**hips, "angles": {**hips["angles"], "shoulderR": 40}}, {"id": "kneeling", "name": "Kneeling", "angles": {"hipR": 80, "kneeR": 0}, "reach": {"hipR": 0.4}}],
        "expressions": [{"id": "smirk", "name": "Smirk", "moves": {"mouthCorner": [0.02, -0.03], "bad": [1]}}],
        "removedPoses": ["pointing"], "parts": [{**blazer, "name": "Long blazer"}],
    }).json()
    assert [p["id"] for p in draft["poses"]] == ["hips", "kneeling"] and draft["removedPoses"] == ["pointing"]
    assert draft["expressions"][0]["moves"] == {"mouthCorner": [0.02, -0.03]}
    # Naming only poses publishes those poses, and nothing of the other kinds.
    editor = client.post("/api/character-library/publish", json={"poses": ["kneeling", "pointing"]}).json()
    ids = [p["id"] for p in editor["library"]["poses"]]
    assert ids[-1] == "kneeling" and "pointing" not in ids
    assert [p["id"] for p in editor["draft"]["poses"]] == ["hips"] and [p["id"] for p in editor["draft"]["parts"]] == ["outer.blazer"]
    assert [e["id"] for e in editor["draft"]["expressions"]] == ["smirk"]
    editor = client.post("/api/character-library/discard", json={"poses": ["hips"]}).json()
    assert editor["draft"]["poses"] == [] and editor["draft"]["parts"] and editor["draft"]["expressions"]
    editor = client.post("/api/character-library/publish", json={}).json()
    assert editor["draft"] == EMPTY_LAYER
    writers = client.get("/api/character-library").json()
    assert [e["id"] for e in writers["expressions"]][-1] == "smirk"


def test_a_pose_moves_the_trunk_and_brings_limbs_in_front(client: TestClient) -> None:
    """FG1: a pose keeps the trunk's moves it knows, each within its range, and the limbs it names; a pose from before has neither."""
    seed = character_library_store.seed_library()
    assert seed.seedVersion >= 6
    assert {p.id for p in seed.poses if not p.emotion and p.front.get("armR") and p.front.get("armL")} == {"sitting", "crossed"}
    # (FG5) Sitting has the legs in front too: the knees lie over the bottom of the torso.
    assert next(p for p in seed.poses if p.id == "sitting").front == {"armR": True, "armL": True, "legR": True, "legL": True}
    assert next(p for p in seed.poses if p.id == "standing").torso == {}
    draft = client.put("/api/character-library/draft", json={"poses": [{
        "id": "onefoot", "name": "Weight on one foot", "angles": {"hipR": 11},
        "torso": {"hips": 6, "shoulders": -5, "shift": -400, "lean": 0, "spin": 3, "head": "left"},
        "front": {"armR": True, "armL": False, "tail": True, "legL": 1},
    }]}).json()
    pose = draft["poses"][0]
    assert pose["torso"] == {"hips": 6.0, "shoulders": -5.0, "shift": -60.0}
    assert pose["front"] == {"armR": True}
    # (FG5) The head's own tilt of nothing is kept (it holds the head upright where it would follow the shoulders and the lean); any other move of nothing is not.
    held = client.put("/api/character-library/draft", json={"poses": [{"id": "upright", "name": "Upright", "torso": {"shoulders": 8, "head": 0, "lean": 0, "hips": False}}]}).json()
    assert held["poses"][0]["torso"] == {"shoulders": 8.0, "head": 0.0}
    # The starter poses use the trunk; standing does not.
    assert {p.id for p in seed.poses if not p.emotion and p.torso} == {"walking", "crossed", "hips", "pointing"}
    assert next(p for p in seed.poses if p.id == "hips").torso == {"hips": -6.5, "shoulders": 4.0, "shift": 6.0, "lean": -2.5}


def test_a_pose_carries_its_hands_and_the_library_its_hand_shapes(client: TestClient) -> None:
    """FG3: the library has hand shapes, a pose names one for each hand with how it is turned, and the hand part is made by the renderer; what is not a hand's
    is left out, and every bend is kept within what a hand can do."""
    from app.storage.character_library_schema import CreatorHandShape

    seed = character_library_store.seed_library()
    assert seed.seedVersion >= 7
    ids = [h.id for h in seed.hands]
    assert ids == ["relaxed", "open", "fist", "pointing", "gripping", "flat", "curled", "spread"]
    assert all(h.shape in ids for p in seed.poses for h in p.hands.values())
    assert next(p for p in seed.poses if p.id == "standing").hands == {}
    assert next(p for p in seed.poses if p.id == "crossed").hands["R"].under is True
    hand = next(p for p in seed.parts if p.id == "body.hand")
    assert hand.made == "hand" and hand.shapes == []
    assert [h["id"] for h in client.get("/api/character-library").json()["hands"]] == ids

    draft = client.put("/api/character-library/draft", json={
        "poses": [{
            "id": "wave", "name": "Waving", "angles": {"shoulderR": 150},
            "hands": {"R": {"shape": "open", "turn": 400, "tip": -200, "under": 1}, "L": {"shape": "fist"}, "third": {"shape": "open"}, "X": 3},
        }, {"id": "odd", "name": "Odd", "hands": {"R": {"shape": "not an id!"}, "L": "fist"}}],
        "parts": [{"id": "claw", "name": "Claw", "category": "body", "area": "hand", "made": "paw", "shapes": []}],
    }).json()
    wave, odd = draft["poses"]
    assert wave["hands"] == {"R": {"shape": "open", "turn": 180.0, "tip": -85.0, "under": False}, "L": {"shape": "fist", "turn": None, "tip": None, "under": False}}
    assert odd["hands"] == {}
    assert draft["parts"][0]["made"] is None

    bent = CreatorHandShape.model_validate({"id": "bent", "thumb": {"out": 300, "twist": "far"}, "index": {"mcp": 500, "pip": -90, "bend": 3}, "cup": 4})
    assert bent.name == "Hand" and bent.cup == 1
    assert bent.thumb == {"out": 90.0, "fwd": 0.0, "mcp": 0.0, "ip": 0.0, "twist": 0.0}
    assert bent.index == {"mcp": 100.0, "pip": -10.0, "dip": 0.0, "spread": 0.0}
    assert bent.little == {"mcp": 0.0, "pip": 0.0, "dip": 0.0, "spread": 0.0}


def test_a_limb_keeps_its_two_sides_widths() -> None:
    """FG1: a limb's two sides can have their own half widths; without them both are the limb's own."""
    body = character_library_store.seed_library().body
    fore = body.limbs["foreArm"].widths
    assert any(w.outer is not None and w.inner is not None and w.outer != w.inner for w in fore)
    hand = body.limbs["hand"].widths
    assert all(w.outer is None and w.inner is None for w in hand)


def test_a_looks_body_keeps_its_real_lines() -> None:
    """FG2: a look's body has its height in centimetres, its weight and where it sits, its muscle, its legs, a pregnancy and its stature, each within its range;
    a look from before has none of them and is read as it was."""
    from app.storage.character_library_schema import CreatorBodySliders

    before = CreatorBodySliders.model_validate({"height": 0.4, "build": 0.8, "age": "older"})
    assert before.cm is None and before.weight is None and before.sits == "even" and before.muscle == 0 and before.legs == 1 and before.stature == "average"
    body = CreatorBodySliders.model_validate({"cm": 183, "weight": 1.9, "sits": "chestHips", "muscle": 0.3, "legs": 1.03, "pregnant": 0.5, "stature": "shortLimbed"})
    assert (body.cm, body.weight, body.sits, body.muscle, body.legs, body.pregnant, body.stature) == (183, 1.9, "chestHips", 0.3, 1.03, 0.5, "shortLimbed")
    odd = CreatorBodySliders.model_validate({"cm": 900, "weight": 7, "sits": "elsewhere", "muscle": -2, "legs": 3, "pregnant": "yes", "stature": "giant"})
    assert (odd.cm, odd.weight, odd.sits, odd.muscle, odd.legs, odd.pregnant, odd.stature) == (260, 2, "even", 0, 1.1, 0, "average")
    assert CreatorBodySliders.model_validate({"cm": "tall", "weight": True}).cm is None


def test_cloth_is_kept_with_a_garment_and_its_shapes() -> None:
    # (FG4) The starter clothes are made from what they cover: a few points of shapes that hug, with their cloth's weight.
    seed = character_library_store.seed_library()
    clothes = [p for p in seed.parts if p.category in ("top", "bottom", "dress", "outer")]
    assert len(clothes) == 34 and all(p.cloth in ("thin", "medium", "heavy") for p in clothes)
    assert all(any(s.hug and s.shaded for s in p.shapes) for p in clothes)
    assert sum(len(s.points) for p in clothes for s in p.shapes) < 1500
    assert all(p.cloth is None for p in seed.parts if p.category == "body")
    tunic = next(p for p in seed.parts if p.id == "top.tunic")
    assert (tunic.cloth, tunic.shapes[0].hang, tunic.shapes[0].hangFrom) == ("thin", 0.9, None)
    assert sum(1 for s in tunic.shapes if s.drape) == 7
    skirt = next(p for p in seed.parts if p.id == "bottom.longskirt").shapes[0]
    assert (skirt.hang, skirt.hangFrom) == (1, "hips") and skirt.flare and 0 < skirt.flare < 1
    pulls = [s.when for s in next(p for p in seed.parts if p.id == "top.tee").shapes if s.when]
    assert pulls == [{"joint": "shoulder", "from": None, "to": 45}, {"joint": "shoulder", "from": 45, "to": None}, {"joint": "shoulder", "from": 45, "to": None}]
    # A bad value is repaired or dropped, never refused.
    shape = CreatorShape.model_validate({
        "points": [[0, 0], [1, 0], [1, 1]], "hug": "yes", "hang": 7, "hangFrom": "knees", "flare": -2, "shaded": 1, "drape": True,
        "when": {"joint": "shoulder", "from": 400, "to": "x"},
    })
    assert (shape.hug, shape.hang, shape.hangFrom, shape.flare, shape.shaded, shape.drape) == (False, 1, None, None, False, True)
    assert shape.when == {"joint": "shoulder", "from": 180, "to": 0}
    assert CreatorShape.model_validate({"points": [], "when": {"joint": "tail", "from": 10}}).when is None
    assert CreatorShape.model_validate({"points": [], "when": {"joint": "knee"}}).when is None
    plain = CreatorShape.model_validate({"points": [[0, 0], [1, 0], [1, 1]]})
    assert (plain.hug, plain.hang, plain.hangFrom, plain.flare, plain.shaded, plain.drape, plain.when) == (False, None, None, None, False, False, None)
    assert CreatorPart.model_validate({"id": "p", "category": "top", "area": "torso", "cloth": "silk"}).cloth is None
    assert CreatorPart.model_validate({"id": "p", "category": "top", "area": "torso", "cloth": "heavy"}).cloth == "heavy"


def test_the_admin_draft_of_hand_shapes_is_published_by_kind(client: TestClient) -> None:
    """FG5: the admin's layer keeps hand shapes added, changed and taken out, as it does parts and poses; a hand shape is repaired, never refused."""
    seed = character_library_store.seed_library()
    open_hand = next(h for h in seed.hands if h.id == "open").model_dump(mode="json")
    draft = client.put("/api/character-library/draft", json={
        "hands": [
            {**open_hand, "index": {**open_hand["index"], "mcp": 400, "pip": 60}, "cup": 3},
            {"id": "wave", "name": "Waving", "thumb": {"out": 50}, "index": {"spread": -99}},
            {"id": "not an id!", "name": "Odd"},
        ],
        "removedHands": ["flat", "nothing", "flat"],
    }).json()
    assert [h["id"] for h in draft["hands"]] == ["open", "wave"] and draft["removedHands"] == ["flat"]
    assert draft["hands"][0]["index"]["mcp"] == 100 and draft["hands"][0]["index"]["pip"] == 60 and draft["hands"][0]["cup"] == 1
    # (A digit left out is one with every joint straight, so a hand shape is always whole.)
    assert draft["hands"][1]["index"] == {"mcp": 0, "pip": 0, "dip": 0, "spread": -30} and draft["hands"][1]["little"]["mcp"] == 0
    # Writers draw with the published ones until a publish; naming only hand shapes publishes those and nothing else.
    assert [h["id"] for h in client.get("/api/character-library").json()["hands"]] == [h.id for h in seed.hands]
    editor = client.post("/api/character-library/publish", json={"hands": ["wave", "flat"]}).json()
    ids = [h["id"] for h in editor["library"]["hands"]]
    assert ids[-1] == "wave" and "flat" not in ids
    assert [h["id"] for h in editor["draft"]["hands"]] == ["open"] and editor["draft"]["removedHands"] == []
    assert next(h for h in editor["library"]["hands"] if h["id"] == "open")["index"]["pip"] != 60
    # Put back: the change to the open hand is forgotten. A hand shape taken out is back when its removal is not published any more.
    editor = client.post("/api/character-library/discard", json={"hands": ["open"]}).json()
    assert editor["draft"] == EMPTY_LAYER
    # A hand shape the same as it is published is no change.
    assert client.put("/api/character-library/draft", json={"hands": [next(h for h in editor["library"]["hands"] if h["id"] == "fist")]}).json()["hands"] == []
    # A pose that names a hand shape the library no longer has keeps the name (the renderer draws a hand at rest for it).
    assert next(p for p in client.get("/api/character-library").json()["poses"] if p["id"] == "hips")["hands"]["R"]["shape"] == "flat"


def test_a_garment_keeps_what_it_was_made_from() -> None:
    """FG5: a garment made from what it covers keeps its kind and its choices, so the editor can make it again; what is not a choice is dropped."""
    seed = character_library_store.seed_library()
    assert seed.seedVersion >= 9
    made = [p for p in seed.parts if p.garment]
    assert len(made) == 34 and {p.garment["kind"] for p in made} == {"top", "trousers", "skirt", "dress", "outer"}
    assert all(p.category in ("top", "bottom", "dress", "outer") for p in made)
    assert next(p for p in seed.parts if p.id == "top.hoodie").garment == {"kind": "top", "neck": "crew", "sleeve": "long", "hem": "hip", "fit": "loose", "hood": True}
    assert next(p for p in seed.parts if p.id == "bottom.midiskirt").garment == {"kind": "skirt", "len": "midi", "flare": 0.5}
    assert all(p.garment is None for p in seed.parts if p.category in ("body", "shoes", "accessory", "hair"))
    # The shoes and the accessories are a few points too.
    worn = [p for p in seed.parts if p.id.startswith("shoes.") or p.id in ("accessory.belt", "accessory.scarf", "accessory.bag")]
    assert len(worn) == 7 and sum(len(s.points) for p in worn for s in p.shapes) < 160
    part = {"id": "top.mine", "name": "Mine", "category": "top", "area": "torso", "shapes": [{"points": [[0, 0], [1, 0], [1, 1]], "tone": "base"}]}
    kept = CreatorPart.model_validate({**part, "garment": {
        "kind": "top", "neck": "v", "sleeve": "LONG!", "hem": 3, "fit": "loose", "flare": 9, "hood": True, "cargo": "yes", "note": "a secret", "len": "x" * 40,
    }})
    assert kept.garment == {"kind": "top", "neck": "v", "fit": "loose", "flare": 1, "hood": True}
    assert CreatorPart.model_validate({**part, "garment": {"kind": "cape", "neck": "v"}}).garment is None
    assert CreatorPart.model_validate({**part, "garment": "top"}).garment is None
    assert CreatorPart.model_validate(part).garment is None



def test_the_library_has_the_emotions_with_their_faces_and_bodies(client: TestClient) -> None:
    """R2: the starter set groups its poses and expressions by emotion, each at a level and in a variation; the six stances and the plain face stay."""
    lib = client.get("/api/character-library").json()
    assert lib["seedVersion"] >= 10
    assert len(lib["emotions"]) == 24 and lib["emotions"][0] == {"id": "happy", "name": "Happy", "words": ["content", "happy", "overjoyed"]}
    ids = {e["id"] for e in lib["emotions"]}
    faces = [e for e in lib["expressions"] if e["emotion"]]
    assert len(faces) == 72 and {e["variation"] for e in faces} == {"A"} and {e["level"] for e in faces} == {2, 5, 9} and {e["emotion"] for e in faces} == ids
    assert [e["id"] for e in lib["expressions"] if not e["emotion"]] == ["neutral"]
    bodies = [p for p in lib["poses"] if p["emotion"]]
    assert bodies and all(p["areas"] and p["variation"] in "BCD" and p["emotion"] in ids and 0 <= p["level"] <= 9 for p in bodies)
    assert [p["id"] for p in lib["poses"] if not p["emotion"]] == ["standing", "sitting", "walking", "crossed", "hips", "pointing"]
    # What the figure can do for them: the shoulders' raise, a face's tilt, nod and marks, eyes that look aside inside the white, and the passing marks.
    assert any(p["torso"].get("raise") for p in bodies) and any(e["nod"] for e in faces) and any(e["tilt"] for e in faces) and any("gaze" in e["moves"] for e in faces)
    marks = [p for p in lib["parts"] if p["passing"]]
    assert [p["id"] for p in marks] == ["marks.blush", "marks.tears", "marks.sweat"] and marks[0]["shapes"][0]["tint"] == {"color": "#d9534f", "mix": 0.2}
    assert {m for e in faces for m in e["marks"]} <= {p["id"] for p in lib["parts"]}
    eye = next(p for p in lib["parts"] if p["id"] == "eyes.almond")
    white = next(i for i, s in enumerate(eye["shapes"]) if s["slot"] == "white" and len(s["points"]) >= 10)
    assert sum(1 for s in eye["shapes"] if s["clip"] == white) >= 3 and {"gaze", "teeth"} <= set(lib["body"]["landmarks"])


def test_a_pose_a_face_and_a_look_keep_an_emotion_whole_or_not_at_all() -> None:
    """R2: an emotion, a level (0 to 9) and a variation (A to Z) go together; what does not read is none of it, never a refusal."""
    from app.storage.character_library_schema import CreatorEmotion, CreatorExpression, CreatorLook, CreatorPose

    pose = CreatorPose.model_validate({"id": "x", "emotion": "angry", "level": 7, "variation": "C", "areas": ["legs", "wings", "arms"], "torso": {"raise": 3, "lean": 2}})
    assert (pose.emotion, pose.level, pose.variation, pose.areas) == ("angry", 7, "C", ["arms", "legs"]) and pose.torso == {"raise": 1.5, "lean": 2}
    for bad in ({"level": 12}, {"variation": "c"}, {"variation": "AB"}, {"level": None}, {"emotion": ""}, {"level": 2.5}):
        odd = CreatorPose.model_validate({"id": "x", "emotion": "angry", "level": 7, "variation": "C", **bad})
        assert (odd.emotion, odd.level, odd.variation) == (None, None, None)
    assert CreatorPose.model_validate({"id": "standing"}).areas == []
    face = CreatorExpression.model_validate({"id": "f", "moves": {"gaze": [0.05, 0]}, "tilt": 90, "nod": 0.5, "marks": ["marks.blush", "marks.blush", 3], "emotion": "shy", "level": 5, "variation": "A"})
    assert (face.tilt, face.nod, face.marks, face.emotion, face.level) == (45, 0.1, ["marks.blush"], "shy", 5)
    plain = CreatorExpression.model_validate({"id": "f", "tilt": 0, "nod": "far"})
    assert (plain.tilt, plain.nod, plain.marks, plain.emotion) == (None, None, [], None)
    assert CreatorEmotion.model_validate({"id": "e", "name": "  Wistful  ", "words": ["a  little", 5]}).model_dump() == {"id": "e", "name": "Wistful", "words": ["a little", "", ""]}
    # A look's emotion: an id and a level, with the face alone where the variation does not read.
    assert CreatorLook.model_validate({"emotion": {"id": "angry", "level": 8, "variation": "D"}}).emotion == {"id": "angry", "level": 8, "variation": "D"}
    assert CreatorLook.model_validate({"emotion": {"id": "angry", "level": 8, "variation": "zz"}}).emotion == {"id": "angry", "level": 8, "variation": "A"}
    for bad in ({"id": "angry", "level": 12}, {"level": 3}, {"id": "not an id!", "level": 3}, "angry", None):
        assert CreatorLook.model_validate({"emotion": bad}).emotion is None
    assert CreatorLook.model_validate({}).emotion is None
    shape = CreatorShape.model_validate({"points": [[0, 0], [1, 0], [1, 1]], "clip": 2, "tint": {"color": "#D9534F", "mix": 4}})
    assert shape.clip == 2 and shape.tint == {"color": "#d9534f", "mix": 1}
    odd_shape = CreatorShape.model_validate({"points": [[0, 0], [1, 0], [1, 1]], "clip": -1, "tint": {"color": "red"}})
    assert odd_shape.clip is None and odd_shape.tint is None
    assert CreatorPart.model_validate({"id": "p", "category": "marks", "area": "head", "passing": "yes"}).passing is False


def test_the_admin_draft_of_emotions_is_published_by_kind(client: TestClient) -> None:
    """R2: the admin's layer keeps emotions added, changed and taken out, as it does poses; a face or a body made for one is a pose or an expression."""
    draft = client.put("/api/character-library/draft", json={
        "emotions": [{"id": "wistful", "name": "Wistful", "words": ["a little wistful", "wistful"]}, {"id": "angry", "name": "Angry", "words": ["cross", "angry", "livid"]}, {"id": "no id!", "name": "Odd"}],
        "removedEmotions": ["bored", "nothing", "bored"],
        "expressions": [{"id": "wistful.5A", "name": "Wistful 5", "moves": {"browIn": [0, -0.02], "gaze": [0.03, 0.01]}, "tilt": 4, "emotion": "wistful", "level": 5, "variation": "A"}],
        "poses": [{"id": "wistful.6B", "name": "A hand to the cheek", "angles": {"shoulderR": 12}, "emotion": "wistful", "level": 6, "variation": "B", "areas": ["arms", "hands"]}],
    }).json()
    assert [e["id"] for e in draft["emotions"]] == ["wistful", "angry"] and draft["removedEmotions"] == ["bored"]
    assert draft["emotions"][0]["words"] == ["a little wistful", "wistful", ""]
    assert draft["expressions"][0]["tilt"] == 4 and draft["poses"][0]["areas"] == ["arms", "hands"]
    # Writers have the published ones until a publish; naming only emotions publishes those and nothing else.
    assert len(client.get("/api/character-library").json()["emotions"]) == 24
    editor = client.post("/api/character-library/publish", json={"emotions": ["wistful", "bored"]}).json()
    ids = [e["id"] for e in editor["library"]["emotions"]]
    assert ids[-1] == "wistful" and "bored" not in ids and len(ids) == 24
    assert [e["id"] for e in editor["draft"]["emotions"]] == ["angry"] and editor["draft"]["removedEmotions"] == []
    assert [e["id"] for e in editor["draft"]["expressions"]] == ["wistful.5A"] and not any(e["id"] == "wistful.5A" for e in editor["library"]["expressions"])
    # A face and a body taken out with their emotion stay in the library (in no emotion a writer sees).
    assert any(p["emotion"] == "bored" for p in editor["library"]["poses"])
    editor = client.post("/api/character-library/publish", json={}).json()
    assert next(e for e in editor["library"]["emotions"] if e["id"] == "angry")["words"] == ["cross", "angry", "livid"]
    assert any(e["id"] == "wistful.5A" and e["emotion"] == "wistful" for e in editor["library"]["expressions"]) and any(p["id"] == "wistful.6B" for p in editor["library"]["poses"])
    assert editor["draft"] == EMPTY_LAYER
