"""Global (not project-scoped) storage for the character models, the admin-designed assets of the art mannequin (see schema.py, "Character models").
Lives at %APPDATA%\\Scriblr\\character-models.json, a sibling of presets.json (and, for the models a writer designs, my-models.json: the same catalog in a second library,
see MY_LIBRARY), and reuses the same atomic-write / quarantine-on-corruption helpers
of project_store. The shape of this module is the shape of presets_store: each model has a draft (autosaved from the admin page) and, once
published, a frozen copy; publishing, unpublishing, discarding and bringing back an earlier version are whole-model operations, and nothing here
ever touches a project or a character.
"""

import hashlib
import json
import os
import sys
import threading
from datetime import datetime
from pathlib import Path
from typing import Callable, Optional

from . import project_store
from .schema import (
    CHARACTER_MODELS_SCHEMA_VERSION,
    MODEL_CHAIN_MAX,
    MODEL_COPY_MAX_BYTES,
    MODEL_HISTORY_MAX,
    MODEL_LINKS_MAX,
    MODEL_MEMBERS_MAX,
    MODEL_SHADES_MAX,
    ModelCatalog,
    ModelContent,
    ModelDraftList,
    ModelEntry,
    ModelShape,
    PublishedModel,
    PublishedModelList,
    PublishedModelOut,
    WriterModelLimits,
    utcnow,
)

_lock = threading.RLock()


class UnknownModelError(ValueError):
    """No model has this id."""


class UnknownVersionError(ValueError):
    """The model has no such published version."""


class NotPublishedError(ValueError):
    """The operation needs a published copy and the model has none."""


class PublishRefusedError(ValueError):
    """The draft cannot be published as it is; the message says what to fix."""


class BasicModelPresentError(ValueError):
    """The catalog already has the basic model."""


class InvalidModelIdError(ValueError):
    """A model of the writer's library has an id that does not start with MY_ID_PREFIX."""


class LibraryFullError(ValueError):
    """The writer's library would hold more models than the admin allows."""


# Two libraries share one shape. The admin's catalog holds the models Scriblr ships and the ones the admin designs; the writer's library holds the models a writer designs
# for themselves (the Characters console's Models section). Both are published as numbered versions and a character copies a published model into its project, so a
# model id must say which library it is from: the writer's ids all start with MY_ID_PREFIX, and the catalog's never do.
ADMIN_LIBRARY = "character-models.json"
MY_LIBRARY = "my-models.json"
MY_ID_PREFIX = "my-"


def _models_path(root: Path, library: str = ADMIN_LIBRARY) -> Path:
    return root / library


# ---- the limits the admin sets for the writer's own models (phase 7b) ----

WRITER_LIMITS_FILE = "my-models-limits.json"


def load_writer_limits(root: Path) -> WriterModelLimits:
    """The limits for the writer's own models: every limit at its ceiling (the admin's own limit) until the admin sets one. A file that cannot be read is put aside and the
    ceilings apply, so a writer is never locked out of the designer by it."""
    with _lock:
        path = root / WRITER_LIMITS_FILE
        if not path.exists():
            return WriterModelLimits()
        try:
            return project_store._read_shard(path, WriterModelLimits)
        except project_store.ShardCorruptError:
            return WriterModelLimits()


def save_writer_limits(root: Path, limits: WriterModelLimits) -> WriterModelLimits:
    with _lock:
        project_store._write_shard(root, root / WRITER_LIMITS_FILE, limits)
        return limits


def _published(version: int, content: ModelContent, at: Optional[datetime] = None) -> PublishedModel:
    return PublishedModel(version=version, publishedAt=at or utcnow(), content=content.model_copy(deep=True))


def default_catalog() -> ModelCatalog:
    """The catalog a missing file starts as: empty. The basic adult is added by `seed_on_first_start`, not here, so a catalog that is read is never changed behind the
    admin's back."""
    return ModelCatalog()


def load_models(root: Path, library: str = ADMIN_LIBRARY) -> ModelCatalog:
    with _lock:
        path = _models_path(root, library)
        if not path.exists():
            catalog = default_catalog()
            save_models(root, catalog, library)
            return catalog
        return project_store._read_shard(path, ModelCatalog)


def save_models(root: Path, catalog: ModelCatalog, library: str = ADMIN_LIBRARY) -> None:
    catalog.schemaVersion = CHARACTER_MODELS_SCHEMA_VERSION
    project_store._write_shard(root, _models_path(root, library), catalog)


def _mutate(root: Path, change: Callable[[ModelCatalog], None], library: str = ADMIN_LIBRARY) -> ModelCatalog:
    with _lock:
        catalog = load_models(root, library)
        change(catalog)
        save_models(root, catalog, library)
        return catalog


def _entry(catalog: ModelCatalog, model_id: str) -> ModelEntry:
    for entry in catalog.models:
        if entry.id == model_id:
            return entry
    raise UnknownModelError(f"no model {model_id!r}")


def copy_bytes(content: ModelContent) -> int:
    """The size of a character's copy of this model: its serialized content (compact JSON), in bytes."""
    return len(json.dumps(content.model_dump(mode="json"), separators=(",", ":"), ensure_ascii=False).encode("utf-8"))


def save_drafts(root: Path, body: ModelDraftList, library: str = ADMIN_LIBRARY) -> ModelCatalog:
    """Replace the drafts, in the order given. A model already in the catalog keeps its published copy and history; one left out is deleted
    (with its published copy); a new id starts as an unpublished draft. A writer's library takes only ids that start with MY_ID_PREFIX."""
    if library == MY_LIBRARY:
        for item in body.models:
            if not item.id.startswith(MY_ID_PREFIX):
                raise InvalidModelIdError(f"a model of the writer's library has an id that starts with {MY_ID_PREFIX!r}, not {item.id!r}")
    most = load_writer_limits(root).models if library == MY_LIBRARY else None

    def change(catalog: ModelCatalog) -> None:
        # a library over a limit the admin has lowered can still be saved, as long as it does not grow
        if most is not None and len(body.models) > most and len(body.models) > len(catalog.models):
            raise LibraryFullError(f"Your library is full: the admin allows at most {most} model{'' if most == 1 else 's'}. Delete one before adding another.")
        existing = {e.id: e for e in catalog.models}
        entries: list[ModelEntry] = []
        for item in body.models:
            entry = existing.get(item.id)
            if entry is None:
                entry = ModelEntry(id=item.id, draft=item.draft)
            else:
                entry.draft = item.draft
            entries.append(entry)
        catalog.models = entries

    return _mutate(root, change, library)


def _label(name: str, ident: str) -> str:
    return name or ident


def _has_cycle(parents: dict[str, Optional[str]]) -> Optional[str]:
    """The id of a group on a cycle of parents, or None."""
    for start in parents:
        seen = {start}
        cur = parents.get(start)
        while cur is not None and cur in parents:
            if cur in seen:
                return cur
            seen.add(cur)
            cur = parents.get(cur)
    return None


def _ancestors(parents: dict[str, Optional[str]], group_id: str) -> list[str]:
    """The groups above this one, nearest first (a cycle is cut short)."""
    chain: list[str] = []
    cur = parents.get(group_id)
    while cur is not None and cur in parents and cur not in chain and cur != group_id:
        chain.append(cur)
        cur = parents.get(cur)
    return chain


def _outline_size(shapes: dict[str, ModelShape], shape: ModelShape) -> int:
    """How many points a shape's outline has: a twin has as many as the shape it mirrors, a shape that follows its class's template (and has no points of
    its own) as many as the template's shape."""
    src = shapes.get(shape.mirrorOf) if shape.mirrorOf else None
    if src is not None and src.mirrorOf is None:
        return len(src.pts)
    if shape.copyOf and not shape.pts:
        tpl = shapes.get(shape.copyOf)
        if tpl is not None and tpl.copyOf is None:
            return len(tpl.pts)
    # a clone (Z4) has its original's outline
    if shape.cloneOf and not shape.pts:
        original = shapes.get(shape.cloneOf)
        if original is not None and original.cloneOf is None and original.mirrorOf is None:
            return len(original.pts)
    return len(shape.pts)


def _rig_faults(content: ModelContent, parents: dict[str, Optional[str]], circular: bool, owner: dict[str, str], holder: dict[str, str]) -> list[str]:
    """What the rig (phase 2) must not have when published: a pivot chain over the limit, an anchor or a slider that points at something that is
    not there. The front end makes the same checks (modelContent.publishFaults) in the same words."""
    faults: list[str] = []
    shapes = {s.id: s for s in content.shapes}
    group_ids = {g.id for g in content.groups}
    range_ids = {r.id for r in content.ranges}
    if not circular:
        for g in content.groups:
            depth = len(_ancestors(parents, g.id)) + 1
            if depth > MODEL_CHAIN_MAX:
                faults.append(f"Group {_label(g.name, g.id)} is {depth} levels deep; a pivot chain may have at most {MODEL_CHAIN_MAX}.")
    for g in content.groups:
        a = g.attach
        if a is None:
            continue
        name = _label(g.name, g.id)
        target = shapes.get(a.shape)
        if g.parent is None:
            faults.append(f"Group {name} is attached to a shape but has no parent group.")
        elif target is None:
            faults.append(f"Group {name} is attached to a shape that does not exist.")
        else:
            home = holder.get(owner.get(a.shape, ""), "")
            if home not in _ancestors(parents, g.id):
                faults.append(f"Group {name} is attached to a shape that is not in its parent group or one above it.")
            if a.kind == "point" and a.i >= _outline_size(shapes, target):
                faults.append(f"Group {name} is attached to a point that does not exist.")
            if a.kind in ("edge", "range") and a.i >= _outline_size(shapes, target):
                faults.append(f"Group {name} is attached to an edge that does not exist.")
        if a.kind == "range" and (a.slider is None or a.slider not in range_ids):
            faults.append(f"Group {name} is attached along a slider that does not exist.")
    for r in content.ranges:
        name = _label(r.name, r.id)
        for d in r.drives:
            if d.kind in ("turn", "yaw", "pitch") and d.group not in group_ids:
                faults.append(f"Slider {name} turns a group that does not exist.")
            elif d.kind == "scale" and d.target != "model" and not ((d.target == "group" and d.id in group_ids) or (d.target == "shape" and d.id in shapes)):
                faults.append(f"Slider {name} scales something that does not exist.")
            elif d.kind == "scale" and d.target == "shape" and shapes[d.id or ""].mirrorOf:
                faults.append(f"Slider {name} scales a twin; scale the original instead.")
            elif d.kind in ("points", "bend", "fall") and d.shape not in shapes:
                faults.append(f"Slider {name} moves a shape that does not exist.")
            elif d.kind in ("points", "bend", "fall") and shapes[d.shape or ""].mirrorOf:
                faults.append(f"Slider {name} moves a shape that is a twin; move the original instead.")
            elif d.kind == "points" and any(m.i >= len(shapes[d.shape or ""].pts) for m in d.moves):
                faults.append(f"Slider {name} moves a point of {_label(shapes[d.shape or ''].name, d.shape or '')} that is no longer there. Record it again.")
    return faults


def _pair_faults(content: ModelContent) -> list[str]:
    """Twins (shapes, objects and groups that mirror another): the original must be there and must not be a twin itself."""
    faults: list[str] = []
    for kind, items in (("Shape", content.shapes), ("Object", content.objects), ("Group", content.groups)):
        by_id = {i.id: i for i in items}
        article = "an" if kind == "Object" else "a"
        for i in items:
            src = i.mirrorOf
            if not src:
                continue
            name = _label(i.name, i.id)
            if src == i.id:
                faults.append(f"{kind} {name} is a twin of itself.")
            elif src not in by_id:
                faults.append(f"{kind} {name} is a twin of {article} {kind.lower()} that does not exist.")
            elif by_id[src].mirrorOf:
                faults.append(f"{kind} {name} is a twin of a twin.")
    return faults


def _link_faults(content: ModelContent) -> list[str]:
    """Point links, looseness and back outlines: what they point at must be there, links must not go round in a circle, and there are at most
    MODEL_LINKS_MAX of them."""
    faults: list[str] = []
    shapes = {s.id: s for s in content.shapes}
    range_ids = {r.id for r in content.ranges}
    depends: dict[str, set[str]] = {}
    links = 0
    for s in content.shapes:
        name = _label(s.name, s.id)
        for p in s.pts:
            b = p.bind
            if b is None:
                continue
            links += 1
            target = shapes.get(b.s)
            if b.s == s.id:
                faults.append(f"Shape {name} has a point linked to its own shape.")
            elif target is None:
                faults.append(f"Shape {name} has a point linked to a shape that does not exist.")
            else:
                depends.setdefault(s.id, set()).add(b.s)
                size = _outline_size(shapes, target)
                if b.kind == "point" and b.i >= size:
                    faults.append(f"Shape {name} has a point linked to a point that does not exist.")
                elif b.kind == "edge" and b.e >= size:
                    faults.append(f"Shape {name} has a point linked to an edge that does not exist.")
        if s.loose is not None and s.loose not in range_ids:
            faults.append(f"Shape {name} takes its looseness from a slider that does not exist.")
        if s.back is not None and len(s.back) < 3:
            faults.append(f"Shape {name} has a back outline of fewer than 3 points.")
    for s in content.shapes:
        seen: set[str] = set()
        stack = list(depends.get(s.id, ()))
        while stack:
            cur = stack.pop()
            if cur == s.id:
                faults.append(f"The point links of shape {_label(s.name, s.id)} go round in a circle.")
                break
            if cur in seen:
                continue
            seen.add(cur)
            stack.extend(depends.get(cur, ()))
    if links > MODEL_LINKS_MAX:
        faults.append(f"A model may have at most {MODEL_LINKS_MAX} point links.")
    return faults


def _skin_faults(content: ModelContent, parents: dict[str, Optional[str]], owner: dict[str, str], holder: dict[str, str]) -> list[str]:
    """Skin weights (phase O1): a shape follows groups that are there and not its own, a twin is skinned as its original is (it has no weights of its own), and a shape is
    not skinned to a group that hangs from it (that group's anchor would wait for the shape, and the shape for the group). The front end says the same (skinFaults)."""
    faults: list[str] = []
    groups = {g.id: g for g in content.groups}
    for s in content.shapes:
        if not s.skin:
            continue
        name = _label(s.name, s.id)
        if s.mirrorOf:
            faults.append(f"Shape {name} is a twin and has skin weights of its own: skin the original instead.")
            continue
        home = holder.get(owner.get(s.id, ""), "")
        for sk in s.skin:
            if sk.g not in groups:
                faults.append(f"Shape {name} is skinned to a group that does not exist.")
            elif sk.g == home:
                faults.append(f"Shape {name} is skinned to its own group.")
            elif any(groups[g].attach is not None and groups[g].attach.shape == s.id for g in [sk.g, *_ancestors(parents, sk.g)] if g in groups):
                faults.append(f"Shape {name} is skinned to a group that hangs from it.")
    return faults


def _turn_faults(content: ModelContent) -> list[str]:
    """Turning (phase A1): an object lies on a shape that is there and not its own. The front end says the same (turnFaults)."""
    faults: list[str] = []
    shapes = {s.id for s in content.shapes}
    for o in content.objects:
        if o.wrap is None:
            continue
        if o.wrap not in shapes:
            faults.append(f"Object {_label(o.name, o.id)} lies on a shape that does not exist.")
        elif o.wrap in o.shapes:
            faults.append(f"Object {_label(o.name, o.id)} lies on one of its own shapes.")
    return faults


def _form_faults(content: ModelContent) -> list[str]:
    """Forms (phase 3): a form may only change shapes of its own object, never a twin's, and an outline is empty (the shape is hidden in that form) or has at
    least three points; on an axis that carries what follows it (phase O8) an outline has as many points as the shape's own. The front end makes the same checks
    in the same words (modelContent.formFaults)."""
    faults: list[str] = []
    shapes = {s.id: s for s in content.shapes}
    for o in content.objects:
        obj = _label(o.name, o.id)
        own = set(o.shapes)
        for axis in o.axes:
            if axis.initial not in {f.id for f in axis.options}:
                faults.append(f"Axis {_label(axis.name, axis.id)} of object {obj} has a default form that does not exist.")
            for form in axis.options:
                name = _label(form.name, form.id)
                for ov in form.ovr:
                    shape = shapes.get(ov.shape)
                    if ov.shape not in own or shape is None:
                        faults.append(f"Form {name} of {obj} changes a shape that is not in the object.")
                    elif shape.mirrorOf:
                        faults.append(f"Form {name} of {obj} changes a twin; change the original instead.")
                    elif 0 < len(ov.pts) < 3:
                        faults.append(f"Form {name} of {obj} has an outline of fewer than 3 points for shape {_label(shape.name, shape.id)}.")
                    elif axis.carry and len(ov.pts) >= 3 and len(shape.pts) >= 3 and len(ov.pts) != len(shape.pts):
                        faults.append(
                            f"Form {name} of {obj} carries what follows it, but its outline of shape {_label(shape.name, shape.id)} has {len(ov.pts)} points, not {len(shape.pts)}."
                        )
    return faults


def _class_faults(content: ModelContent) -> list[str]:
    """Classes (phase 3b): the template must be an ordinary object, a member must belong to a class that is there, a shape that follows another must be in a
    member and follow a shape of its class's template, and a class has at most MODEL_MEMBERS_MAX members. The front end makes the same checks in the same
    words (modelContent.classFaults)."""
    faults: list[str] = []
    objects = {o.id: o for o in content.objects}
    shapes = {s.id: s for s in content.shapes}
    classes = {c.id: c for c in content.classes}
    templates: dict[str, list[str]] = {}
    for c in content.classes:
        name = _label(c.name, c.id)
        tpl = objects.get(c.template)
        templates.setdefault(c.template, []).append(c.id)
        if tpl is None:
            faults.append(f"Class {name} has a template that does not exist.")
            continue
        if tpl.classOf:
            faults.append(f"Class {name} has a template that is a member of a class.")
        if tpl.mirrorOf:
            faults.append(f"Class {name} has a template that is a twin; use the original.")
        members = [o for o in content.objects if o.classOf == c.id]
        if len(members) > MODEL_MEMBERS_MAX:
            faults.append(f"Class {name} has more than {MODEL_MEMBERS_MAX} members.")
    for oid, owners in templates.items():
        if len(owners) > 1 and oid in objects:
            faults.append(f"Object {_label(objects[oid].name, oid)} is the template of more than one class.")
    for o in content.objects:
        if o.classOf and o.classOf not in classes:
            faults.append(f"Object {_label(o.name, o.id)} is a member of a class that does not exist.")
        elif o.classOf and classes[o.classOf].template == o.id:
            faults.append(f"Object {_label(o.name, o.id)} is a member of the class it is the template of.")
    member_of = {sid: o for o in content.objects if o.classOf for sid in o.shapes}
    for s in content.shapes:
        if not s.copyOf:
            continue
        name = _label(s.name, s.id)
        member = member_of.get(s.id)
        target = shapes.get(s.copyOf)
        cls = classes.get(member.classOf or "") if member is not None else None
        if member is None:
            faults.append(f"Shape {name} copies a shape but is not in a member of a class.")
        elif target is None:
            faults.append(f"Shape {name} copies a shape that does not exist.")
        elif cls is None or target.id not in (objects[cls.template].shapes if cls.template in objects else []):
            faults.append(f"Shape {name} copies a shape that is not in the template of its class.")
        elif target.mirrorOf:
            faults.append(f"Shape {name} copies a twin; copy the original.")
    return faults


def _style_choice_exists(content: ModelContent, key: str, value: str) -> bool:
    """Whether a style's form choice names an axis and form (or, for 'class:id', a member) that are there."""
    if key.startswith("class:"):
        return any(c.id == key[6:] for c in content.classes) and any(o.id == value and o.classOf == key[6:] for o in content.objects)
    classes = {c.id: c for c in content.classes}
    objects = {o.id: o for o in content.objects}
    for o in content.objects:
        if not key.startswith(o.id + "."):
            continue
        owner = o
        if o.classOf and o.classOf in classes:
            owner = objects.get(classes[o.classOf].template, o)
        axis_id = key[len(o.id) + 1:]
        if any(a.id == axis_id and any(f.id == value for f in a.options) for a in owner.axes):
            return True
    return False


def _preset_faults(content: ModelContent) -> list[str]:
    """Presets and styles: the sliders they set and the objects and groups they hide must be there, a style's scope must exist and the forms it chooses
    must be there."""
    faults: list[str] = []
    range_ids = {r.id for r in content.ranges}
    objects = {o.id: o for o in content.objects}
    thing_ids = set(objects) | {g.id for g in content.groups} | {p.id for p in content.patterns}   # a pattern is switched off like an object
    slots = {sl.id: sl for sl in content.slots}
    presets = {p.id: p for p in content.presets}
    for p in content.presets:
        name = _label(p.name, p.id)
        # a style of an object may also hide shapes of that object
        scope_object = objects.get(p.scope) if p.scope is not None else None
        hideable = thing_ids | set(scope_object.shapes if scope_object is not None else [])
        if any(k not in range_ids for k in p.values):
            faults.append(f"Preset {name} sets a slider that does not exist.")
        if any(h not in hideable for h in p.hidden):
            faults.append(f"Preset {name} hides something that does not exist.")
        if p.scope is not None and p.scope not in thing_ids:
            faults.append(f"Preset {name} belongs to something that does not exist.")
        if any(not _style_choice_exists(content, k, v) for k, v in p.forms.items()):
            faults.append(f"Preset {name} chooses a form that does not exist.")
        # phase D3a: the style of each object a variant turns on, the default colour of each slot it picks, the parts of a colour a style holds, the order of shapes
        if any(k not in objects or presets.get(v) is None or presets[v].scope != k for k, v in p.styles.items()):
            faults.append(f"Preset {name} turns on a style that does not exist.")
        if any(k not in slots or not any(c.id == v for c in slots[k].colours) for k, v in p.picks.items()):
            faults.append(f"Preset {name} picks a colour that does not exist.")
        if any(k not in slots for k in p.hsl):
            faults.append(f"Preset {name} locks a colour of a slot that does not exist.")
        if p.order and (scope_object is None or any(sid not in scope_object.shapes for sid in p.order)):
            faults.append(f"Preset {name} puts shapes in order that are not in its object.")
    return faults


def _state_faults(content: ModelContent) -> list[str]:
    """Group states (phase D3b; the frontend's stateFaults says the same words): an option that sets a slider, switches off a thing or chooses a form that is not there, and a
    twin group that has states of its own."""
    faults: list[str] = []
    range_ids = {r.id for r in content.ranges}
    thing_ids = {o.id for o in content.objects} | {g.id for g in content.groups} | {p.id for p in content.patterns}
    for g in content.groups:
        if g.mirrorOf and g.states:
            faults.append(f"Group {_label(g.name, g.id)} is a twin and has states of its own; give them to the original.")
        for st in g.states:
            for opt in st.options:
                name = f"{_label(opt.name, opt.id)} of state {_label(st.name, st.id)}"
                if any(k not in range_ids for k in opt.values):
                    faults.append(f"Option {name} sets a slider that does not exist.")
                if any(h not in thing_ids for h in opt.hidden):
                    faults.append(f"Option {name} switches off something that does not exist.")
                if any(not _style_choice_exists(content, k, v) for k, v in opt.forms.items()):
                    faults.append(f"Option {name} chooses a form that does not exist.")
    return faults


def _field_faults(content: ModelContent) -> list[str]:
    """Authored fields (phase D3c; the frontend's fieldFaults says the same words): a slider that changes a property of a shape, point, edge or object that is not there (or of a
    twin), and a fieldset whose owner, feature or sliders are not there or whose sliders do not change a property of its feature."""
    faults: list[str] = []
    shapes = {s.id: s for s in content.shapes}
    objects = {o.id: o for o in content.objects}
    groups = {g.id for g in content.groups}
    presets = {p.id for p in content.presets}
    ranges = {r.id: r for r in content.ranges}
    for r in content.ranges:
        name = _label(r.name, r.id)
        for d in r.drives:
            if d.kind != "prop":
                continue
            if d.feature == "object":
                if d.id not in objects:
                    faults.append(f"Slider {name} changes a property of an object that does not exist.")
                elif objects[d.id or ""].mirrorOf and d.prop != "z":
                    faults.append(f"Slider {name} changes a property of a twin object; change the original instead.")
                continue
            shape = shapes.get(d.shape or "")
            if shape is None:
                faults.append(f"Slider {name} changes a property of a shape that does not exist.")
            elif shape.mirrorOf and d.prop != "z":
                faults.append(f"Slider {name} changes a property of a twin; change the original instead.")
            elif d.feature in ("point", "edge") and d.i >= len(shape.pts):
                faults.append(f"Slider {name} changes {'a point' if d.feature == 'point' else 'an edge'} of {_label(shape.name, shape.id)} that is no longer there.")
    for fs in content.fieldsets:
        name = _label(fs.name, fs.id)
        owners = {"object": objects, "group": groups, "preset": presets}[fs.ownerKind]
        if fs.owner not in owners:
            faults.append(f"Fieldset {name} belongs to something that does not exist.")
        if fs.feature == "object":
            if fs.target not in objects:
                faults.append(f"Fieldset {name} is bound to an object that does not exist.")
            elif objects[fs.target].mirrorOf:
                faults.append(f"Fieldset {name} is bound to a twin object; bind the original.")
        else:
            shape = shapes.get(fs.target)
            if shape is None:
                faults.append(f"Fieldset {name} is bound to a shape that does not exist.")
            elif shape.mirrorOf:
                faults.append(f"Fieldset {name} is bound to a twin; bind the original.")
            elif fs.feature in ("point", "edge") and fs.i >= len(shape.pts):
                faults.append(f"Fieldset {name} is bound to {'a point' if fs.feature == 'point' else 'an edge'} that does not exist.")
        for rid in fs.ranges:
            r = ranges.get(rid)
            if r is None:
                faults.append(f"Fieldset {name} lists a slider that does not exist.")
            elif not any(
                d.kind == "prop" and d.feature == fs.feature and (d.id if fs.feature == "object" else d.shape) == fs.target and (fs.feature not in ("point", "edge") or d.i == fs.i)
                for d in r.drives
            ):
                faults.append(f"Slider {_label(r.name, r.id)} of fieldset {name} does not change a property of its feature.")
    return faults


def _pattern_faults(content: ModelContent) -> list[str]:
    """Patterns (phase D4; the frontend's patternFaults says the same words): a base or a mark that is not there or is a twin (a pattern is made on the originals, and the
    twins follow), and a mark that is the base itself."""
    faults: list[str] = []
    shapes = {s.id: s for s in content.shapes}
    for p in content.patterns:
        name = _label(p.name, p.id)
        base = shapes.get(p.base)
        if base is None:
            faults.append(f"Pattern {name} is on a shape that does not exist.")
        elif base.mirrorOf:
            faults.append(f"Pattern {name} is on a twin; put it on the original.")
        for mark in p.marks:
            m = shapes.get(mark)
            if m is None:
                faults.append(f"Pattern {name} has a mark that does not exist.")
            elif mark == p.base:
                faults.append(f"Pattern {name} has its own base as a mark.")
            elif m.mirrorOf:
                faults.append(f"Pattern {name} has a mark that is a twin; use the original.")
    return faults


def _wear_faults(content: ModelContent) -> list[str]:
    """What an object is worn under (phase 6b; the frontend's wearFaults says the same words): something that is not an object or a class, or the object itself."""
    faults: list[str] = []
    objects = {o.id for o in content.objects}
    classes = {k.id for k in content.classes}
    for o in content.objects:
        for target in o.under:
            if target == o.id:
                faults.append(f"Object {_label(o.name, o.id)} is worn under itself.")
            elif target not in objects and target not in classes:
                faults.append(f"Object {_label(o.name, o.id)} is worn under something that does not exist.")
    return faults


def _colour_faults(content: ModelContent) -> list[str]:
    """What is wrong with the colour of a model (the frontend's colourFaults says the same words)."""
    faults: list[str] = []
    slot_ids = {sl.id for sl in content.slots}
    genre_ids = {g.id for g in content.genres}
    for s in content.shapes:
        if s.slot is not None and s.slot not in slot_ids:
            faults.append(f"Shape {_label(s.name, s.id)} uses a colour slot that does not exist.")
    for sl in content.slots:
        for c in sl.colours:
            if any(g not in genre_ids for g in c.genres):
                faults.append(f"Colour {_label(c.name, c.id)} of slot {_label(sl.name, sl.id)} fits a genre that does not exist.")
        # slice 9f-4: the slot a slot follows, or is the accent of, is there
        if sl.follows is not None and sl.follows not in slot_ids:
            faults.append(f"Slot {_label(sl.name, sl.id)} follows a slot that does not exist.")
        if sl.accentOf is not None and sl.accentOf not in slot_ids:
            faults.append(f"Slot {_label(sl.name, sl.id)} is the accent of a slot that does not exist.")
    for o in content.objects:
        if any(k not in slot_ids for k in o.hsl):
            faults.append(f"Object {_label(o.name, o.id)} locks a colour of a slot that does not exist.")
        # slice 9f-5: a garment's parts are shapes of its own object
        if o.garment is not None and any(p.shape not in o.shapes for p in o.garment.parts):
            faults.append(f"Garment {_label(o.name, o.id)} names a shape it does not have.")
        for axis in o.axes:
            if any(g not in genre_ids for g in axis.genres):
                faults.append(f"Axis {_label(axis.name, axis.id)} of object {_label(o.name, o.id)} is rolled in a genre that does not exist.")
    return faults


def _paint_faults(content: ModelContent) -> list[str]:
    """What is wrong with the paint effects of a model (phase 4b; the frontend's paintFaults says the same words): a clip or a cut-out that points at
    nothing, a gradient to a slot that is not there, a form that changes the paint of a shape it should not, and too many shading shapes in an object."""
    faults: list[str] = []
    shapes = {s.id: s for s in content.shapes}
    slot_ids = {sl.id for sl in content.slots}
    range_ids = {r.id for r in content.ranges}
    object_ids = {o.id for o in content.objects}
    for s in content.shapes:
        name = _label(s.name, s.id)
        if s.opBy is not None and s.opBy.slider not in range_ids:
            faults.append(f"Shape {name} fades with a slider that does not exist.")
        if s.clip is not None:
            if s.clip == s.id:
                faults.append(f"Shape {name} is clipped to itself.")
            elif s.clip not in shapes:
                faults.append(f"Shape {name} is clipped to a shape that does not exist.")
        for target in s.cut:
            if target == s.id:
                faults.append(f"Shape {name} is cut by itself.")
            elif target not in shapes:
                faults.append(f"Shape {name} is cut by a shape that does not exist.")
        if s.grad is not None and s.grad.to is not None and s.grad.to not in slot_ids:
            faults.append(f"Shape {name} has a gradient to a colour slot that does not exist.")
        if s.over:
            if s.shade is None and not s.mirrorOf:
                faults.append(f"Shape {name} lies on other parts but is not a shading shape.")
            if any(o not in object_ids for o in s.over):
                faults.append(f"Shape {name} lies on a part that does not exist.")
    for o in content.objects:
        obj = _label(o.name, o.id)
        own = set(o.shapes)
        shading = sum(1 for sid in o.shapes if sid in shapes and shapes[sid].shade is not None and not shapes[sid].mirrorOf)
        if shading > MODEL_SHADES_MAX:
            faults.append(f"Object {obj} has more than {MODEL_SHADES_MAX} shading shapes.")
        for axis in o.axes:
            for form in axis.options:
                fname = _label(form.name, form.id)
                for look in form.looks:
                    shape = shapes.get(look.shape)
                    if look.shape not in own or shape is None:
                        faults.append(f"Form {fname} of {obj} changes the paint of a shape that is not in the object.")
                    elif shape.mirrorOf:
                        faults.append(f"Form {fname} of {obj} changes the paint of a twin; change the original instead.")
                    elif look.slot is not None and look.slot not in slot_ids:
                        faults.append(f"Form {fname} of {obj} paints shape {_label(shape.name, shape.id)} from a colour slot that does not exist.")
    return faults


def _hand_faults(content: ModelContent) -> list[str]:
    """Grip points (phase 5c; the frontend's handFaults says the same words): a grip on a group that is not there, a preset that holds with a grip that is not there."""
    faults: list[str] = []
    group_ids = {g.id for g in content.groups}
    grip_ids = {g.id for g in content.grips}
    for g in content.grips:
        if g.group is None or g.group not in group_ids:
            faults.append(f"Grip {_label(g.name, g.id)} is on a group that does not exist.")
    for p in content.presets:
        if p.grip is not None and p.grip not in grip_ids:
            faults.append(f"Preset {_label(p.name, p.id)} holds with a grip that does not exist.")
    return faults


def _pivot_faults(content: ModelContent) -> list[str]:
    """Pivot circles (shape types T3; the frontend's pivotFaults says the same words): a circle that turns about a pivot point that is not there."""
    pivot_ids = {p.id for p in content.pivots}
    return [f"Pivot circle {_label(s.name, s.id)} turns about a pivot point that does not exist." for s in content.shapes if s.pivot is not None and s.pivot.at not in pivot_ids]


def _mirror_faults(content: ModelContent) -> list[str]:
    """Mirrors (Z3; the frontend's mirrorFaults says the same words): a twin reflected across a shape that does not exist or is not symmetric."""
    symmetric = {s.id for s in content.shapes if s.sym is not None}
    faults: list[str] = []
    for o in content.objects:
        if o.mirrorLine is not None and o.mirrorLine.shape not in symmetric:
            faults.append(f"Object {_label(o.name, o.id)} is reflected across a shape that does not exist or is not symmetric.")
    for s in content.shapes:
        if s.mirrorLine is not None and s.mirrorLine.shape not in symmetric:
            faults.append(f"Shape {_label(s.name, s.id)} is reflected across a shape that does not exist or is not symmetric.")
    return faults


def _clone_faults(content: ModelContent) -> list[str]:
    """Clones (Z4; the frontend's cloneFaults says the same words): a clone of something that is not there, or of a clone, a mirror or a pivot circle; a shape in a clone
    object that is not a clone of one of its original's shapes; a clone shape with no place of its own outside a clone object."""
    shapes = {s.id: s for s in content.shapes}
    objects = {o.id: o for o in content.objects}
    owner = {sid: o for o in content.objects for sid in o.shapes}
    faults: list[str] = []
    for o in content.objects:
        if o.cloneOf is None:
            continue
        name = _label(o.name, o.id)
        original = objects.get(o.cloneOf)
        if original is None:
            faults.append(f"Object {name} is a clone of an object that does not exist.")
            continue
        if original.cloneOf is not None or original.mirrorOf is not None:
            faults.append(f"Object {name} is a clone of a clone or a mirror.")
        for sid in o.shapes:
            s = shapes.get(sid)
            if s is not None and (s.cloneOf is None or s.cloneOf not in original.shapes):
                faults.append(f"Shape {_label(s.name, s.id)} is in the clone {name} but is not a clone of one of its original's shapes.")
    for s in content.shapes:
        if s.cloneOf is None:
            continue
        name = _label(s.name, s.id)
        original = shapes.get(s.cloneOf)
        if original is None:
            faults.append(f"Shape {name} is a clone of a shape that does not exist.")
        elif original.cloneOf is not None or original.mirrorOf is not None or original.kind == "pivot":
            faults.append(f"Shape {name} is a clone of a clone, a mirror or a pivot circle.")
        home = owner.get(s.id)
        if s.cloneAt is None and (home is None or home.cloneOf is None):
            faults.append(f"Shape {name} is a clone with no place of its own outside a clone object.")
    return faults


def _proportion_faults(content: ModelContent) -> list[str]:
    """What is wrong with the skeleton, the fit of objects and the frames (phase 5a; the frontend's proportionFaults says the same words)."""
    faults: list[str] = []
    group_ids = {g.id for g in content.groups}
    twin_groups = {g.id for g in content.groups if g.mirrorOf}
    shapes = {s.id: s for s in content.shapes}
    bones = {b.id: b for b in content.bones}
    thing_ids = {o.id for o in content.objects} | group_ids
    for b in content.bones:
        name = _label(b.name, b.id)
        if b.start not in group_ids:
            faults.append(f"Bone {name} starts at a group that does not exist.")
        elif b.start in twin_groups:
            faults.append(f"Bone {name} starts at a twin group; use the original.")
        if b.end.kind == "group":
            if b.end.id not in group_ids:
                faults.append(f"Bone {name} ends at a group that does not exist.")
        elif b.end.id not in shapes:
            faults.append(f"Bone {name} ends at a shape that does not exist.")
        elif b.end.i >= _outline_size(shapes, shapes[b.end.id]):
            faults.append(f"Bone {name} ends at a point that does not exist.")
    for r in content.ranges:
        for d in r.drives:
            if d.kind == "length" and d.id not in bones:
                faults.append(f"Slider {_label(r.name, r.id)} changes the length of a bone that does not exist.")
            elif d.kind == "depth":
                bone = bones.get(d.id or "")
                if bone is None:
                    faults.append(f"Slider {_label(r.name, r.id)} turns a bone toward the viewer that does not exist.")
                elif d.group is not None and not any(g.id == d.group and g.mirrorOf == bone.start for g in content.groups):
                    faults.append(f"Slider {_label(r.name, r.id)} turns the twin of a bone toward the viewer, but {d.group} is not the twin of the group the bone starts at.")
    if content.headBone is not None and content.headBone not in bones:
        faults.append("The head bone does not exist.")
    for o in content.objects:
        if o.fit != "stretch":
            continue
        name = _label(o.name, o.id)
        if o.fitTo is None:
            faults.append(f"Object {name} stretches to a shape but has none chosen.")
        elif o.fitTo not in shapes:
            faults.append(f"Object {name} stretches to a shape that does not exist.")
        elif o.fitTo in o.shapes:
            faults.append(f"Object {name} stretches to a shape of its own.")
    for f in content.frames:
        if any(h not in thing_ids for h in f.hide):
            faults.append(f"Frame {_label(f.name, f.id)} hides something that does not exist.")
    return faults


def publish_faults(content: ModelContent) -> list[str]:
    """What stops this draft from being published, in plain words."""
    faults: list[str] = []
    if not content.name:
        faults.append("The model needs a name.")
    shape_ids = {s.id for s in content.shapes}
    object_ids = {o.id for o in content.objects}
    group_ids = {g.id for g in content.groups}
    for s in content.shapes:
        if len(s.pts) < 3 and not s.mirrorOf and not (s.copyOf and not s.pts) and not (s.cloneOf and not s.pts):
            faults.append(f"Shape {_label(s.name, s.id)} needs at least 3 points.")
    owner: dict[str, str] = {}
    for o in content.objects:
        for sid in o.shapes:
            if sid not in shape_ids:
                faults.append(f"Object {_label(o.name, o.id)} lists a shape that does not exist.")
            elif sid in owner and owner[sid] != o.id:
                faults.append(f"A shape is in more than one object ({_label(o.name, o.id)}).")
            else:
                owner[sid] = o.id
    holder: dict[str, str] = {}
    for g in content.groups:
        for oid in g.objects:
            if oid not in object_ids:
                faults.append(f"Group {_label(g.name, g.id)} lists an object that does not exist.")
            elif oid in holder and holder[oid] != g.id:
                faults.append(f"An object is in more than one group ({_label(g.name, g.id)}).")
            else:
                holder[oid] = g.id
        if g.parent is not None and g.parent not in group_ids:
            faults.append(f"Group {_label(g.name, g.id)} has a parent that does not exist.")
    parents = {g.id: g.parent for g in content.groups}
    loop = _has_cycle(parents)
    if loop is not None:
        faults.append("The groups are linked in a circle.")
    faults.extend(_rig_faults(content, parents, loop is not None, owner, holder))
    faults.extend(_pair_faults(content))
    faults.extend(_link_faults(content))
    faults.extend(_skin_faults(content, parents, owner, holder))
    faults.extend(_turn_faults(content))
    faults.extend(_form_faults(content))
    faults.extend(_class_faults(content))
    faults.extend(_preset_faults(content))
    faults.extend(_state_faults(content))
    faults.extend(_field_faults(content))
    faults.extend(_pattern_faults(content))
    faults.extend(_wear_faults(content))
    faults.extend(_colour_faults(content))
    faults.extend(_paint_faults(content))
    faults.extend(_proportion_faults(content))
    faults.extend(_hand_faults(content))
    faults.extend(_pivot_faults(content))
    faults.extend(_mirror_faults(content))
    faults.extend(_clone_faults(content))
    size = copy_bytes(content)
    if size > MODEL_COPY_MAX_BYTES:
        faults.append(f"A character's copy of this model would be {size // 1024} KB; the limit is {MODEL_COPY_MAX_BYTES // 1024} KB.")
    return faults


def writer_limit_faults(content: ModelContent, limits: WriterModelLimits) -> list[str]:
    """What stops a writer's own model from being published beyond what publish_faults says: it is over a limit the admin has set for the writer's models. The words are the
    front end's (writerLimits.ts), line for line."""
    faults: list[str] = []
    mine = "the limit for a model of your own is"
    for s in content.shapes:
        if len(s.pts) > limits.points:
            faults.append(f"Shape {_label(s.name, s.id)} has {len(s.pts)} points: {mine} {limits.points}.")
    for o in content.objects:
        if len(o.shapes) > limits.shapesPerObject:
            faults.append(f"Object {_label(o.name, o.id)} has {len(o.shapes)} shapes: {mine} {limits.shapesPerObject}.")
    for g in content.groups:
        if len(g.objects) > limits.objectsPerGroup:
            faults.append(f"Group {_label(g.name, g.id)} has {len(g.objects)} objects: {mine} {limits.objectsPerGroup}.")
    for count, most, what in ((len(content.shapes), limits.shapes, "shapes"), (len(content.objects), limits.objects, "objects"), (len(content.groups), limits.groups, "groups"), (len(content.ranges), limits.sliders, "sliders")):
        if count > most:
            faults.append(f"The model has {count} {what}: {mine} {most}.")
    size = copy_bytes(content)
    # past the admin's own limit publish_faults has said so already
    if limits.copyKb * 1024 < size <= MODEL_COPY_MAX_BYTES:
        faults.append(f"A character's copy of this model would be {size // 1024} KB; {mine} {limits.copyKb} KB.")
    return faults


def publish_model(root: Path, model_id: str, library: str = ADMIN_LIBRARY) -> ModelCatalog:
    """Freeze the draft as the next published version. The one published until now moves to the history."""

    def change(catalog: ModelCatalog) -> None:
        entry = _entry(catalog, model_id)
        faults = publish_faults(entry.draft)
        if library == MY_LIBRARY:
            faults.extend(writer_limit_faults(entry.draft, load_writer_limits(root)))
        if faults:
            raise PublishRefusedError(" ".join(faults))
        for other in catalog.models:
            if other.id != model_id and other.published and other.published.content.name.casefold() == entry.draft.name.casefold():
                raise PublishRefusedError(f"Another model is already published as {other.published.content.name!r}. Rename this one first.")
        if entry.published:
            entry.history = [entry.published, *entry.history][:MODEL_HISTORY_MAX]
        entry.published = _published(entry.nextVersion, entry.draft)
        entry.nextVersion += 1

    return _mutate(root, change, library)


def unpublish_model(root: Path, model_id: str, library: str = ADMIN_LIBRARY) -> ModelCatalog:
    """Take the model out of the Writer's editor. Its versions are kept, and numbering carries on from them."""

    def change(catalog: ModelCatalog) -> None:
        entry = _entry(catalog, model_id)
        if not entry.published:
            raise NotPublishedError("The model is not published.")
        entry.history = [entry.published, *entry.history][:MODEL_HISTORY_MAX]
        entry.published = None

    return _mutate(root, change, library)


def discard_changes(root: Path, model_id: str, library: str = ADMIN_LIBRARY) -> ModelCatalog:
    """Put the draft back to the published copy. A model with no published copy has nothing to go back to, so it is cleared to a blank
    model that keeps its name."""

    def change(catalog: ModelCatalog) -> None:
        entry = _entry(catalog, model_id)
        if entry.published:
            entry.draft = entry.published.content.model_copy(deep=True)
        else:
            entry.draft = ModelContent(name=entry.draft.name)

    return _mutate(root, change, library)


def restore_version(root: Path, model_id: str, version: int, library: str = ADMIN_LIBRARY) -> ModelCatalog:
    """Bring an earlier published version into the draft (it is not published again until Publish)."""

    def change(catalog: ModelCatalog) -> None:
        entry = _entry(catalog, model_id)
        versions = [v for v in ([entry.published] if entry.published else []) + entry.history if v.version == version]
        if not versions:
            raise UnknownVersionError(f"the model has no version {version}")
        entry.draft = versions[0].content.model_copy(deep=True)

    return _mutate(root, change, library)


def published_models(root: Path, library: str = ADMIN_LIBRARY) -> PublishedModelList:
    """The models the Writer's editor can offer: those with a published copy, in the catalog's order."""
    catalog = load_models(root, library)
    return PublishedModelList(models=[
        PublishedModelOut(id=e.id, version=e.published.version, publishedAt=e.published.publishedAt, content=e.published.content)
        for e in catalog.models if e.published
    ])


def find_published(root: Path, model_id: str) -> Optional[PublishedModelOut]:
    """The published copy of a model from either library (the writer's ids start with MY_ID_PREFIX, so they never meet the catalog's), or None."""
    library = MY_LIBRARY if model_id.startswith(MY_ID_PREFIX) else ADMIN_LIBRARY
    return next((m for m in published_models(root, library).models if m.id == model_id), None)


# ---- the model that comes with the app ----

BASIC_MODEL_ID = "basic"
_SEEDED_MARKER = "character-models.seeded"
# The key of the bundled basic model last put into the catalog (phase O4a): a newer build that bundles another basic model publishes it once, as the next version.
_BASIC_VERSION_MARKER = "character-models.basic-version"


def _seed_path() -> Path:
    """The basic adult as data (generated from the old portrait engine and the mockup by frontend/scripts/seed-model): next to the app's code, or in the bundle."""
    if hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS) / "app" / "seed" / "basic_model.json"  # type: ignore[attr-defined]
    return Path(__file__).resolve().parent.parent / "seed" / "basic_model.json"


def basic_model_content() -> ModelContent:
    return ModelContent.model_validate(json.loads(_seed_path().read_text(encoding="utf-8")))


def add_basic_model(root: Path) -> ModelCatalog:
    """Add the basic adult to the catalog as a draft and publish it (when its name is free: another published model with the same name leaves it a draft, which
    the admin can rename and publish). Raises BasicModelPresentError when it is there already."""
    content = basic_model_content()

    def change(catalog: ModelCatalog) -> None:
        if any(e.id == BASIC_MODEL_ID for e in catalog.models):
            raise BasicModelPresentError("The basic model is already here.")
        entry = ModelEntry(id=BASIC_MODEL_ID, draft=content)
        catalog.models.append(entry)
        taken = any(o.published and o.published.content.name.casefold() == content.name.casefold() for o in catalog.models if o.id != BASIC_MODEL_ID)
        if not taken and not publish_faults(content):
            entry.published = _published(entry.nextVersion, content)
            entry.nextVersion += 1

    return _mutate(root, change)


def seed_on_first_start(root: Path) -> bool:
    """On the first start of a build that has the basic model: a catalog that has no model (a fresh install) gets it, published; a catalog that has models is left alone
    (the admin offers it with a button). Either way it is done once: a marker is left, so a model the admin deletes does not come back. True when it was added."""
    marker = root / _SEEDED_MARKER
    with _lock:
        if marker.exists():
            return False
        added = False
        if not load_models(root).models:
            add_basic_model(root)
            _record_basic(root, _content_key(basic_model_content()))
            added = True
        marker.write_text("done", encoding="utf-8")
        return added


# ---- a newer basic model (phase O4a) ----


def _content_key(content: ModelContent) -> str:
    """A short key of a model's content: the same content (as the schema reads it) always gives the same key."""
    raw = json.dumps(content.model_dump(mode="json"), sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def _same(a: ModelContent, b: ModelContent) -> bool:
    return a.model_dump(mode="json") == b.model_dump(mode="json")


def _applied_basic(root: Path) -> Optional[str]:
    marker = root / _BASIC_VERSION_MARKER
    try:
        return marker.read_text(encoding="utf-8").strip() or None
    except OSError:
        return None


def _record_basic(root: Path, key: str) -> None:
    (root / _BASIC_VERSION_MARKER).write_text(key, encoding="utf-8")


def _put_basic(catalog: ModelCatalog, content: ModelContent) -> None:
    """The bundled basic model as the basic model's draft and, when it may be published, its next published version (the one before goes to the history)."""
    entry = _entry(catalog, BASIC_MODEL_ID)
    entry.draft = content.model_copy(deep=True)
    taken = any(o.published and o.published.content.name.casefold() == content.name.casefold() for o in catalog.models if o.id != BASIC_MODEL_ID)
    if taken or publish_faults(content):
        return
    if entry.published:
        entry.history = [entry.published, *entry.history][:MODEL_HISTORY_MAX]
    entry.published = _published(entry.nextVersion, content)
    entry.nextVersion += 1


def basic_update_available(root: Path) -> bool:
    """Whether the catalog's basic model is behind the one this build bundles and was left as it was because the admin had changed it (see update_basic_on_start)."""
    if not any(e.id == BASIC_MODEL_ID for e in load_models(root).models):
        return False
    return _applied_basic(root) != _content_key(basic_model_content())


def update_basic_on_start(root: Path) -> bool:
    """On the start of a build that bundles a newer basic model: when the catalog's basic model is as the app left it (its draft is its published version, and that
    version is the bundled model last put in, or there is no record of one), the newer one is published as its next version, keeping its history, so writers find the
    basic model as a newer version in Use another model. When the admin has changed it, it is left alone and the Designer offers Update the basic model. A catalog
    without the basic model (never added, or deleted) is left alone. True when it was updated."""
    with _lock:
        bundled = basic_model_content()
        key = _content_key(bundled)
        applied = _applied_basic(root)
        if applied == key:
            return False
        catalog = load_models(root)
        entry = next((e for e in catalog.models if e.id == BASIC_MODEL_ID), None)
        if entry is None:
            return False
        published = entry.published.content if entry.published else None
        untouched = published is not None and _same(entry.draft, published) and (applied is None or _content_key(published) == applied)
        if not untouched:
            return False
        if _same(published, bundled):
            _record_basic(root, key)
            return False
        _mutate(root, lambda c: _put_basic(c, bundled))
        _record_basic(root, key)
        return True


def update_basic_model(root: Path) -> ModelCatalog:
    """Update the basic model to the one this build bundles, as the admin asks (Update the basic model): its draft is replaced and published as the next version
    (the admin's last published version is kept in its history). Raises UnknownModelError when the catalog has no basic model."""
    with _lock:
        bundled = basic_model_content()
        catalog = _mutate(root, lambda c: _put_basic(c, bundled))
        _record_basic(root, _content_key(bundled))
        return catalog


# ---- the shape editor (2026-11-14): the old catalog is taken out once ----

_RETIRED_MARKER = "character-models.retired"
RETIRED_COPY = "character-models.before-shapes"


def retire_catalog_on_start(root: Path) -> bool:
    """On the first start of the shape-editor build: the admin's catalog of the old models (the basic model and any others, with their versions) is taken out of the
    Designer. The file is renamed beside it (character-models.before-shapes.json, or -2, -3 ... when that name is taken) rather than deleted, and the next read starts an
    empty catalog. Done once, by a marker, so models made afterwards stay. The writer's own library is never touched, and projects keep their frozen copies of the models
    their characters use. True when a catalog was put aside."""
    marker = root / _RETIRED_MARKER
    with _lock:
        if marker.exists():
            return False
        path = _models_path(root)
        moved = False
        if path.exists():
            target = root / f"{RETIRED_COPY}.json"
            n = 2
            while target.exists():
                target = root / f"{RETIRED_COPY}-{n}.json"
                n += 1
            os.replace(path, target)
            moved = True
        marker.write_text("done", encoding="utf-8")
        return moved
