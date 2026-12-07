"""The admin's plot elements in every project (the Shelf level's Plot elements, SL4; docs/requirements/wui-v1.md).

A plot preset the admin makes for one of the six built-in elements (Character, Items, Setting, Style, Conflict, Theme: `PresetContent.element`)
is not offered under + Preset: once published, its category, subcategories and clusters stand in every project's plot, locked. Writers add
plotlines under them (and clusters, when the admin allows it: `writerAdds`), and keep their own colours; the names, descriptions, keywords and
fields are the admin's, put back from the published copy whenever the plot is read or saved.

The nodes made from a preset have ids that follow from the preset's (`adm-<preset>`, `adm-<preset>-<subcategory>`, ...), and so do their fields
and options (from their names), so a plotline's answers keep their field from one version to the next. When a preset is unpublished or
deleted, its nodes go, unless the writer has something under them: then they stay, unlocked, as the writer's own.

Characters are plotlines too (SL5a): every character of the project has one plotline in the Character element (`characterId`), titled with its
name. A character without one gets it under the first category of Character, or, when the project has none, under a category of its own,
"Characters" (`sys-character`, locked, for groups and characters). A plotline whose character is gone goes with it, unless it holds plotpoints:
then it stays, a plain plotline.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Iterable, Optional

from . import presets_store
from . import project_store as store
from .schema import (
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
        if content.element not in ADMIN_ELEMENTS:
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


def _character_home(nodes: list[PlotNode]) -> Optional[str]:
    """Where a character's new plotline goes: the first category of Character (the admin's first, in their order)."""
    cats = [n for n in nodes if n.kind == "category" and n.element == "character"]
    cats.sort(key=lambda n: (not n.id.startswith(ID_PREFIX), n.id == CHARACTER_HOME_ID, n.order))
    return cats[0].id if cats else None


def sync_characters(nodes: Iterable[PlotNode], characters: list[CharacterDoc]) -> tuple[list[PlotNode], bool]:
    """`nodes` with a plotline for every character (titled with its name), and none for a character that is gone. The second value says
    whether anything changed."""
    by_id = {c.id: c for c in characters}
    current = list(nodes)
    holders = {n.parentId for n in current if n.parentId}
    seen: set[str] = set()
    out: list[PlotNode] = []
    changed = False
    for n in current:
        if n.characterId:
            gone = n.characterId not in by_id or n.characterId in seen
            if gone:
                changed = True
                if n.id in holders:  # it holds plotpoints: a plain plotline from now on
                    out.append(n.model_copy(update={"characterId": None}))
                continue
            seen.add(n.characterId)
            name = by_id[n.characterId].name.strip() or "Unnamed character"
            if n.title != name:
                n = n.model_copy(update={"title": name})
                changed = True
        out.append(n)
    missing = [c for c in characters if c.id not in seen]
    if missing:
        changed = True
        home = _character_home(out)
        if home is None:
            home = CHARACTER_HOME_ID
            order = max((n.order for n in out if n.parentId is None), default=-1) + 1
            out.append(PlotNode(
                id=home, kind="category", order=order, title="Characters", element="character", locked=True, writerAdds=["cluster", "plotline"],
                body="Every character of the project, until the admin sets up the categories of Character.",
            ))
        start = max((n.order for n in out if n.parentId == home), default=-1) + 1
        taken = {n.id for n in out}
        for i, c in enumerate(missing):
            pid = f"pl-{c.id}"
            while pid in taken:
                pid += "-x"
            taken.add(pid)
            out.append(PlotNode(id=pid, kind="plotline", parentId=home, order=start + i, title=c.name.strip() or "Unnamed character", characterId=c.id))
    return out, changed


def synced_plot(root: Path, app_root: Path, project_id: str) -> PlotTree:
    """The project's plot with the admin's elements and the characters in it, saved first when they changed. A catalog that cannot be read
    leaves the admin's elements as they are."""
    plot = store.load_plot(root, project_id)
    nodes, changed = list(plot.nodes), False
    try:
        catalog = presets_store.load_presets(app_root)
        nodes, changed = sync(nodes, admin_nodes(catalog))
    except Exception:  # a broken presets file must not keep the plot from opening
        pass
    try:
        nodes, cast_changed = sync_characters(nodes, store.list_characters(root, project_id))
        changed = changed or cast_changed
    except Exception:  # nor a broken character
        pass
    if not changed:
        return plot
    with store.transaction(root, project_id):
        tree = PlotTree(schemaVersion=plot.schemaVersion, nodes=nodes)
        store.save_plot(root, project_id, tree)
    return store.load_plot(root, project_id)
