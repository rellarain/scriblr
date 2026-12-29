"""The admin's plot elements in every project (the Shelf level's Plot elements, SL4; docs/requirements/wui-v1.md).

A plot preset the admin makes for one of the six built-in elements (Character, Items, Setting, Style, Conflict, Theme: `PresetContent.element`)
is not offered under + Preset: once published, its category, subcategories and clusters stand in every project's plot, locked. Writers add
plotlines under them (and clusters, when the admin allows it: `writerAdds`), and keep their own colours; the names, descriptions, keywords and
fields are the admin's, put back from the published copy whenever the plot is read or saved.

The nodes made from a preset have ids that follow from the preset's (`adm-<preset>`, `adm-<preset>-<subcategory>`, ...), and so do their fields
and options (from their names), so a plotline's answers keep their field from one version to the next. When a preset is unpublished or
deleted, its nodes go, unless the writer has something under them: then they stay, unlocked, as the writer's own.

Characters are plotlines too (SL5a), and so are items (SL5b): every character of the project has one plotline in the
Character element (`characterId`), every item one in Items (`itemId`), titled with its name. (Places were plotlines of Setting too, SL5c, until
Setting became a tree of places, ST3: setting_places.py keeps a place for every map of its own; `SUBJECTS["mapId"]` is kept for the bookcase's
upgrade of an older file.) A character without one gets it under the first category of Character (down its first subcategory and cluster), or, when the project has none, under a category of its own,
"Characters" (`sys-character`, locked, for groups and characters). A plotline whose character is gone goes with it, unless it holds plotpoints:
then it stays, a plain plotline.

The elements are nodes too (the plot elements as a level, PE1): every project's plot has one `element` node for each of the seven, at the top
(`el-<element>`, titled with its name, in the elements' order), made when the plot is read or saved; it holds the element's description,
keywords, fields, fieldsets and values (plotpoints under it). Another node of that kind, or a second one of an element, goes.

The admin's card for each of the six built-in elements (PE3, `PresetCatalog.elements`), once published, is put in its node whenever the plot is
read or saved: its description and keywords as `adminBody` and `adminKeywords`, its fields and fieldsets first among the node's, `locked`, with
ids that follow from the element's and the names (`el-character-f-role`), so the answers keep their field from one version to the next. The
writer's own description, keywords, fields and fieldsets stay beside them. A field of the admin's no longer published goes, unless something
answers or fills it: then it stays, unlocked, as the writer's own (and so does its fieldset).
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Iterable, Optional

from . import presets_store
from . import project_store as store
from . import setting_places
from .schema import (
    ELEMENT_LABELS,
    ELEMENT_NODE_PREFIX,
    PLOT_ELEMENTS,
    PLOT_MAX_FIELDSETS,
    PLOT_MAX_OPTIONS,
    PlotCustomFieldDef,
    PlotFieldOption,
    PlotFieldSet,
    PlotNode,
    PlotTree,
    PresetCatalog,
    PresetChoiceField,
    PresetContent,
    PresetField,
    CharacterDoc,
)

ADMIN_ELEMENTS = ("character", "items", "setting", "style", "conflict", "theme")
ID_PREFIX = "adm-"
CHARACTER_HOME_ID = "sys-character"


def element_node_id(element: str) -> str:
    """The id of an element's node in every project's plot."""
    return f"{ELEMENT_NODE_PREFIX}{element}"


def sync_element_nodes(nodes: Iterable[PlotNode], admin: Optional[dict[str, PresetContent]] = None) -> tuple[list[PlotNode], bool]:
    """`nodes` with one `element` node for each of the seven elements, at the top, titled with its name and in their order (PE1); a node of
    that kind that is not one of them, or a second one, is dropped. What an element node holds (its description, keywords, fields, fieldsets)
    stays. `admin` is the published card of each built-in element (PE3), put in locked beside the writer's own; None (the catalog could not be
    read) leaves the six's admin parts as they are. The second value says whether anything changed."""
    nodes = list(nodes)
    used = _answered_fields(nodes)
    wanted = {element_node_id(e): (e, i) for i, e in enumerate(PLOT_ELEMENTS)}
    out: list[PlotNode] = []
    seen: set[str] = set()
    changed = False

    def fixed(n: PlotNode, element: str, order: int) -> PlotNode:
        nonlocal changed
        # what an element never has: a colour (it is drawn in the project's), links, a flag, the admin's lock (PE3 locks parts of it, not it)
        fix = {"kind": "element", "parentId": None, "order": order, "title": ELEMENT_LABELS[element], "element": element,
               "hue": None, "hueRange": None, "links": [], "flag": None, "locked": False, "writerAdds": []}
        if element == "custom" or admin is not None:
            fix.update(_admin_parts(n, (admin or {}).get(element) if element != "custom" else None, used, _builtin(element)))
        elif element == "character":
            # (R3) The catalog could not be read: the admin's parts stay as they are, and the built-in areas are still there, first.
            fix.update(_with_builtin(n))
        patch = {k: v for k, v in fix.items() if getattr(n, k) != v}
        if patch:
            changed = True
            return n.model_copy(update=patch)
        return n

    for n in nodes:
        if n.id in wanted or n.kind == "element":
            if n.id not in wanted or n.id in seen:
                changed = True
                continue
            seen.add(n.id)
            n = fixed(n, *wanted[n.id])
        out.append(n)
    for node_id, (element, order) in wanted.items():
        if node_id not in seen:
            out.append(fixed(PlotNode(id=node_id, kind="element", parentId=None, order=order, title=ELEMENT_LABELS[element], element=element), element, order))
            changed = True
    return out, changed


def _answered_fields(nodes: list[PlotNode]) -> set[str]:
    """The fields something answers or fills: a value (plotpoint) in it, or a plotline's old-style answer."""
    used = {n.fieldId for n in nodes if n.kind == "plotpoint" and n.fieldId}
    for n in nodes:
        used.update(n.customFieldValues)
    return used


def _builtin(element: str) -> tuple[list[PlotCustomFieldDef], list[PlotFieldSet]]:
    """The fields and fieldsets an element has of the app's own (R3): a character's areas. They come first, locked."""
    if element != "character":
        return [], []
    from .character_areas import builtin_parts

    return builtin_parts()


def _with_builtin(node: PlotNode) -> dict:
    """The Character element's fields and fieldsets with the built-in areas first and everything else it holds after them, as it is."""
    defs, sets = _builtin("character")
    own = {d.id for d in defs}
    own_sets = {s.id for s in sets}
    rest_sets = [s for s in node.customFieldSets if s.id not in own_sets][:max(0, PLOT_MAX_FIELDSETS - len(sets))]
    known = own_sets | {s.id for s in rest_sets}
    rest = [d if d.setId is None or d.setId in known else d.model_copy(update={"setId": None}) for d in node.customFieldDefs if d.id not in own]
    return {"customFieldDefs": defs + rest, "customFieldSets": sets + rest_sets}


def _admin_parts(node: PlotNode, card: Optional[PresetContent], used: set[str],
                 builtin: tuple[list[PlotCustomFieldDef], list[PlotFieldSet]] = ([], [])) -> dict:
    """What an element node's admin parts should be (PE3): the card's description, keywords, and fields and fieldsets (locked, first), then the
    writer's own. A locked field the card no longer has stays, unlocked, when something answers it; otherwise it goes. `builtin` (R3) is the
    element's own fields and fieldsets, before the card's: a field of the card with a built-in one's id (the same name) is that one."""
    defs, sets = _fields(node.id, card) if card else ([], [])
    b_defs, b_sets = builtin
    taken_defs = {d.id for d in b_defs}
    taken_sets = {s.id for s in b_sets}
    # (A set of the card named as a built-in one is that set: its other fields are listed in it.)
    sets = [s for s in sets if s.id not in taken_sets][:max(0, PLOT_MAX_FIELDSETS - len(b_sets))]
    card_sets = taken_sets | {s.id for s in sets}
    defs = [d if d.setId is None or d.setId in card_sets else d.model_copy(update={"setId": None}) for d in defs if d.id not in taken_defs]
    defs = list(b_defs) + [d.model_copy(update={"locked": True}) for d in defs]
    sets = list(b_sets) + [s.model_copy(update={"locked": True}) for s in sets]
    admin_defs = {d.id for d in defs}
    admin_sets = {s.id for s in sets}
    own_defs: list[PlotCustomFieldDef] = []
    for d in node.customFieldDefs:
        if d.id in admin_defs:
            continue
        if d.locked:
            if d.id not in used:
                continue
            d = d.model_copy(update={"locked": False})
        own_defs.append(d)
    kept_in = {d.setId for d in own_defs if d.setId}
    own_sets = [s if not s.locked else s.model_copy(update={"locked": False})
                for s in node.customFieldSets if s.id not in admin_sets and (not s.locked or s.id in kept_in)]
    own_sets = own_sets[:max(0, PLOT_MAX_FIELDSETS - len(sets))]
    known_sets = admin_sets | {s.id for s in own_sets}
    own_defs = [d if d.setId is None or d.setId in known_sets else d.model_copy(update={"setId": None}) for d in own_defs]
    return {
        "adminBody": (card.description or None) if card else None,
        "adminKeywords": list(card.keywords) if card else [],
        "customFieldDefs": defs + own_defs,
        "customFieldSets": sets + own_sets,
    }


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.casefold()).strip("-") or "x"


def _unique(base: str, taken: set[str]) -> str:
    out, n = base, 2
    while out in taken:
        out, n = f"{base}-{n}", n + 1
    taken.add(out)
    return out


def _fields(node_id: str, card) -> tuple[list[PlotCustomFieldDef], list[PlotFieldSet]]:
    """A preset card's loose fields and fieldsets as a node's, with ids that follow from the node's and the names."""
    taken: set[str] = set()
    set_ids: set[str] = set()

    def field(f: PresetField, set_id: Optional[str]) -> Optional[PlotCustomFieldDef]:
        name = (f if isinstance(f, str) else f.name).strip()
        if not name:
            return None
        fid = _unique(f"{node_id}-f-{_slug(name)}", taken)
        if isinstance(f, PresetChoiceField) and f.kind != "text":
            opts: list[PlotFieldOption] = []
            seen: set[str] = set()
            for label in f.options[:PLOT_MAX_OPTIONS]:
                opts.append(PlotFieldOption(id=_unique(f"{fid}-o-{_slug(label)}", seen), label=label))
            return PlotCustomFieldDef(id=fid, name=name, setId=set_id, kind=f.kind, options=opts)
        if isinstance(f, PresetChoiceField):
            return PlotCustomFieldDef(id=fid, name=name, setId=set_id, kind="text")
        return PlotCustomFieldDef(id=fid, name=name, setId=set_id)

    defs = [d for d in (field(f, None) for f in card.fields) if d]
    sets: list[PlotFieldSet] = []
    for fs in card.fieldsets[:PLOT_MAX_FIELDSETS]:
        sid = _unique(f"{node_id}-s-{_slug(fs.name or 'set')}", set_ids)
        sets.append(PlotFieldSet(id=sid, name=fs.name or "Untitled set"))
        defs += [d for d in (field(f, sid) for f in fs.fields) if d]
    return defs, sets


def _node(node_id: str, kind: str, parent_id: Optional[str], order: int, card, element: Optional[str], writer_adds: list[str]) -> PlotNode:
    defs, sets = _fields(node_id, card)
    return PlotNode(
        id=node_id, kind=kind, parentId=parent_id, order=order, title=card.name, body=card.description, keywords=list(card.keywords),
        customFieldDefs=defs, customFieldSets=sets, element=element if kind == "category" else None, locked=True, writerAdds=list(writer_adds),
    )


def admin_nodes(catalog: PresetCatalog) -> list[PlotNode]:
    """The nodes every project's plot holds for the admin's published element presets, in the catalog's order."""
    out: list[PlotNode] = []
    order = 0
    for entry in catalog.presets:
        if not entry.published:
            continue
        content: PresetContent = entry.published.content
        # Setting's presets are not put in (ST3): Setting is a tree of places, and its levels replace them.
        if content.element not in ADMIN_ELEMENTS or content.element == "setting":
            continue
        adds = list(content.writerAdds)
        cat_id = f"{ID_PREFIX}{entry.id}"
        out.append(_node(cat_id, "category", None, order, content, content.element, adds))
        order += 1
        for i, sub in enumerate(content.subcategories):
            sub_id = f"{cat_id}-{sub.id}"
            out.append(_node(sub_id, "subcategory", cat_id, i, sub, None, adds))
            for j, cluster in enumerate(sub.clusters):
                out.append(_node(f"{cat_id}-{cluster.id}", "cluster", sub_id, j, cluster, None, adds))
    return out


# What the admin decides on a locked node; everything else (its colour, flag, links, answers, order among the writer's) stays the writer's.
_ADMIN_FIELDS = ("kind", "parentId", "title", "body", "keywords", "customFieldDefs", "customFieldSets", "element", "locked", "writerAdds")


def sync(nodes: Iterable[PlotNode], desired: list[PlotNode]) -> tuple[list[PlotNode], bool]:
    """`nodes` with the admin's nodes put in or brought up to date, and the ones no longer published taken out (or, with the writer's work
    under them, left unlocked). The second value says whether anything changed."""
    current = list(nodes)
    wanted = {n.id: n for n in desired}
    by_id = {n.id: n for n in current}
    children: dict[Optional[str], list[PlotNode]] = {}
    for n in current:
        children.setdefault(n.parentId, []).append(n)

    def has_writers_work(node_id: str) -> bool:
        for c in children.get(node_id, []):
            if not c.locked or has_writers_work(c.id):
                return True
        return False

    changed = False
    out: list[PlotNode] = []
    for n in current:
        if n.id in wanted:
            w = wanted[n.id]
            patch = {f: getattr(w, f) for f in _ADMIN_FIELDS if getattr(n, f) != getattr(w, f)}
            if patch:
                n = n.model_copy(update=patch)
                changed = True
            out.append(n)
        elif n.locked and n.id.startswith(ID_PREFIX):
            changed = True
            if has_writers_work(n.id):
                out.append(n.model_copy(update={"locked": False, "writerAdds": []}))
        else:
            out.append(n)
    for n in desired:
        if n.id not in by_id:
            out.append(n)
            changed = True
    return out, changed


# The things that are plotlines (SL5): each kind's field on the plotline, its element, the category a project has of its own until the admin sets
# up that element's, and the words for one without a name.
SUBJECTS: dict[str, dict[str, str]] = {
    "characterId": {"element": "character", "home": CHARACTER_HOME_ID, "title": "Characters", "unnamed": "Unnamed character", "prefix": "pl-",
                    "body": "Every character of the project, until the admin sets up the categories of Character."},
    "itemId": {"element": "items", "home": "sys-items", "title": "Items", "unnamed": "Unnamed item", "prefix": "pi-",
               "body": "Every item of the project, until the admin sets up the categories of Items."},
    "mapId": {"element": "setting", "home": "sys-setting", "title": "Places", "unnamed": "Untitled map", "prefix": "pm-",
              "body": "Every map of the project, until the admin sets up the categories of Setting."},
}


def _takes_lines(node: PlotNode) -> bool:
    return not node.locked or "plotline" in node.writerAdds


def _home(nodes: list[PlotNode], element: str, home_id: str) -> Optional[str]:
    """Where a thing's new plotline goes: the first category of its element (the admin's first, in their order), then down its first subcategory and
    its first cluster, as far as they take plotlines (the frontend's `plotlineHome` is the same rule)."""
    cats = [n for n in nodes if n.kind == "category" and n.element == element]
    cats.sort(key=lambda n: (not n.id.startswith(ID_PREFIX), n.id == home_id, n.order))
    if not cats:
        return None
    at = cats[0]
    for _ in range(4):
        lower = [n for n in nodes if n.parentId == at.id and n.kind in ("subcategory", "cluster") and _takes_lines(n)]
        if not lower:
            break
        lower.sort(key=lambda n: (n.kind != "subcategory", not n.locked, n.order))
        at = lower[0]
    return at.id


def sync_subjects(nodes: Iterable[PlotNode], field: str, things: list[tuple[str, str]]) -> tuple[list[PlotNode], bool]:
    """`nodes` with a plotline for every thing of a kind (`things`: id and name, in order), titled with its name, and none for one that is gone
    (unless it holds plotpoints: then it stays, a plain plotline). The second value says whether anything changed."""
    spec = SUBJECTS[field]
    names = dict(things)
    current = list(nodes)
    holders = {n.parentId for n in current if n.parentId}
    seen: set[str] = set()
    out: list[PlotNode] = []
    changed = False
    for n in current:
        ref = getattr(n, field)
        if ref:
            if ref not in names or ref in seen:
                changed = True
                if n.id in holders:
                    out.append(n.model_copy(update={field: None}))
                continue
            seen.add(ref)
            name = names[ref].strip() or spec["unnamed"]
            if n.title != name:
                n = n.model_copy(update={"title": name})
                changed = True
        out.append(n)
    missing = [(i, name) for i, name in things if i not in seen]
    if missing:
        changed = True
        home = _home(out, spec["element"], spec["home"])
        if home is None:
            home = spec["home"]
            order = max((n.order for n in out if n.parentId is None), default=-1) + 1
            out.append(PlotNode(
                id=home, kind="category", order=order, title=spec["title"], element=spec["element"], locked=True, writerAdds=["cluster", "plotline"],
                body=spec["body"],
            ))
        start = max((n.order for n in out if n.parentId == home), default=-1) + 1
        taken = {n.id for n in out}
        for k, (thing_id, name) in enumerate(missing):
            pid = f"{spec['prefix']}{thing_id}"
            while pid in taken:
                pid += "-x"
            taken.add(pid)
            out.append(PlotNode(id=pid, kind="plotline", parentId=home, order=start + k, title=name.strip() or spec["unnamed"], **{field: thing_id}))
    return out, changed


def sync_characters(nodes: Iterable[PlotNode], characters: list[CharacterDoc]) -> tuple[list[PlotNode], bool]:
    """A plotline for every character (SL5a)."""
    return sync_subjects(nodes, "characterId", [(c.id, c.name) for c in characters])


def synced_plot(root: Path, app_root: Path, project_id: str) -> PlotTree:
    """The project's plot with its seven element nodes, the admin's elements, the characters, the items and Setting's places in it (and the maps
    kept in step with the places, setting_places.py), saved first when they changed. A catalog that cannot be read leaves the admin's elements as
    they are."""
    try:
        catalog: Optional[PresetCatalog] = presets_store.load_presets(app_root)
    except Exception:  # a broken presets file must not keep the plot from opening
        catalog = None
    with store.transaction(root, project_id):
        plot = store.load_plot(root, project_id)
        nodes, changed = sync_element_nodes(plot.nodes, presets_store.published_element_cards(catalog) if catalog else None)
        if catalog is not None:
            nodes, admin_changed = sync(nodes, admin_nodes(catalog))
            changed = changed or admin_changed
        readers = {
            "characterId": lambda: [(c.id, c.name) for c in store.list_characters(root, project_id)],
            "itemId": lambda: [(i.id, i.name) for i in store.list_items(root, project_id)],
        }
        for field, read in readers.items():
            try:
                nodes, kind_changed = sync_subjects(nodes, field, read())
                changed = changed or kind_changed
            except Exception:  # nor a broken character or item
                pass
        # Setting's places, each with a map of its own (ST3); a map that cannot be read leaves them as they are.
        places = None
        try:
            maps = {m.id: m.model_copy(deep=True) for m in store.list_maps(root, project_id)}
            places = setting_places.sync_places(nodes, maps, store.new_id)
        except Exception:
            pass
        if places is not None:
            nodes = places.nodes
            changed = changed or places.nodes_changed
            for map_id in sorted(places.maps_changed):
                store.save_map(root, project_id, maps[map_id])
        if not changed:
            return plot
        tree = PlotTree(schemaVersion=plot.schemaVersion, nodes=nodes)
        store.save_plot(root, project_id, tree)
        return store.load_plot(root, project_id)
