from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..deps import get_app_data_storage_root, get_storage_root
from ..storage import account_store, map_markers, map_trace, plot_elements, setting_places
from ..storage import project_store as store
from ..storage.schema import (
    LEVEL_OF_KIND,
    MAP_DEFAULT_LAYERS,
    MAP_FORMAT,
    MAP_LEVEL_DEFAULTS,
    MAP_MAX_PER_PROJECT,
    MAP_MAX_PLACE_MAPS,
    MAP_MAX_SIDE,
    METRES_PER_FOOT,
    MapBase,
    MapBiome,
    MapDoc,
    MapFloor,
    MapFrame,
    MapKind,
    MapLayer,
    MapLevel,
    MapShapePoint,
    MapShapeType,
    MapUnits,
    PlotNode,
    held_to,
    named_places,
    utcnow,
)

router = APIRouter(prefix="/api/projects/{project_id}/maps", tags=["maps"])


class MapSummary(BaseModel):
    id: str
    title: str
    kind: MapKind
    level: MapLevel
    parentId: Optional[str] = None
    order: int
    width: int
    height: int
    updatedAt: datetime
    versionOf: Optional[str] = None
    appliesFrom: Optional[str] = None
    floor: Optional[MapFloor] = None


class MapCreate(BaseModel):
    title: str = Field(default="Untitled map", max_length=120)
    # The level of the new map (none: the one its kind becomes, for a client from before levels).
    level: Optional[MapLevel] = None
    kind: MapKind = "world"
    units: MapUnits = "metric"
    width: int = Field(default=32, ge=1, le=MAP_MAX_SIDE)
    height: int = Field(default=24, ge=1, le=MAP_MAX_SIDE)
    cellSize: float = Field(default=1.0, gt=0, le=1_000_000)
    unit: str = Field(default="cells", max_length=20)
    parentId: Optional[str] = None
    # What lies under every shape (none: the level's default).
    base: Optional[MapBase] = None
    # A floor of the building it is inside (none: not a floor).
    floor: Optional[MapFloor] = None


def default_base(level: str, units: str) -> MapBase:
    """A new map's base: the level's biome at its height (in feet on an imperial map)."""
    defaults = MAP_LEVEL_DEFAULTS[level]
    factor = 1 / METRES_PER_FOOT if units == "imperial" else 1.0
    return MapBase(biome=defaults.base, height=round(defaults.baseHeight * factor))


def _is_inside(parents: dict[str, Optional[str]], map_id: str, ancestor: str) -> bool:
    """Whether `map_id` is `ancestor` or somewhere inside it."""
    seen: set[str] = set()
    current: Optional[str] = map_id
    while current is not None and current not in seen:
        if current == ancestor:
            return True
        seen.add(current)
        current = parents.get(current)
    return False


@router.get("", response_model=list[MapSummary])
def list_maps(project_id: str, root: Path = Depends(get_storage_root)) -> list[dict]:
    """The project's maps, without their cells."""
    return store.list_map_summaries(root, project_id)


@router.post("", response_model=MapDoc, status_code=201)
def create_map(project_id: str, body: MapCreate, root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root)) -> MapDoc:
    with store.transaction(root, project_id):
        account_store.check_add_to_project(app_root, root, project_id, "maps")
        parents = store.map_parents(root, project_id)
        if len(parents) >= MAP_MAX_PER_PROJECT:
            raise HTTPException(status_code=422, detail=f"a project holds at most {MAP_MAX_PER_PROJECT} maps")
        if body.parentId is not None and (body.parentId not in parents or store.load_map(root, project_id, body.parentId).versionOf):
            raise HTTPException(status_code=422, detail=f"no map '{body.parentId}' to put this one in")
        siblings = [m for m in store.list_map_summaries(root, project_id) if m["parentId"] == body.parentId]
        level = body.level or LEVEL_OF_KIND[body.kind]
        # No map is larger than the map it is inside (ST4): a new one is made to fit.
        if body.parentId is not None:
            parent = store.load_map(root, project_id, body.parentId)
            body.width, body.height = held_to(body.width, body.height, max(parent.width, parent.height))
        doc = MapDoc(
            id=store.new_id("map"), title=body.title, kind=MAP_LEVEL_DEFAULTS[level].kind, level=level, mapFormat=MAP_FORMAT, units=body.units,
            parentId=body.parentId, order=max((m["order"] for m in siblings), default=-1) + 1,
            width=body.width, height=body.height, cellSize=body.cellSize, unit=body.unit, base=body.base or default_base(level, body.units), floor=body.floor,
            layers=[MapLayer(id=i, name=n, kind=k) for i, n, k in MAP_DEFAULT_LAYERS],
        )
        store.save_map(root, project_id, doc)
    return doc


class Place(BaseModel):
    """A place of a map (a named symbol, region or biome shape): where a scene can happen. `key` is what a scene stores (`mapId/itemId`); `path` is the maps
    it is inside and its name; `kind` is the symbol's kind, or "area"."""

    key: str
    mapId: str
    placeId: str
    name: str
    path: str
    kind: str
    mapTitle: str
    mapIds: list[str]


def _titles_above(maps: dict[str, MapDoc], map_id: str) -> list[str]:
    """The titles of the maps a map is inside, outermost first, then its own."""
    out: list[str] = []
    seen: set[str] = set()
    current: Optional[str] = map_id
    while current is not None and current in maps and current not in seen:
        seen.add(current)
        out.append(maps[current].title)
        current = maps[current].parentId
    return list(reversed(out))


@router.get("/places/all", response_model=list[Place])
def list_places(project_id: str, root: Path = Depends(get_storage_root)) -> list[Place]:
    """Every place (named symbol or area) of every map, with the path of maps it is inside: the choices for a scene's location."""
    maps = {m.id: m for m in store.list_maps(root, project_id)}
    out: list[Place] = []
    for m in maps.values():
        if m.versionOf:
            continue  # a version's places are the first map's places again
        above = _titles_above(maps, m.id)
        for p in named_places(m):
            out.append(Place(
                key=f"{m.id}/{p.id}", mapId=m.id, placeId=p.id, name=p.name, path=" > ".join([*above, p.name]), kind=p.kind, mapTitle=m.title, mapIds=p.mapIds,
            ))
    return sorted(out, key=lambda p: (p.path.lower(), p.key))


class PlaceOutline(BaseModel):
    """A place's outline on the map it is in (ST4): the shape, and the map it opens (the place's own)."""

    shapeId: str
    mapId: str
    type: MapShapeType
    points: list[MapShapePoint]


class MapOutlines(BaseModel):
    """A map at a glance (ST4): its size and level, and the outlines of the places on it."""

    mapId: str
    level: MapLevel
    width: int
    height: int
    # Where it sits on the map it is inside (ST5), if it is a place's map.
    frame: Optional[MapFrame] = None
    outlines: list[PlaceOutline]


@router.get("/outlines/all", response_model=list[MapOutlines])
def list_outlines(project_id: str, root: Path = Depends(get_storage_root)) -> list[MapOutlines]:
    """Every map (not versions, nor floors) with the outlines of the places on it: the thumbnails of the Setting tree and the places inside places,
    drawn faint on a map."""
    out: list[MapOutlines] = []
    for m in store.list_maps(root, project_id):
        if m.versionOf or m.floor:
            continue
        outlines = [PlaceOutline(shapeId=s.id, mapId=s.outlineOf, type=s.type, points=s.points) for s in m.shapes if s.outlineOf and s.points]
        out.append(MapOutlines(mapId=m.id, level=m.level, width=m.width, height=m.height, frame=m.frame, outlines=outlines))
    return sorted(out, key=lambda o: o.mapId)


class ShapePlace(BaseModel):
    """What a drawn shape is made as a place with (ST4b): a name (none: the shape's, else "New place") and a level (none: the next one down)."""

    title: str = Field(default="", max_length=80)
    level: Optional[MapLevel] = None


class MadePlace(BaseModel):
    placeId: str
    mapId: str
    # The place as the plot holds it now, for the Writer to take in without reading the whole plot again.
    place: PlotNode


@router.post("/{map_id}/shapes/{shape_id}/place", response_model=MadePlace, status_code=201)
def make_place(
    project_id: str, map_id: str, shape_id: str, body: ShapePlace,
    root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root),
) -> MadePlace:
    """A shape drawn on a map made a place (ST4b): a map for it inside this one (no larger than it), the shape its outline, and the place in the
    Setting tree under this map's place (setting_places keeps them in step). 404 for an unknown shape; 422 for a line, a shape that is a place's
    outline already, or a map that is a floor or a version."""
    with store.transaction(root, project_id):
        account_store.check_add_to_project(app_root, root, project_id, "maps")
        holder = store.load_map(root, project_id, map_id)
        shape = next((s for s in holder.shapes if s.id == shape_id), None)
        if shape is None:
            raise HTTPException(status_code=404, detail=f"no shape '{shape_id}' on this map")
        if shape.type not in ("region", "biome"):
            raise HTTPException(status_code=422, detail="only a closed shape can be a place")
        if shape.outlineOf:
            raise HTTPException(status_code=422, detail="this shape is a place's outline already")
        if holder.versionOf or holder.floor:
            raise HTTPException(status_code=422, detail="a place is made on a map of its own")
        if len(store.map_parents(root, project_id)) >= MAP_MAX_PER_PROJECT:
            raise HTTPException(status_code=422, detail=f"a project holds at most {MAP_MAX_PER_PROJECT} maps")
        title = (body.title.strip() or shape.name.strip() or "New place")[:80]
        level = body.level or setting_places.level_below(holder.level)
        siblings = [m for m in store.list_map_summaries(root, project_id) if m["parentId"] == holder.id]
        doc = setting_places.new_map(
            store.new_id("map"), title, level, holder.id, order=max((m["order"] for m in siblings), default=-1) + 1, cap=max(holder.width, holder.height),
        )
        store.save_map(root, project_id, doc)
        shape.name = title
        shape.mapIds = [doc.id, *(i for i in shape.mapIds if i != doc.id)][:MAP_MAX_PLACE_MAPS]
        shape.outlineOf = doc.id
        store.save_map(root, project_id, holder)
    # The place is made by the plot's sync (a map of its own has a place, under the place of the map it is inside).
    plot = plot_elements.synced_plot(root, app_root, project_id)
    place = next((n for n in plot.nodes if n.kind == "place" and n.mapId == doc.id), None)
    if place is None:
        raise HTTPException(status_code=409, detail="the place could not be made")
    return MadePlace(placeId=place.id, mapId=doc.id, place=place)


class PlaceLevel(BaseModel):
    level: MapLevel


@router.put("/{map_id}/level", response_model=MapDoc)
def set_level(
    project_id: str, map_id: str, body: PlaceLevel,
    root: Path = Depends(get_storage_root), app_root: Path = Depends(get_app_data_storage_root),
) -> MapDoc:
    """A place set at another level from its node (R0 FX3): its map is at that level, and the place follows (setting_places keeps them in step).
    A map with nothing on it yet, and nothing inside it, starts over as a new map of that level, as if the place had been made there; a map
    with something on it keeps what it has. 422 for a floor or a version (they are not places)."""
    with store.transaction(root, project_id):
        doc = store.load_map(root, project_id, map_id)
        if not setting_places.own_map(doc):
            raise HTTPException(status_code=422, detail="a floor or a version has no level of its own")
        if doc.level != body.level:
            others = store.list_map_summaries(root, project_id)
            inside = sum(1 for m in others if m["parentId"] == map_id or m["versionOf"] == map_id)
            cap: Optional[int] = None
            if doc.parentId is not None and any(m["id"] == doc.parentId for m in others):
                above = store.load_map(root, project_id, doc.parentId)
                cap = max(above.width, above.height)
            doc = setting_places.at_level(doc, body.level, cap=cap, blank=setting_places.is_blank(doc, inside))
            doc.updatedAt = utcnow()
            store.save_map(root, project_id, doc)
    # The place takes its map's level, and a map that started over is pinned again where its outline is.
    plot_elements.synced_plot(root, app_root, project_id)
    return store.load_map(root, project_id, map_id)


@router.get("/{map_id}", response_model=MapDoc)
def get_map(project_id: str, map_id: str, root: Path = Depends(get_storage_root)) -> MapDoc:
    return store.load_map(root, project_id, map_id)


@router.put("/{map_id}", response_model=MapDoc)
def put_map(project_id: str, map_id: str, body: MapDoc, root: Path = Depends(get_storage_root)) -> MapDoc:
    """Replace a map (its shapes, layers, place in the tree). The id in the body must be the one in the path. A map from before levels (an old map file
    being imported) is traced into biome shapes first; the painted cells and palette a traced map keeps are not for a save to change."""
    if body.id != map_id:
        raise HTTPException(status_code=422, detail="the map's id does not match the address")
    with store.transaction(root, project_id):
        parents = store.map_parents(root, project_id)
        if map_id not in parents:
            raise store.MapNotFoundError(project_id, map_id)
        before = store.load_map(root, project_id, map_id)
        if body.mapFormat < map_trace.TRACED_FORMAT:
            own: dict[str, MapBiome] = {b.id: b for b in store.list_project_biomes(root, project_id)}
            known = set(own)
            map_trace.upgrade_map(body, own)
            store.add_project_biomes(root, project_id, [b for bid, b in sorted(own.items()) if bid not in known])
        elif before.mapFormat >= map_trace.TRACED_FORMAT:
            body.cells, body.terrains, body.legacyGrid, body.kind, body.theme = before.cells, before.terrains, before.legacyGrid, before.kind, before.theme
        # Symbols (an old map file) become marker shapes; the symbols a map kept from before are not for a save to change.
        if body.mapFormat < map_markers.MARKER_FORMAT or body.symbols:
            body.mapFormat = min(body.mapFormat, map_markers.MARKER_FORMAT - 1)
            map_markers.upgrade_map(body)
        else:
            body.legacySymbols = before.legacySymbols
        # Whether a map is a version, and of which, is not for a save to change; a version is not in the tree.
        body.versionOf = before.versionOf
        # Where a place's map (or the Setting element's) is follows the places (ST3, setting_places.py), and so do the outlines of places: a save
        # keeps them as they are, and an outline left out of it comes back.
        try:
            placed = {n.mapId for n in store.load_plot(root, project_id).nodes if n.mapId and n.kind in ("place", "element")}
        except store.ShardCorruptError:
            placed = set()
        if map_id in placed:
            body.parentId = before.parentId
        # Where a place's map sits on its parent is pinned by the places (ST5), not by a save.
        body.frame = before.frame
        outlines = {s.id: s for s in before.shapes if s.outlineOf}
        for shape in body.shapes:
            shape.outlineOf = outlines[shape.id].outlineOf if shape.id in outlines else None
        sent = {s.id for s in body.shapes}
        body.shapes.extend(s for s in before.shapes if s.outlineOf and s.id not in sent)
        # A place's span is its outline's Built and Gone (ST10): changed through the place, not by a save.
        setting_places.keep_span_changes(before, body)
        if body.versionOf:
            body.parentId = None
        if body.parentId is not None and (body.parentId not in parents or _is_inside(parents, body.parentId, map_id) or store.load_map(root, project_id, body.parentId).versionOf):
            raise HTTPException(status_code=422, detail="a map cannot be put inside itself or inside a map it holds")
        # A map made larger cannot grow past the map it is inside (ST4; one that was larger before keeps its size).
        if body.parentId is not None and (body.width, body.height) != (before.width, before.height):
            above = store.load_map(root, project_id, body.parentId)
            cap = max(above.width, above.height)
            if max(body.width, body.height) > max(cap, max(before.width, before.height)):
                raise HTTPException(status_code=422, detail=f"a map is no larger than the map it is inside ({cap} squares a side)")
        # A place opens maps that are there, and not this one.
        for item in [*body.symbols, *body.shapes]:
            item.mapIds = [m for m in item.mapIds if m in parents and m != map_id]
        body.updatedAt = utcnow()
        store.save_map(root, project_id, body)
    return body


@router.delete("/{map_id}", status_code=204)
def delete_map(project_id: str, map_id: str, root: Path = Depends(get_storage_root)) -> None:
    """Delete a map; the maps inside it move up to its parent."""
    store.delete_map(root, project_id, map_id)


# (ST10: versions are gone: a map's shapes keep their changes at points of the story and moments; map_versions.py folded the old ones in.)
