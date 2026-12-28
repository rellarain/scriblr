"""Setting as a tree of places (ST3; docs/requirements/setting-timeline-v1.md).

The Setting element is not made of categories, subcategories, clusters and plotlines: it is a tree of **places** (PlotNode kind "place"), each at a
map level (dimensional down to interior) and each with **a map of its own** (`mapId`). A top place sits under the element (its parentId is none, as a
category's is); any other place's parent is a shallower place. The element has a map too (`el-setting`'s `mapId`, one level above its top places),
made once Setting has a place.

`sync_places` keeps that true whenever the plot is read or saved (plot_elements.synced_plot):
- a category, subcategory, cluster or plotline of Setting (one made by an older client, a template or a preset) becomes a place; the "Places"
  category a project had until the admin set up Setting (`sys-setting`) gives its places to the top and goes;
- every place has a map (a place without one gets a new one, at its level and with its name), and every map of its own (not a floor of a building,
  nor a version of another map) has a place (a map without one gets one, under the place of the map it is inside);
- a place's map is inside its parent's map (the element's for a top place);
- a place's outline is a shape on its parent's map (`MapShape.outlineOf`), one for each place: a named shape that opens its map already, or else
  a rectangle to reshape.
While the old map editor is the one in use (until ST4), a place's name and level are its map's: renamed or set on the map, the place follows.

`upgrade_project` brings a file from before ST3 (`SETTING_FILE_VERSION`) to it, once, when it is read: the named places on its maps become places
(each with a map of its own, the shape its outline), then the sync above, then the names waiting in Places to sort (`OutlineNode.location` on a
node with no `placeIds`) are linked: a key of a place on a map to that place, a name to the place of that name or keyword, and any other name to a
new place of its own under the element. The file as it was is kept beside it (project_store keeps `project.json.v<old>.bak`).
"""

from __future__ import annotations

from typing import Callable, Iterable, Optional

from .schema import (
    MAP_DEFAULT_LAYERS,
    MAP_FORMAT,
    MAP_LEVEL_DEFAULTS,
    MAP_LEVEL_SIZES,
    MAP_LEVELS,
    MAP_MAX_PER_PROJECT,
    MAP_MAX_PLACE_MAPS,
    MAP_MAX_SHAPES,
    MAP_MAX_SIDE,
    METRES_PER_FOOT,
    SETTING_FILE_VERSION,
    MapBase,
    MapDoc,
    MapFrame,
    MapLayer,
    MapPlaceChange,
    MapShape,
    MapShapePoint,
    OutlineNode,
    held_to,
    PlotNode,
    ProjectFile,
    TimeMoment,
    TimeSpan,
)

SETTING_NODE_ID = "el-setting"
PLACES_HOME_ID = "sys-setting"
PLACE_PREFIX = "pm-"
ELEMENT_MAP_TITLE = "Setting"
OUTLINE_PREFIX = "outline-"
# ST10: a place's span is its outline's Built and Gone changes on its parent's map, kept under these ids.
SPAN_START = "span-start"
SPAN_END = "span-end"
SPAN_IDS = (SPAN_START, SPAN_END)
# The level of a place nothing else says anything about (a name from Places to sort, a plotline with no group above it).
DEFAULT_LEVEL = "local"
# The level of a group with no places under it, by what it was.
GROUP_LEVEL = {"category": "national", "subcategory": "regional", "cluster": "local"}
# The level of a named place on a map, by the library shape it was placed from (a marker's kind); none: the next level down from its map's.
MARKER_LEVEL = {
    "castle": "architectural", "fort": "architectural", "temple": "architectural", "tower": "architectural", "monument": "architectural",
    "mine": "architectural", "ruins": "architectural", "harbour": "local", "city": "local", "town": "local", "village": "local", "camp": "local",
    "farm": "local", "battle": "local",
}
POLITICAL_LEVEL = {"nation": "national", "state": "regional", "municipality": "local"}

NewId = Callable[[str], str]


def level_index(level: Optional[str]) -> int:
    return MAP_LEVELS.index(level) if level in MAP_LEVELS else MAP_LEVELS.index(DEFAULT_LEVEL)


def level_above(level: Optional[str]) -> str:
    return MAP_LEVELS[max(0, level_index(level) - 1)]


def level_below(level: Optional[str]) -> str:
    return MAP_LEVELS[min(len(MAP_LEVELS) - 1, level_index(level) + 1)]


def own_map(doc: Optional[MapDoc]) -> bool:
    """Whether a map can be a place's: there, not a floor of a building, nor a version of another map."""
    return doc is not None and doc.floor is None and doc.versionOf is None


def new_map(map_id: str, title: str, level: str, parent_id: Optional[str], order: int = 0, cap: Optional[int] = None) -> MapDoc:
    """A new, empty map of a level, as the maps API makes one (metric, the level's size, scale and ground), no larger than `cap` squares a side (the map
    it is inside, ST4)."""
    defaults = MAP_LEVEL_DEFAULTS[level]
    width, height = MAP_LEVEL_SIZES[level]
    if cap is not None:
        width, height = held_to(width, height, cap)
    cell, unit = defaults.metric
    return MapDoc(
        id=map_id, title=(title.strip() or "Untitled map")[:120], kind=defaults.kind, level=level, mapFormat=MAP_FORMAT, units="metric",
        parentId=parent_id, order=order, width=width, height=height, cellSize=cell, unit=unit,
        base=MapBase(biome=defaults.base, height=round(defaults.baseHeight)),
        layers=[MapLayer(id=i, name=n, kind=k) for i, n, k in MAP_DEFAULT_LAYERS],
    )


def is_blank(doc: MapDoc, maps_inside: int = 0) -> bool:
    """Whether nothing has been drawn on a map yet and nothing is inside it (R0 FX3): no shapes (so no place's outline either), symbols, labels,
    journeys or painted cells, and no map of its own, floor or version inside it."""
    return not (
        maps_inside or doc.shapes or doc.symbols or doc.legacySymbols or doc.labels or doc.journeys or doc.cells or doc.legacyGrid
    )


def at_level(doc: MapDoc, level: str, cap: Optional[int] = None, blank: bool = False) -> MapDoc:
    """A place's map set at another level (R0 FX3). A blank one starts over as a new map of that level (its size, squares and ground, in the map's
    own units, no larger than `cap`), keeping its id, title and place in the tree, and is pinned afresh on the map it is inside; a map with
    something on it keeps what it has and only says it is of that level, as the map editor's own level select does."""
    if doc.level == level:
        return doc
    if not blank:
        return doc.model_copy(update={"level": level, "kind": MAP_LEVEL_DEFAULTS[level].kind})
    fresh = new_map(doc.id, doc.title, level, doc.parentId, order=doc.order, cap=cap)
    defaults = MAP_LEVEL_DEFAULTS[level]
    if doc.units == "imperial":
        cell, unit = defaults.imperial
        fresh.units, fresh.cellSize, fresh.unit = "imperial", cell, unit
        fresh.base = MapBase(biome=defaults.base, height=round(defaults.baseHeight / METRES_PER_FOOT))
    # What the place says to readers and how the map is dressed are the writer's, and stay.
    fresh.reader, fresh.theme, fresh.scaleBar, fresh.compass, fresh.legend, fresh.notice = doc.reader, doc.theme, doc.scaleBar, doc.compass, doc.legend, doc.notice
    fresh.frame = None
    return fresh


# ---------------------------------------------------------------------------
# Setting's older nodes into places
# ---------------------------------------------------------------------------


def _in_setting(nodes: list[PlotNode]) -> set[str]:
    """The ids of the nodes of Setting's branches (not its element node, nor the plotpoints): a place and everything under it, a category of
    Setting and everything under it, and a plotline of a map wherever it is."""
    children: dict[Optional[str], list[PlotNode]] = {}
    for n in nodes:
        children.setdefault(n.parentId, []).append(n)
    out: set[str] = set()

    def take(n: PlotNode) -> None:
        if n.id in out or n.kind in ("plotpoint", "element"):
            return
        out.add(n.id)
        for c in children.get(n.id, []):
            take(c)

    for n in nodes:
        if n.kind == "place" or (n.kind == "category" and n.element == "setting") or (n.kind == "plotline" and n.mapId):
            take(n)
    return out


def setting_to_places(nodes: Iterable[PlotNode], map_levels: dict[str, str]) -> tuple[list[PlotNode], bool]:
    """`nodes` with every node of Setting a place: a group at one level above the shallowest place in it (by what it was, when it holds none), a
    plotline of a map at its map's level, any other plotline one level below its group (or at DEFAULT_LEVEL). `sys-setting` gives its places to the
    top and goes, unless something of its own (a value, a field) keeps it: then it is a place too. A character's or an item's plotline is left as
    it is. The second value says whether anything changed."""
    nodes = list(nodes)
    inside = _in_setting(nodes)
    if not inside:
        return nodes, False
    by_id = {n.id: n for n in nodes}
    children: dict[Optional[str], list[PlotNode]] = {}
    for n in nodes:
        children.setdefault(n.parentId, []).append(n)
    changed = False
    out = nodes

    home = by_id.get(PLACES_HOME_ID)
    if home is not None and home.kind == "category" and home.id in inside:
        keeps = home.customFieldDefs or home.customFieldValues or any(c.kind == "plotpoint" for c in children.get(home.id, []))
        if not keeps:
            top = max((n.order for n in nodes if n.parentId is None and n.id != home.id), default=-1) + 1
            moved = {}
            for k, c in enumerate(sorted(children.get(home.id, []), key=lambda n: n.order)):
                moved[c.id] = c.model_copy(update={"parentId": None, "order": top + k})
            out = [moved.get(n.id, n) for n in nodes if n.id != home.id]
            inside.discard(home.id)
            changed = True
            by_id = {n.id: n for n in out}
            children = {}
            for n in out:
                children.setdefault(n.parentId, []).append(n)

    levels: dict[str, str] = {}

    def level_of(n: PlotNode) -> Optional[str]:
        """The level of a node in Setting that has its own: a place's, or a map's plotline's. None: a group or a plain plotline (worked out)."""
        if n.kind == "place":
            return n.level or DEFAULT_LEVEL
        if n.kind == "plotline" and n.mapId and n.mapId in map_levels:
            return map_levels[n.mapId]
        return None

    def up(n: PlotNode, seen: frozenset = frozenset()) -> Optional[str]:
        # bottom up: a group is one above the shallowest of what is in it
        if n.id in levels:
            return levels[n.id]
        own = level_of(n)
        if own is not None:
            levels[n.id] = own
            return own
        if n.kind not in ("category", "subcategory", "cluster") or n.id in seen:
            return None
        below = [lv for c in children.get(n.id, []) if c.id in inside and (lv := up(c, seen | {n.id})) is not None]
        lv = level_above(min(below, key=level_index)) if below else GROUP_LEVEL[n.kind]
        levels[n.id] = lv
        return lv

    for n in out:
        if n.id in inside:
            up(n)

    def down(n: PlotNode) -> str:
        # top down: a plain plotline is one below its group
        if n.id in levels:
            return levels[n.id]
        parent = by_id.get(n.parentId or "")
        lv = level_below(down(parent)) if parent is not None and parent.id in inside else DEFAULT_LEVEL
        levels[n.id] = lv
        return lv

    result: list[PlotNode] = []
    for n in out:
        if n.id not in inside or n.kind == "place" or n.characterId or n.itemId:
            result.append(n)
            continue
        changed = True
        result.append(n.model_copy(update={
            "kind": "place", "level": down(n), "element": "setting", "locked": False, "writerAdds": [], "characterId": None, "itemId": None,
        }))
    return result, changed


# ---------------------------------------------------------------------------
# Places and maps kept in step
# ---------------------------------------------------------------------------


class PlaceSync:
    """What `sync_places` did: the nodes (a new list when they changed) and the maps it changed or made (their ids; the maps themselves are the
    copies in the dict it was given)."""

    def __init__(self, nodes: list[PlotNode], maps_changed: set[str], nodes_changed: bool) -> None:
        self.nodes = nodes
        self.maps_changed = maps_changed
        self.nodes_changed = nodes_changed

    @property
    def changed(self) -> bool:
        return self.nodes_changed or bool(self.maps_changed)


def _shapes_layer(doc: MapDoc) -> str:
    """The id of the map's layer for regions (made when it has none)."""
    for layer in doc.layers:
        if layer.kind == "shapes":
            return layer.id
    taken = {layer.id for layer in doc.layers}
    layer_id = "shapes"
    n = 2
    while layer_id in taken:
        layer_id, n = f"shapes-{n}", n + 1
    doc.layers.append(MapLayer(id=layer_id, name="Regions and lines", kind="shapes"))
    return layer_id


def _outline_rectangle(doc: MapDoc, child: MapDoc, name: str) -> Optional[MapShape]:
    """A plain rectangle on `doc` for the outline of `child`, a sixth of the map a side, in the first spot of a grid of them that no other outline
    covers (when every spot is covered, the next one in turn). None: the map is full."""
    if sum(1 for s in doc.shapes if s.type != "biome" and s.style != "halo") >= MAP_MAX_SHAPES:
        return None
    w = max(2, round(doc.width / 6))
    h = max(2, round(doc.height / 6))
    cols = max(1, (doc.width - 1) // (w + 1))
    rows = max(1, (doc.height - 1) // (h + 1))
    boxes = [
        (min(p.x for p in s.points), min(p.y for p in s.points), max(p.x for p in s.points), max(p.y for p in s.points))
        for s in doc.shapes if s.outlineOf and s.points
    ]

    def spot(k: int) -> tuple[float, float, float, float]:
        x, y = 1 + (k % cols) * (w + 1), 1 + (k // cols) * (h + 1)
        return x, y, min(doc.width, x + w), min(doc.height, y + h)

    def free(box: tuple[float, float, float, float]) -> bool:
        return all(box[2] <= b[0] or b[2] <= box[0] or box[3] <= b[1] or b[3] <= box[1] for b in boxes)

    turn = sum(1 for s in doc.shapes if s.id.startswith(OUTLINE_PREFIX)) % (cols * rows)
    x, y, x2, y2 = next((spot(k) for k in range(cols * rows) if free(spot(k))), spot(turn))
    taken = {s.id for s in doc.shapes} | {s.id for s in doc.symbols}
    base = f"{OUTLINE_PREFIX}{child.id}"[:36]
    shape_id, n = base, 2
    while shape_id in taken:
        shape_id, n = f"{base}-{n}"[:40], n + 1
    return MapShape(
        id=shape_id, layerId=_shapes_layer(doc), type="region", name=name[:80], mapIds=[child.id], outlineOf=child.id,
        points=[MapShapePoint(x=x, y=y), MapShapePoint(x=x2, y=y), MapShapePoint(x=x2, y=y2), MapShapePoint(x=x, y=y2)],
    )


def fit_frame(holder: MapDoc, outline: MapShape, child: MapDoc) -> MapFrame:
    """Where a place's map is pinned on the map it is inside (ST5): its squares fitted into the bounds of its outline there, centred, its shape kept."""
    xs = [p.x for p in outline.points] or [0.0]
    ys = [p.y for p in outline.points] or [0.0]
    x0, y0 = min(xs), min(ys)
    w, h = max(max(xs) - x0, 1e-3), max(max(ys) - y0, 1e-3)
    k = min(w / max(1, child.width), h / max(1, child.height))
    return MapFrame(parent=holder.id, x=round(x0 + (w - child.width * k) / 2, 4), y=round(y0 + (h - child.height * k) / 2, 4), scale=round(k, 6))


def _ordered(places: list[PlotNode], by_id: dict[str, PlotNode]) -> list[PlotNode]:
    """Places parents first."""
    depth: dict[str, int] = {}

    def d(p: PlotNode, seen: frozenset = frozenset()) -> int:
        if p.id in depth:
            return depth[p.id]
        parent = by_id.get(p.parentId or "")
        value = 0 if parent is None or parent.kind != "place" or p.id in seen else d(parent, seen | {p.id}) + 1
        depth[p.id] = value
        return value

    return sorted(places, key=lambda p: (d(p), p.order))


def sync_places(nodes: Iterable[PlotNode], maps: dict[str, MapDoc], new_id: NewId) -> PlaceSync:
    """Setting's places and the project's maps kept in step (see the module's notes). `maps` is every map of the project, by id, as copies this may
    change; new maps are added to it. `new_id(prefix)` makes an id. Idempotent: a second call changes nothing."""
    nodes, nodes_changed = setting_to_places(nodes, {m.id: m.level for m in maps.values()})
    maps_changed: set[str] = set()
    new_maps: set[str] = set()  # the maps this call makes: held to the map they are put inside
    nodes = list(nodes)
    index = {n.id: i for i, n in enumerate(nodes)}

    def put(node: PlotNode, **update) -> PlotNode:
        nonlocal nodes_changed
        patch = {k: v for k, v in update.items() if getattr(node, k) != v}
        if not patch:
            return node
        fresh = node.model_copy(update=patch)
        nodes[index[node.id]] = fresh
        nodes_changed = True
        return fresh

    def add_map(title: str, level: str, parent_id: Optional[str]) -> Optional[MapDoc]:
        if len(maps) >= MAP_MAX_PER_PROJECT:
            return None
        doc = new_map(new_id("map"), title, level, parent_id)
        maps[doc.id] = doc
        maps_changed.add(doc.id)
        new_maps.add(doc.id)
        return doc

    # A place's parent is a place, or none.
    by_id = {n.id: n for n in nodes}
    for n in list(nodes):
        if n.kind == "place" and n.parentId is not None:
            parent = by_id.get(n.parentId)
            if parent is None or parent.kind != "place":
                put(n, parentId=None)
    by_id = {n.id: n for n in nodes}

    element = by_id.get(SETTING_NODE_ID)
    claimed: dict[str, str] = {}  # map id -> the node whose map it is
    if element is not None and element.mapId and own_map(maps.get(element.mapId)):
        claimed[element.mapId] = element.id

    # Every place has a map of its own; its name and level are its map's.
    places = _ordered([n for n in nodes if n.kind == "place"], by_id)
    for place in places:
        place = by_id[place.id] = nodes[index[place.id]]
        doc = maps.get(place.mapId or "")
        if own_map(doc) and place.mapId not in claimed:
            claimed[doc.id] = place.id
            title = doc.title if doc.title.strip() else place.title
            by_id[place.id] = put(place, title=title, level=doc.level)
            continue
        doc = add_map(place.title, place.level or DEFAULT_LEVEL, None)
        if doc is None:
            by_id[place.id] = put(place, mapId=None)
            continue
        claimed[doc.id] = place.id
        by_id[place.id] = put(place, mapId=doc.id)

    # Every map of its own has a place (under the place of the map it is inside).
    taken_ids = {n.id for n in nodes}
    orphans = [m for m in maps.values() if own_map(m) and m.id not in claimed]
    made: list[PlotNode] = []
    for m in orphans:
        node_id = f"{PLACE_PREFIX}{m.id}"
        while node_id in taken_ids:
            node_id += "-x"
        taken_ids.add(node_id)
        node = PlotNode(id=node_id, kind="place", order=0, title=m.title.strip() or "Untitled place", level=m.level, mapId=m.id)
        claimed[m.id] = node.id
        made.append(node)
    if made:
        nodes_changed = True
        for node in made:
            index[node.id] = len(nodes)
            nodes.append(node)
        by_id = {n.id: n for n in nodes}

        def place_of_map(map_id: Optional[str]) -> Optional[str]:
            seen: set[str] = set()
            while map_id is not None and map_id not in seen:
                seen.add(map_id)
                doc = maps.get(map_id)
                if doc is None:
                    return None
                if own_map(doc):
                    owner = claimed.get(map_id)
                    return owner if owner is not None and owner != SETTING_NODE_ID else None
                map_id = doc.versionOf or doc.parentId  # a floor is inside its building; a version stands for its first map
            return None

        for node in made:
            parent = place_of_map(maps[node.mapId].parentId) if node.mapId else None
            siblings = [n.order for n in nodes if n.parentId == parent and n.id != node.id and (parent is not None or n.kind == "place")]
            by_id[node.id] = put(node, parentId=parent, order=max(siblings, default=-1) + 1)

    places = [n for n in nodes if n.kind == "place"]
    tops = [p for p in places if p.parentId is None]

    # The element's map: one level above its top places, once Setting has any.
    element_map: Optional[MapDoc] = None
    if element is not None and places:
        top_level = level_above(min((p.level for p in tops), key=level_index)) if tops else MAP_LEVELS[0]
        element_map = maps.get(element.mapId or "")
        if not own_map(element_map) or claimed.get(element_map.id) != element.id:
            element_map = add_map(ELEMENT_MAP_TITLE, top_level, None)
            if element_map is not None:
                # The element's map is the largest there is (ST4): every map of Setting is inside it.
                element_map.width = element_map.height = MAP_MAX_SIDE
                new_maps.discard(element_map.id)
                claimed[element_map.id] = element.id
                put(element, mapId=element_map.id)
        elif element_map.level != top_level or element_map.parentId is not None:
            element_map.level, element_map.parentId = top_level, None
            maps_changed.add(element_map.id)

    # A place's map is inside its parent's map (the element's for a top place).
    by_id = {n.id: n for n in nodes}
    parent_map: dict[str, Optional[str]] = {}
    for place in places:
        place = by_id[place.id]
        if not place.mapId:
            continue
        parent = by_id.get(place.parentId or "")
        wanted = parent.mapId if parent is not None and parent.mapId else (element_map.id if element_map is not None else None)
        parent_map[place.mapId] = wanted
        doc = maps[place.mapId]
        if doc.parentId != wanted:
            doc.parentId = wanted
            maps_changed.add(doc.id)
        if doc.id in new_maps and wanted in maps:
            doc.width, doc.height = held_to(doc.width, doc.height, max(maps[wanted].width, maps[wanted].height))

    # A place's outline: one shape on its parent's map; none anywhere else.
    for doc in maps.values():
        for shape in doc.shapes:
            if shape.outlineOf and parent_map.get(shape.outlineOf, "-") != doc.id:
                shape.outlineOf = None
                maps_changed.add(doc.id)
    for place in places:
        place = by_id[place.id]
        child_id = place.mapId
        holder = maps.get(parent_map.get(child_id or "") or "")
        if child_id is None or holder is None:
            continue
        child = maps[child_id]
        outlines = [s for s in holder.shapes if s.outlineOf == child_id]
        for extra in outlines[1:]:
            extra.outlineOf = None
            maps_changed.add(holder.id)
        shape = outlines[0] if outlines else next(
            (s for s in holder.shapes if s.type != "line" and child_id in s.mapIds and not s.outlineOf), None,
        )
        if shape is None:
            shape = _outline_rectangle(holder, child, place.title)
            if shape is None:
                continue
            holder.shapes.append(shape)
            maps_changed.add(holder.id)
        if shape.outlineOf != child_id:
            shape.outlineOf = child_id
            maps_changed.add(holder.id)
        if child_id not in shape.mapIds:
            shape.mapIds = [child_id, *shape.mapIds][:MAP_MAX_PLACE_MAPS]
            maps_changed.add(holder.id)
        # Its map is pinned where its outline is (ST5), once on each map it is inside.
        if child.frame is None or child.frame.parent != holder.id:
            child.frame = fit_frame(holder, shape, child)
            maps_changed.add(child.id)
        # Its span is its outline's Built and Gone (ST10).
        if span_into(shape, place.span):
            maps_changed.add(holder.id)

    return PlaceSync(nodes, maps_changed, nodes_changed)


def _given(m: Optional[TimeMoment]) -> Optional[TimeMoment]:
    return m if m is not None and any(isinstance(v, int) for v in m.values.values()) else None


def span_into(shape: MapShape, span: Optional[TimeSpan]) -> bool:
    """A place's span written on its outline (ST10): its start a Built change first among its changes, its end a Gone change last, each at the
    span's moment (a change of them the map gave a note or a shape keeps those). Whether the outline changed."""
    start, end = (_given(span.start), _given(span.end)) if span is not None else (None, None)
    old = {c.id: c for c in shape.history if c.id in SPAN_IDS}
    rest = [c for c in shape.history if c.id not in SPAN_IDS]

    def change(cid: str, state: str, when: TimeMoment) -> MapPlaceChange:
        prior = old.get(cid)
        return MapPlaceChange(id=cid, at="", state=state, time=when.model_copy(deep=True), note=prior.note if prior else "",
                              points=[p.model_copy(deep=True) for p in prior.points] if prior and state == "built" else [])

    history = ([change(SPAN_START, "built", start)] if start else []) + rest + ([change(SPAN_END, "gone", end)] if end else [])
    if [c.model_dump(mode="json") for c in history] == [c.model_dump(mode="json") for c in shape.history]:
        return False
    shape.history = history
    return True


def keep_span_changes(before: MapDoc, body: MapDoc) -> None:
    """A map save keeps the span changes of its places' outlines as the places say (ST10: a span is changed through its place), with the note and
    shape the save gives them; a span change on any other shape goes, and one the save left out comes back."""
    kept = {(s.id, c.id): c for s in before.shapes for c in s.history if c.id in SPAN_IDS}
    for shape in body.shapes:
        sent = {c.id: c for c in shape.history if c.id in SPAN_IDS}
        rest = [c for c in shape.history if c.id not in SPAN_IDS]
        if not shape.outlineOf:
            if sent:
                shape.history = rest
            continue
        out = []
        for cid in SPAN_IDS:
            prior = kept.get((shape.id, cid))
            if prior is None:
                continue
            mine = sent.get(cid)
            out.append(prior.model_copy(update={"note": mine.note, "points": mine.points}) if mine is not None else prior)
        starts = [c for c in out if c.id == SPAN_START]
        ends = [c for c in out if c.id == SPAN_END]
        shape.history = starts + rest + ends


def forget_places(maps: dict[str, MapDoc], gone: set[str]) -> set[str]:
    """The outlines of places whose maps are gone (`gone`: their map ids) taken off the maps they were on. The ids of the maps changed."""
    changed: set[str] = set()
    for doc in maps.values():
        kept = [s for s in doc.shapes if s.outlineOf not in gone]
        if len(kept) != len(doc.shapes):
            doc.shapes = kept
            changed.add(doc.id)
    return changed


# ---------------------------------------------------------------------------
# The upgrade from before ST3
# ---------------------------------------------------------------------------


def _shape_level(shape: MapShape, doc: MapDoc) -> str:
    """The level of the place a named shape becomes: by its kind of marker or of region, or one below its map's."""
    if shape.kind and shape.kind.startswith("marker:"):
        lv = MARKER_LEVEL.get(shape.kind[len("marker:"):])
        if lv is not None and level_index(lv) > level_index(doc.level):
            return lv
    if shape.political:
        lv = POLITICAL_LEVEL.get(shape.political if isinstance(shape.political, str) else getattr(shape.political, "kind", ""))
        if lv is not None and level_index(lv) > level_index(doc.level):
            return lv
    return level_below(doc.level)


def _named_places_to_maps(maps: dict[str, MapDoc], new_id: NewId) -> set[str]:
    """Each named place of a map (a region or a biome shape with a name, its own map's or not) made a place's outline: the map it opens inside its
    own map is its place's map; a place with none gets a new one. The ids of the maps changed or made."""
    changed: set[str] = set()
    for doc in list(maps.values()):
        if not own_map(doc):
            continue
        for shape in doc.shapes:
            if not shape.name.strip() or shape.type == "line" or shape.outlineOf or shape.contour is not None:
                continue
            inside = next((i for i in shape.mapIds if own_map(maps.get(i)) and maps[i].parentId == doc.id
                           and not any(s.outlineOf == i for d in maps.values() for s in d.shapes)), None)
            if inside is None:
                if len(maps) >= MAP_MAX_PER_PROJECT:
                    continue
                child = new_map(new_id("map"), shape.name, _shape_level(shape, doc), doc.id, cap=max(doc.width, doc.height))
                maps[child.id] = child
                changed.add(child.id)
                inside = child.id
                shape.mapIds = [inside, *shape.mapIds][:MAP_MAX_PLACE_MAPS]
            shape.outlineOf = inside
            changed.add(doc.id)
    return changed


def _norm(text: str) -> str:
    return " ".join(text.split()).casefold()


def _scenes_to_places(pf: ProjectFile, nodes: list[PlotNode], maps: dict[str, MapDoc], new_id: NewId) -> tuple[list[PlotNode], bool]:
    """The names waiting in Places to sort linked to places: a key of a place on a map (`mapId/shapeId`) to the place that shape is the outline of
    (or the place of that map), a name to the place of that name or keyword, any other name to a new place of its own at the top. Returns the plot's
    nodes (with the new places) and whether the outline changed."""
    places = [n for n in nodes if n.kind == "place"]
    by_map = {p.mapId: p.id for p in places if p.mapId}
    by_name: dict[str, str] = {}
    for p in places:
        by_name.setdefault(_norm(p.title), p.id)
    for p in places:
        for k in p.keywords:
            by_name.setdefault(_norm(k), p.id)
    made: dict[str, str] = {}
    new_nodes: list[PlotNode] = []
    top = max((n.order for n in nodes if n.parentId is None and n.kind == "place"), default=-1) + 1
    changed = False

    def place_of_key(key: str) -> Optional[str]:
        map_id, _, shape_id = key.partition("/")
        doc = maps.get(map_id)
        if doc is None or not shape_id:
            return None
        while doc is not None and doc.versionOf:
            doc = maps.get(doc.versionOf)
        if doc is None:
            return None
        for shape in doc.shapes:
            if shape.id == shape_id and shape.outlineOf and shape.outlineOf in by_map:
                return by_map[shape.outlineOf]
        return by_map.get(doc.id)

    def visit(node: OutlineNode) -> None:
        nonlocal changed, top
        name = (node.location or "").strip()
        if not name or node.placeIds:
            return
        place = place_of_key(name) if "/" in name else None
        if place is None and "/" not in name:
            place = by_name.get(_norm(name))
        if place is None and "/" in name:
            return  # a key of a place that is gone: left as it is
        if place is None:
            key = _norm(name)
            place = made.get(key)
            if place is None:
                place = new_id("plot")
                made[key] = place
                by_name[key] = place
                new_nodes.append(PlotNode(id=place, kind="place", order=top, title=name[:200], level=DEFAULT_LEVEL))
                top += 1
        node.placeIds = [place]
        node.location = ""
        changed = True

    for node in pf.outline.nodes:
        visit(node)
    return [*nodes, *new_nodes], changed


def upgrade_project(pf: ProjectFile, new_id: NewId) -> bool:
    """A file from before Setting was a tree of places brought to it (see the module's notes); marks it to be written back. Idempotent."""
    if pf.schemaVersion >= SETTING_FILE_VERSION:
        return False
    if pf._unreadable.get("plot") is not None:
        return False
    before_plot = [n.model_dump(mode="json") for n in pf.plot.nodes]
    maps = {k: v.model_copy(deep=True) for k, v in pf.maps.items()}
    maps_changed = _named_places_to_maps(maps, new_id)
    synced = sync_places(pf.plot.nodes, maps, new_id)
    nodes = synced.nodes
    maps_changed |= synced.maps_changed
    outline_changed = False
    if pf._unreadable.get("outline") is None:
        nodes, outline_changed = _scenes_to_places(pf, nodes, maps, new_id)
        if outline_changed:
            again = sync_places(nodes, maps, new_id)
            nodes = again.nodes
            maps_changed |= again.maps_changed
    for map_id in maps_changed:
        pf.maps[map_id] = maps[map_id]
    pf.plot.nodes = nodes
    changed = bool(maps_changed) or outline_changed or [n.model_dump(mode="json") for n in nodes] != before_plot
    if changed:
        pf._places_upgraded = True
    return changed
