"""Forms (slice 9f-3): an axis's kind (a blend axis's forms move the shapes' points, kept as keys on the shapes; a swap axis is written as before), the shapes a form owns
(the locks of a hairstyle), more room for keys on a shape, and the seed: the templates' starter forms and the hairstyles part, hung from the head."""

from app.storage import body_templates
from app.storage.schema import MODEL_MORPHS_MAX, ModelAxis, ModelForm, ModelShape

PTS = [{"x": 0, "y": 0, "m": "s"}, {"x": 10, "y": 0, "m": "s"}, {"x": 10, "y": 10, "m": "s"}]


def _axis(**extra):
    return ModelAxis.model_validate({"id": "shape", "name": "Shape", "options": [{"id": "almond", "name": "Almond"}, {"id": "round", "name": "Round"}], **extra})


def test_a_blend_axis_keeps_its_kind_and_a_swap_axis_is_written_as_before():
    assert _axis(kind="blend").kind == "blend"
    assert _axis(kind="blend").model_dump(mode="json")["kind"] == "blend"
    for kind in (None, "swap", "morph", 3):
        a = _axis(kind=kind)
        assert a.kind is None
        assert "kind" not in a.model_dump(mode="json")
    assert "kind" not in _axis().model_dump(mode="json")


def test_a_form_owns_shapes_once_each_by_id_and_says_so_only_when_it_owns_some():
    f = ModelForm.model_validate({"id": "bob", "own": ["fringe", "back", "fringe", "bad id", 4]})
    assert f.own == ["fringe", "back"]
    assert f.model_dump(mode="json")["own"] == ["fringe", "back"]
    for own in (None, [], "fringe"):
        g = ModelForm.model_validate({"id": "crop", "own": own})
        assert g.own is None
        assert "own" not in g.model_dump(mode="json")


def test_a_shape_keeps_up_to_64_sets_of_moves_with_a_blend_form_s_keys_among_them():
    assert MODEL_MORPHS_MAX == 64
    keys = {f"f.o_eyes.shape.f{i}.f": [[1, 0]] * 3 for i in range(70)}
    s = ModelShape.model_validate({"id": "s", "pts": PTS, "morphs": keys})
    assert len(s.morphs) == 64
    assert "f.o_eyes.shape.f0.f" in s.morphs


def test_the_templates_carry_blend_forms_for_the_face_read_off_their_own_faces():
    for summary in body_templates.list_templates().templates:
        t = body_templates.get_template(summary.id)
        axes = {o.id: o.axes for o in t.content.objects if o.axes}
        assert {k: [(a.id, a.kind, [f.name for f in a.options]) for a in v] for k, v in axes.items()} == {
            "o_eyes": [("shape", "blend", ["Almond", "Round", "Hooded", "Monolid"])],
            "o_brows": [("weight", "blend", ["Natural", "Fine", "Heavy"])],
            "o_nose": [("shape", "blend", ["Straight", "Button", "Aquiline"])],
            "o_mouth": [("shape", "blend", ["Natural", "Thin", "Full", "Wide", "Bow"])],
        }
        shapes = {s.id: s for s in t.content.shapes}
        assert "f.o_eyes.shape.round.f" in shapes["scleraL"].morphs
        # the aquiline nose is drawn at the side too
        assert "f.o_nose.shape.aquiline.f.a90" in shapes["bridge"].morphs


def test_the_hairstyles_part_hangs_from_the_head_with_its_styles_owning_their_locks():
    parts = {p.id: p for p in body_templates.list_parts().parts}
    hair = parts["hairstyles"]
    assert (hair.layer, hair.parent) == ("hair", "head")
    style = hair.axes[0]
    assert style.kind is None and style.initial == "bob"
    assert [f.name for f in style.options] == ["Crop", "Bob", "Long", "Curls"]
    ids = {s.id for s in hair.shapes}
    owned = [sid for f in style.options for sid in f.own or []]
    assert sorted(owned) == sorted(ids)
    # the back layer behind every part of the body, the front over the face
    z = {s.id: s.z for s in hair.shapes}
    assert z["bobBack"] < 2 < z["bobFringe"]
    # the parts the menu had before are still there
    assert {"head", "eye", "hair"} <= set(parts)
