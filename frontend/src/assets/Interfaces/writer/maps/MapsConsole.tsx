import { useEffect, useMemo, useRef, useState } from 'react'
import { storyPoints } from '../characters/story'
import { useCast } from '../characters/castStore'
import type { JourneyState } from './JourneysPanel'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { hasPending, usePendingOpen } from '../links/worldNav'
import { SaveCluster } from '../../../../components/SaveCluster'
import { useToolSave } from '../../../../lib/toolSaves'
import { setAutosaveMode, useSettings } from '../../../../settings/settingsStore'
import { autosaveModeOf } from '../../../../theme/types'
import { ContourIcon, FollowIcon, CursorIcon, ChevronLeftIcon, DoorIcon, GridLinesIcon, HandIcon, HeightsIcon, LakeIcon, OrbitIcon, PathIcon, RedoIcon, RiverIcon, RouteIcon, RulerIcon, SparkleIcon, SpotHeightIcon, StampIcon, TextSizeIcon, WaterIcon } from '../../../icons'
import { GenerateDialog } from './GenerateDialog'
import { asRoute } from './mapRoutes'
import MapCanvas, { type MapTool } from './MapCanvas'
import { MapList } from './MapList'
import { FloorBar } from './FloorBar'
import type { MapOpeningKind } from '../../../../api/types'
import { addStop, journeysOf, whereAt } from './mapJourneys'
import type { JourneyView } from './mapDrawJourneys'
import { MapSide } from './MapSide'
import { addContour, addDownhill, addLabel, addLake, addSpot, addLibraryShape, addOpening, addOrbit, addRefinedLine, addShape, addWay, addTemplateShape, combineShapes, findItem, isMarker, isSpace, refilledLake, removeItem, replaceShape, type AreaLook, type ItemRef } from './mapItems'
import { environmentLocked, layerLocked, mapPath, metaEdit, type MapDraft } from './mapModel'
import { builtAt, draftAt, draftFromAt, shapeFromAt } from './mapHistory'
import { TimeBar, type SceneHere } from './TimeBar'
import { pointSpot } from '../storyTime'
import { fitInBox, ownBox, shapeFromLibrary } from './mapLibrary'
import { templatePoints } from './mapTemplates'
import { cutShape, mergeShapes, splitShape, type CombineAction } from './mapCombine'
import { newSeed } from './mapOutline'
import { markerName } from './mapShapeSeed'
import type { ShapeSource } from './ShapesPanel'
import { offeredBiomes, resolveBiome, useBiomes } from './mapBiomes'
import { heightAt, heightsOf, mapHeightRange } from './mapHeights'
import { POLITICAL_LEVELS } from './mapLevels'
import { formatHeight, heightUnit } from './mapUnits'
import { DEFAULT_LINE_PEN, DEFAULT_REGION_PEN, LINE_PRESETS, NEW_RIVER, hitShape, type Pen, type Rect } from './mapShapes'
import { isRiver, joinEnd } from './mapRivers'
import { isRoad, roadOf } from './mapRoads'
import { fillBasin, riverMask, runDownhill, waterMask } from './mapWater'
import type { WaterTools } from './WaterFields'
import type { HeightTools } from './HeightFields'
import { contourHeight, heightStepOf, isElevation } from './mapContours'
import { CONTOUR_COLOUR } from './mapDrawHeights'
import { HeightProfile } from './HeightProfile'
import { change, setHeightStep } from './mapModel'
import { contoursFromHeights, needsContours } from './mapConvertHeights'
import type { MapRiver, MapShape as Shape } from '../../../../api/types'
import { levelDef } from './mapLevels'
import { formatDistance } from './mapView'
import { useMaps } from './useMaps'
import { countsAtPlaces } from '../items/itemModel'
import { useItemStore } from '../items/itemStore'
import { makePlaceOfShape } from '../../../../api/mapsApi'
import type { MapLevel, MapOpening, MapShape } from '../../../../api/types'
import { isRoom, openingStateAt } from './mapWalls'
import { WAY_SIZE, defaultWayTarget, wayPoints, type MapWay } from './mapWays'
import { useStoredState } from '../storage'
import { refreshOutlines, useInherited, useStackShapes } from './placeOutlines'
import { MakePlaceMenu, RefineMenu, ShapeBar } from './ShapeBar'
import { drawnAlike, isUp, outlineOnParent, toChild, withGround } from './mapInherit'
import { apply as applyMat } from './mapTransform'
import { followWelds, unweldPoint, weldPoints, type PointRef } from './mapWelds'
import { withShape } from './mapItems'
import './maps.scss'

// The tools: no pens for areas (M1). A biome area or a region is placed as a shape and reshaped by its points; only a line (a river, a road, a wall) is drawn
// point by point.
const TOOLS: Array<{ tool: MapTool; label: string; Icon: typeof CursorIcon }> = [
  { tool: 'select', label: 'Select and move', Icon: CursorIcon },
  { tool: 'shape', label: 'Place a shape', Icon: StampIcon },
  { tool: 'orbit', label: 'Draw an orbit', Icon: OrbitIcon },
  { tool: 'opening', label: 'Put a door or window in a wall', Icon: DoorIcon },
  { tool: 'label', label: 'Place a label', Icon: TextSizeIcon },
  { tool: 'line', label: 'Draw a line', Icon: PathIcon },
  { tool: 'river', label: 'Draw a river from its source', Icon: RiverIcon },
  { tool: 'lake', label: 'Fill a hollow with a lake', Icon: LakeIcon },
  { tool: 'contour', label: 'Draw a contour', Icon: ContourIcon },
  { tool: 'spot', label: 'Place a spot height', Icon: SpotHeightIcon },
  { tool: 'route', label: 'Plan a route', Icon: RouteIcon },
  { tool: 'measure', label: 'Measure a distance', Icon: RulerIcon },
  { tool: 'journey', label: 'Add a stop to a journey', Icon: FollowIcon },
  { tool: 'hand', label: 'Move the view', Icon: HandIcon },
]
const NEW_LABEL_SIZE = 1.5
const newChangeId = () => Math.random().toString(36).slice(2, 8)
// What a route is drawn with (M4): a dashed way in the ink of the map, its points curves.
const ROUTE_PEN: Pen = { style: 'dashed', color: null, width: 0.2, smooth: true, fill: null, opacity: 1, pattern: 'solid', political: null }
// ST8: a contour as it is drawn: a thin brown line, not filled.
const CONTOUR_PEN: Pen = { style: 'solid', color: CONTOUR_COLOUR, width: 0.12, smooth: false, fill: null, opacity: 0, pattern: 'solid', political: null }

// The view of a map, remembered on this computer for each map: its biomes, or its nations (planetary to regional maps).
export type MapViewMode = 'biomes' | 'nations'
const viewKey = (mapId: string) => `scriblr.maps.view.${mapId}`
function readView(mapId: string): MapViewMode {
  try { return localStorage.getItem(viewKey(mapId)) === 'nations' ? 'nations' : 'biomes' } catch { return 'biomes' }
}
function keepView(mapId: string, mode: MapViewMode) {
  try { if (mode === 'nations') localStorage.setItem(viewKey(mapId), mode); else localStorage.removeItem(viewKey(mapId)) } catch { /* not kept */ }
}

// Project > Maps: the maps of the setting, each of a level (intergalactic down to interior). A list of maps (nested ones under the map they are in), the open
// map as a canvas to place shapes on from templates and libraries (biome areas, regions and markers), to draw lines and to place labels on (pan and zoom, a
// pointer that picks and moves things and their points, undo), and beside it the biomes, the shapes, the lines, the layers and the map's own fields (its
// level, units, the scale bar, compass and legend). Edits
// save the way the Writer's do: the Save button, and autosave when the user has turned it on.
// A scene of the project, for the places: its location is the key of a place (or old text, from before there were places).
// `placeIds`: the places of Setting it is set at (ST3), read by a place's outline on its parent's map.
export interface ScenePlace { id: string; title: string; location: string; placeIds?: string[] }

export default function MapsConsole({ projectId, projectTitle = '', scenes = [], onSetLocation, plotNodes = [], onOpenPlot, outline = [], onOpenScene, mapId, onMapsChanged, onPlaceDetails, onPlaceMade, startAt }: {
  projectId: string
  // That one place's map (and the maps inside it), without the list of maps: the Plot's editor of a place's plotline (SL5c).
  mapId?: string
  // The open project's title (kept with a shape saved to My shapes).
  projectTitle?: string
  // The outline, for the points of the story that versions and journeys are tied to.
  outline?: OutlineNode[]
  scenes?: ScenePlace[]
  // The plot's nodes, to link a place to, and how to open one.
  plotNodes?: PlotNode[]
  onOpenPlot?: (nodeId: string) => void
  onOpenScene?: (nodeId: string) => void
  // Give a scene another location (a place key, or '' for none): what the old-locations tool changes.
  onSetLocation?: (sceneId: string, location: string) => void
  // The maps of their own (not floors, nor versions) changed: one made, renamed, set at another level or moved (ST3: each is a place, kept in step by the backend).
  onMapsChanged?: () => void
  // A right-click on a place's outline (or, with none under it, on the map): that place's details, by its map's id (ST4b; the Plot's place map).
  onPlaceDetails?: (mapId: string) => void
  // A drawn shape made a place by the server: the place as the plot now holds it (ST4b).
  onPlaceMade?: (place: PlotNode) => void
  // ST10: the chapter or scene chosen in the Outline: the map opens at its time (at the start when it has none).
  startAt?: string | null
}) {
  const m = useMaps(projectId)
  // On the desk the bar's Save saves the map and its Undo acts on it (R0 FX5): there is no Save, Undo or Redo of its own then.
  const page = useRef<HTMLDivElement>(null)
  const hosted = useToolSave({ status: m.saveStatus, countdown: m.saveCountdown, save: m.saveNow, history: { canUndo: m.canUndo, canRedo: m.canRedo, onUndo: m.undo, onRedo: m.redo } }, page)
  const ownMaps = m.status === 'ready' ? m.maps.filter(s => !s.floor && !s.versionOf).map(s => `${s.id}|${s.title}|${s.level}|${s.parentId ?? ''}`).sort().join('\n') : null
  const seenMaps = useRef<string | null>(null)
  useEffect(() => {
    if (ownMaps === null) return
    if (seenMaps.current !== null && seenMaps.current !== ownMaps) onMapsChanged?.()
    seenMaps.current = ownMaps
  }, [ownMaps, onMapsChanged])
  const biomes = useBiomes(projectId)
  const points = useMemo(() => storyPoints(outline), [outline])
  const { cast } = useCast(projectId)
  const [journey, setJourney] = useState<JourneyState>(() => ({ journeyId: null, showPaths: true, atPoint: startAt && !Number.isNaN(pointSpot(points, startAt).t) ? startAt : '', stopPoint: '' }))
  // How many items are kept at each place of the project at the map's point of the story (the end of it when none is chosen): the badges on the places.
  const { items } = useItemStore(projectId)
  const placeCounts = useMemo(() => countsAtPlaces(items, points, journey.atPoint || null), [items, points, journey.atPoint])
  const { ui } = useSettings()
  const [tool, setTool] = useState<MapTool>('select')
  // The biome a new biome area is made in (one the map's level offers; the first it offers when this one is not), and what new areas do to the height.
  const [biome, setBiome] = useState('forest')
  const [areaLook, setAreaLook] = useState<AreaLook>({ heightMode: 'none', height: 500, profile: 'hill', slope: 0 })
  // The Biomes or Nations view of the open map.
  const [viewMode, setViewMode] = useState<MapViewMode>('biomes')
  const [grid, setGrid] = useState(true)
  const [hoverAt, setHoverAt] = useState<[number, number] | null>(null)
  // What the Place a shape tool places, and the chosen shape being combined with one picked on the map.
  const [shapeSource, setShapeSource] = useState<ShapeSource | null>(null)
  const [combining, setCombining] = useState<{ action: CombineAction; id: string } | null>(null)
  const [combineNote, setCombineNote] = useState<string | null>(null)
  // What the opening tool puts in a wall, and how wide (cells); a note when a click was not on a wall.
  const [openingKind, setOpeningKind] = useState<MapOpeningKind>('door')
  const [openingWidth, setOpeningWidth] = useState(1)
  const [openingNote, setOpeningNote] = useState<string | null>(null)
  // What new lines are drawn with (the line tool's pen), and what new regions are made with (the Shapes panel's kind of region).
  const [linePen, setLinePen] = useState<Pen>(DEFAULT_LINE_PEN)
  const [regionPen, setRegionPen] = useState<Pen>(DEFAULT_REGION_PEN)
  const [picked, setPicked] = useState<ItemRef | null>(null)
  // The label that was just placed: its text takes the cursor.
  const [fresh, setFresh] = useState<string | null>(null)
  const [hover, setHover] = useState<[number, number] | null>(null)
  // What the Measure tool says of its path.
  const [measured, setMeasured] = useState<string | null>(null)
  const [blocked, setBlocked] = useState(false)
  // The Generate a map dialog (M6) is open.
  const [generating, setGenerating] = useState(false)
  // ST4b: points snap to the grid (kept for the writer), the chosen point of the chosen shape, welding it, and the right-click menu that makes a place.
  const [snap, setSnap] = useStoredState<boolean>('scriblr.writer.maps.snap', true)
  // ST7: the River tool runs a river downhill (kept for the writer); the Water view; what new rivers and lakes are made with; a note when a click made
  // no water.
  const [downhill, setDownhill] = useStoredState<boolean>('scriblr.writer.maps.downhill', true)
  const [waterView, setWaterView] = useStoredState<boolean>('scriblr.writer.maps.water', false)
  const [newRiver, setNewRiver] = useState<MapRiver>(NEW_RIVER)
  const [lakeBiome, setLakeBiome] = useState('freshwater')
  const [waterNote, setWaterNote] = useState<string | null>(null)
  // ST8: the Heights view (kept for the writer), new contours a step below the one round them, and the Measure tool's path for the height profile.
  const [heightsView, setHeightsView] = useStoredState<boolean>('scriblr.writer.maps.heights', false)
  const [hollowNext, setHollowNext] = useState(false)
  const [measurePath, setMeasurePath] = useState<Array<[number, number]>>([])
  const [node, setNode] = useState<number | null>(null)
  const [welding, setWelding] = useState(false)
  const [menu, setMenu] = useState<{ shapeId: string; left: number; top: number } | null>(null)
  const [making, setMaking] = useState<{ busy: boolean; problem: string }>({ busy: false, problem: '' })
  const stage = useRef<HTMLDivElement | null>(null)
  const { draft } = m
  // ST5: what this map takes from the map above (when it is a place's map, pinned on it): its ground, lines, neighbours and outline. The outline is kept on
  // the map above and locked here until unlocked (`outlineOpen`); `outlineEdit` is it as it is being reshaped, until the map above is read again.
  const inherited = useInherited(projectId, draft)
  // ST6: the map above as a faint guide on the map below it, and the tunnels of the map below on a map of land.
  const stack = useStackShapes(projectId, draft, m.status === 'ready' ? m.maps : null)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [outlineEdit, setOutlineEdit] = useState<MapShape | null>(null)
  const [refining, setRefining] = useState<{ lineId: string; left: number; top: number } | null>(null)
  useEffect(() => { setOutlineEdit(null) }, [inherited])
  // The map at the point of the story chosen (M3): each place as it is then. The canvas shows it; what is changed on it goes back on the map as it is kept
  // (a place's new shape to its change at that point). `dragBase` is the map as it was when a drag began.
  const at = journey.atPoint
  // ST10: the scenes set on this map's places (the map's own place and those outlined on it), for the time bar.
  const scenesHere = useMemo<SceneHere[]>(() => {
    if (!draft) return []
    const mapIds = new Set([draft.id, ...draft.shapes.flatMap(s => (s.outlineOf ? [s.outlineOf] : []))])
    const placeIds = new Set(plotNodes.filter(n => n.kind === 'place' && n.mapId && mapIds.has(n.mapId)).map(n => n.id))
    return outline.filter(n => n.kind === 'scene' && (n.placeIds ?? []).some(id => placeIds.has(id))).map(n => ({ id: n.id, title: n.title.trim() || 'Untitled scene' }))
  }, [draft, plotNodes, outline])
  const shown = useMemo(() => (draft ? draftAt(draft, points, at) : null), [draft, points, at])
  // The outline unlocked (not on a map at a point of the story): a shape of the canvas, under the map's own, held to the map above.
  const aboveMap = inherited ? m.maps.find(x => x.id === inherited.parentId) : undefined
  const aboveTitle = aboveMap?.title || 'the map above'
  const outlineOn = Boolean(inherited?.outline && outlineOpen && !at)
  const outlineShape = useMemo<MapShape | null>(() => {
    const o = outlineOn ? outlineEdit ?? inherited?.outline ?? null : null
    // Its line only (a region is filled as much as its opacity), dashed, without its name.
    return o ? { ...o, type: o.type === 'line' ? 'line' : 'region', fill: null, opacity: 0, style: 'dashed', color: null, width: 0.3, pattern: 'solid', biome: null, political: null, name: '' } : null
  }, [outlineOn, outlineEdit, inherited])
  // What is drawn as taken: with the outline as it is being reshaped.
  const inhShown = useMemo(() => (inherited && outlineEdit ? { ...inherited, outline: outlineEdit } : inherited), [inherited, outlineEdit])
  const canvasDraft = useMemo(() => {
    const base = shown ?? draft
    return base && outlineShape ? { ...base, shapes: [outlineShape, ...base.shapes] } : base
  }, [shown, draft, outlineShape])
  // What the outline is held to: the map above, in this map's squares.
  const aboveBox = useMemo(() => {
    if (!inherited || !draft?.frame || !aboveMap) return null
    const m0 = toChild(draft.frame)
    const [x0, y0] = applyMat(m0, 0, 0), [x1, y1] = applyMat(m0, aboveMap.width, aboveMap.height)
    return { x0, y0, x1, y1 }
  }, [inherited, draft?.frame, aboveMap])
  const dragBase = useRef<MapDraft | null>(null)
  // ST6: each door, window or arch as it is at the point of the story shown.
  const openingState = useMemo(() => (at ? (o: MapOpening) => openingStateAt(o, points, at) : undefined), [at, points])
  useEffect(() => { dragBase.current = null }, [m.openId, at])
  // ST8: a map opened with old heights (biome areas that raise, lower or set the land) has them turned into contours and spot heights, saved at once (the
  // project as it was is kept as a backup by the server); a note says so until another map is opened.
  const [heightsNote, setHeightsNote] = useState<string | null>(null)
  const convertedFor = useRef<string | null>(null)
  // (On a place's map pinned on a map drawn alike, it waits for the land of the map above, so the contours are at the heights the land is drawn at.)
  const aboveSummary = draft?.frame && draft.parentId && draft.frame.parent === draft.parentId ? m.maps.find(x => x.id === draft.parentId) : undefined
  const waitsForAbove = Boolean(draft && aboveSummary && drawnAlike(aboveSummary.level, draft.level) && inherited?.parentId !== draft.parentId)
  useEffect(() => {
    if (m.status !== 'ready' || !draft || convertedFor.current === draft.id) return
    if (needsContours(draft) && waitsForAbove) return
    convertedFor.current = draft.id
    setHeightsNote(null)
    if (!needsContours(draft)) return
    const taken = new Set(draft.shapes.map(s => s.id))
    const makeId = (prefix: string) => { let id = `${prefix}_${newChangeId()}`; while (taken.has(id)) id = `${prefix}_${newChangeId()}`; taken.add(id); return id }
    const out = contoursFromHeights({ ...draft, above: inherited?.parentId === draft.parentId ? inherited.above : null }, biomes.index, makeId)
    if (!out || !m.apply(change(draft, { shapes: out.shapes }))) return
    void m.saveNow()
    const unit = heightUnit(draft.units)
    setHeightsNote(`The heights of this map's areas are now ${out.contours} contour${out.contours === 1 ? '' : 's'} and ${out.spots} spot height${out.spots === 1 ? '' : 's'}, a step of ${out.step} ${unit} apart. The project as it was is kept as a backup.`)
  }, [m, draft, biomes.index, inherited, waitsForAbove])

  // The first map opens by itself.
  useEffect(() => {
    if (m.status === 'ready' && m.openId === null && mapId && !hasPending('place')) { void m.open(mapId); return }
    if (m.status === 'ready' && m.openId === null && m.maps.length > 0 && !hasPending('place')) void m.open(m.maps[0].id)
    // Only when the list has loaded (opening is not repeated after a map is closed by deleting it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.status])
  // Another shape chosen (or another map): welding stops, and the menu goes unless it is for the shape now chosen (a right-click chooses it too).
  const pickedKey = picked ? `${picked.kind}:${picked.id}` : ''
  useEffect(() => {
    setWelding(false)
    setMenu(old => (old && pickedKey === `shape:${old.shapeId}` ? old : null))
  }, [m.openId, pickedKey])
  useEffect(() => { setOutlineOpen(false); setRefining(null) }, [m.openId])
  useEffect(() => { setBlocked(false); setPicked(null); setFresh(null); setMeasured(null); setJourney(j => ({ ...j, journeyId: null })); setViewMode(m.openId ? readView(m.openId) : 'biomes'); setCombining(null); setCombineNote(null); setTool(t => (t === 'orbit' || t === 'opening' || t === 'contour' || t === 'spot' ? 'select' : t)); setOpeningNote(null) }, [m.openId])
  // A link from another console asked for a place: its map opens, and the place (a symbol or an area) is chosen on it.
  const wanted = useRef<{ mapId: string; placeId: string } | null>(null)
  const pickPlace = (doc: NonNullable<typeof draft>, placeId: string) => {
    if (doc.shapes.some(s => s.id === placeId)) setPicked({ kind: 'shape', id: placeId })
  }
  usePendingOpen('place', m.status === 'ready', key => {
    const [mapId, placeId] = key.split('/')
    wanted.current = { mapId, placeId }
    if (m.openId === mapId && m.draft) pickPlace(m.draft, placeId)
    else void m.open(mapId)
  })
  useEffect(() => {
    const want = wanted.current
    if (!want || !m.draft || m.draft.id !== want.mapId) return
    wanted.current = null
    pickPlace(m.draft, want.placeId)
  }, [m.openId, m.draft])
  // The chosen biome stays one the map's level offers, and the chosen item one that is still on it (an undo can take it away).
  const offered = draft ? offeredBiomes(biomes.index, draft.level) : []
  const chosenBiome = offered.some(b => b.id === biome) ? biome : offered[0]?.id ?? biome
  // (An item on a layer that was locked is let go: a locked layer cannot be changed.)
  const chosenItem = canvasDraft && picked ? findItem(canvasDraft, picked) : undefined
  const selected = canvasDraft && picked && chosenItem && (isUp(picked.id) || !layerLocked(canvasDraft, chosenItem.layerId)) ? picked : null
  // The chosen shape is the place's outline (kept on the map above): the side panel has nothing of it.
  const outlineChosen = selected?.kind === 'shape' && isUp(selected.id)
  const ownSelected = outlineChosen ? null : selected
  // The environment locked (M2): templates make regions on the layer of shapes, and the biomes and the Base stay as they are.
  const envLocked = draft ? environmentLocked(draft) : false
  // Combining stops when the shape it was for is no longer the chosen one.
  const combineNow = combining && selected?.kind === 'shape' && selected.id === combining.id ? combining : null

  // The journeys as the canvas draws them, and a click of the Journey tool: a stop at a cell of the chosen journey, from the point new stops are from.
  const journeyView = useMemo<JourneyView | undefined>(() => {
    if (!draft || (journeysOf(draft).length === 0)) return undefined
    return {
      list: journeysOf(draft), names: new Map(cast.map(c => [c.id, c.name])), selectedId: journey.journeyId, showPaths: journey.showPaths,
      at: journey.atPoint ? whereAt(journeysOf(draft), points, journey.atPoint) : null,
    }
  }, [draft, cast, journey, points])
  // The badges of the open map's places.
  const itemCounts = useMemo(() => {
    if (!draft || placeCounts.size === 0) return undefined
    const out = new Map<string, number>()
    for (const sh of draft.shapes) { const n = placeCounts.get(`place:${draft.id}/${sh.id}`); if (n) out.set(sh.id, n) }
    return out
  }, [draft, placeCounts])
  if (m.status === 'error') {
    return (
      <div className="mapNote" role="alert">
        <p>{m.loadError ?? 'The maps could not be loaded.'}</p>
        <button type="button" className="mapIconBtn" aria-label="Try loading again" title="Try loading again" onClick={() => { void m.reload() }}><RedoIcon size={18} /></button>
      </div>
    )
  }
  if (m.status === 'loading') return <p className="mapNote" role="status">Loading the maps…</p>

  // The land under the pointer: the topmost biome area there with a biome, or the base, and the height there (none on a map of space or a building).
  const nationsShown = Boolean(draft && POLITICAL_LEVELS.includes(draft.level) && viewMode === 'nations')
  const under = (() => {
    if (!hoverAt || !draft) return null
    const land = withGround(draft, inherited)
    let id = land.base.biome
    for (const s of land.shapes) if (s.type === 'biome' && s.biome && hitShape(s, hoverAt[0], hoverAt[1], 0)) id = s.biome
    const grid = heightsOf(land, biomes.index)
    return { name: resolveBiome(biomes.index, id).name, height: grid ? heightAt(grid, hoverAt[0], hoverAt[1]) : null }
  })()

  // ---- water (ST7) ----
  // On a map of land with heights, the River tool runs a river downhill from a click (else it is drawn point by point) and the Lake tool fills a hollow.
  const landMap = draft ? levelDef(draft.level).drawn === 'biomes' : false
  const hasHeights = Boolean(draft && landMap && mapHeightRange(draft) > 0)
  const riverByHand = !downhill || !hasHeights
  const riverPen: Pen = { ...LINE_PRESETS.find(pr => pr.id === 'river')!.pen, river: newRiver, width: Math.max(newRiver.source, newRiver.mouth) }
  const lakeBiomes = draft ? offeredBiomes(biomes.index, draft.level).filter(b => b.group === 'water').map(b => ({ id: b.id, name: b.name })) : []
  const lakeWater = lakeBiomes.some(b => b.id === lakeBiome) ? lakeBiome : lakeBiomes[0]?.id ?? 'saltwater'
  // The land as it is drawn (with what it takes from above): its heights and the samples that are water (without one lake, to fill it again).
  function waterOf(without?: string) {
    if (!draft) return null
    const base = shown ?? draft
    const ground = withGround(without ? { ...base, shapes: base.shapes.filter(s => s.id !== without) } : base, inherited)
    const grid = heightsOf(ground, biomes.index)
    return grid ? { grid, water: waterMask(ground, biomes.index, grid) } : null
  }
  // Shapes put on the map shown at a point are built there (M3).
  const builtHereAll = (c: NonNullable<ReturnType<typeof addShape>>['change'], ids: string[]) => {
    if (!at || !draft) return c
    const after = { ...c.draft, shapes: c.draft.shapes.map(s => (ids.includes(s.id) ? builtAt(s, at, newChangeId) : s)) }
    return { draft: after, edit: metaEdit(draft, after) }
  }
  function waterClick(kind: 'river' | 'lake', x: number, y: number) {
    if (!draft) return
    setBlocked(false)
    const w = waterOf()
    if (!w) { setWaterNote('This map has no heights for water to run down or fill.'); return }
    const range = mapHeightRange(draft)
    if (kind === 'lake') {
      const basin = fillBasin(w.grid, w.water, x, y, range, draft.width, draft.height)
      if (!basin) { setWaterNote('There is no hollow there to fill. Draw a contour a step below the land round it first (Heights), or draw the water as a Freshwater or Saltwater biome area.'); return }
      const r = addLake(draft, basin, lakeWater, newChangeId)
      if (!r) { setBlocked(true); return }
      if (!m.apply(builtHereAll(r.change, [r.id]))) return
      setWaterNote(null)
      setPicked({ kind: 'shape', id: r.id })
      setFresh(null)
      return
    }
    const rivers = [...draft.shapes.filter(s => isRiver(s)), ...(inherited?.lines.filter(s => isRiver(s)) ?? [])]
    const run = runDownhill(w.grid, w.water, riverMask(rivers, w.grid), x, y, range, draft.width, draft.height)
    if (run.problem) {
      setWaterNote(run.problem === 'in-water' ? 'That is in the water already: click a river\u2019s source on the land.' : 'The land falls nowhere from there. Click higher ground, or switch Runs downhill off to draw the river by hand.')
      return
    }
    const r = addDownhill(draft, run, riverPen, lakeWater, 0.6 / w.grid.s, newChangeId)
    if (!r) { setBlocked(true); return }
    if (!m.apply(builtHereAll(r.change, [...r.ids, ...r.lakeIds]))) return
    setWaterNote(null)
    setPicked({ kind: 'shape', id: r.ids[0] })
    setFresh(null)
  }
  // A lake filled again to a level (none: to the brim), from the point it was first filled from.
  function refillLake(lake: Shape, level?: number): Shape | null {
    if (!draft || !lake.lake) return null
    const w = waterOf(lake.id)
    if (!w) return null
    const basin = fillBasin(w.grid, w.water, lake.lake.x, lake.lake.y, mapHeightRange(draft), draft.width, draft.height, level)
    return basin ? refilledLake(draft, lake, basin) : null
  }
  // ---- heights (ST8) ----
  // The height of the land at a point as it is drawn (with what it takes from above; without one shape, to work out a contour's height from the rest).
  function groundAt(x: number, y: number, without?: string): number {
    if (!draft) return 0
    const base = shown ?? draft
    const grid = heightsOf(withGround(without ? { ...base, shapes: base.shapes.filter(s => s.id !== without) } : base, inherited), biomes.index)
    return grid ? heightAt(grid, x, y) : draft.base.height
  }
  const step = draft ? heightStepOf(draft) : 1
  const elevation = [...(draft?.shapes.filter(isElevation) ?? []), ...(inherited?.ground.filter(isElevation) ?? [])]
  const chosenShape = selected?.kind === 'shape' ? draft?.shapes.find(s => s.id === selected.id) : undefined
  const heightsShown = hasHeights && (heightsView || tool === 'contour' || tool === 'spot' || !!chosenShape?.contour)
  const heightTools: HeightTools | null = hasHeights && draft ? {
    onTool: next => setTool(next), step, ownStep: !!draft.heightStep, onStep: n => m.apply(setHeightStep(draft, n)), hollow: hollowNext, onHollow: setHollowNext,
    units: draft.units, shapes: elevation, groundAt,
  } : null
  function placeSpot(x: number, y: number) {
    if (!draft) return
    setBlocked(false)
    const r = addSpot(draft, x, y, Math.round(groundAt(x, y)), newChangeId)
    if (!r) { setBlocked(true); return }
    if (!m.apply(builtHere(r))) return
    setPicked({ kind: 'shape', id: r.id })
    setFresh(null)
  }

  const waterTools: WaterTools | null = landMap ? {
    downhill, onDownhill: setDownhill, river: newRiver, onRiver: patch => setNewRiver(r0 => ({ ...r0, ...patch })), lakeBiome: lakeWater, onLakeBiome: setLakeBiome,
    lakeBiomes, onTool: next => { setWaterNote(null); setTool(next) }, hasHeights, refill: refillLake,
  } : null

  // Put a label (which then takes the cursor in the side panel, ready to be given its text).
  function place(_kind: 'label', x: number, y: number): boolean {
    if (!draft) return false
    setBlocked(false)
    const r = addLabel(draft, 'New label', x, y, NEW_LABEL_SIZE)
    if (!r || !m.apply(r.change)) return false
    setPicked({ kind: 'label', id: r.id })
    setFresh(r.id)
    setTool('select')
    return true
  }

  // A shape put on the map shown at a point is built there (M3): not there before it.
  const builtHere = (r: { change: NonNullable<ReturnType<typeof addShape>>['change']; id: string }) => {
    if (!at || !draft || !r.change) return r.change
    const after = { ...r.change.draft, shapes: r.change.draft.shapes.map(s => (s.id === r.id ? builtAt(s, at, newChangeId) : s)) }
    return { draft: after, edit: metaEdit(draft, after) }
  }
  // A line that was drawn goes on the top shown, unlocked layer of shapes; it is chosen, so its points can be fixed straight away.
  function finishShape(type: 'line' | 'contour', clicked: Array<[number, number]>): boolean {
    if (!draft) return false
    setBlocked(false)
    // ST8: a contour, a step above (or below) the one round it.
    if (type === 'contour') {
      const pts = clicked.map(([x, y]) => ({ x, y }))
      const made = addContour(draft, clicked, contourHeight(elevation, pts, step, (x, y) => groundAt(x, y), hollowNext), newChangeId)
      if (!made || !m.apply(builtHere(made))) return false
      setPicked({ kind: 'shape', id: made.id })
      setFresh(null)
      return true
    }
    const pen = tool === 'route' ? ROUTE_PEN : tool === 'river' ? riverPen : linePen
    const made = addShape(draft, 'line', clicked, pen)
    // A route runs from the place at its first point to the place at its last (M4).
    let r = made && tool === 'route' && made.change
      ? { ...made, change: { ...made.change, draft: { ...made.change.draft, shapes: made.change.draft.shapes.map(s => (s.id === made.id ? asRoute(shown ?? draft, s) : s)) } } }
      : made
    // ST7: a river drawn to end on another river joins it there (the river widens below the join); a road drawn onto another road, at either end,
    // joins it at a junction.
    if (r && pen.river) {
      const id = r.id
      const joined = joinEnd(r.change.draft, id, 'last', s => isRiver(s) && s.id !== id)
      if (joined) r = { ...r, change: { draft: joined, edit: metaEdit(draft, joined) } }
    } else if (r && tool === 'line' && pen.road) {
      const id = r.id
      let next = r.change.draft
      for (const end of ['first', 'last'] as const) next = joinEnd(next, id, end, s => isRoad(s) && s.id !== id) ?? next
      if (next !== r.change.draft) r = { ...r, change: { draft: next, edit: metaEdit(draft, next) } }
    }
    if (!r || !m.apply(builtHere(r))) return false
    setPicked({ kind: 'shape', id: r.id })
    setFresh(null)
    return true
  }

  // What the Place a shape tool places: the chosen source, or a circle to begin with (a biome area on a map of land, else a region).
  // Templates make biome areas on land and, ST6, floor areas on a building's plan (a floor of an indoor material is a room); regions in space.
  const biomesLevel = draft ? levelDef(draft.level).drawn !== 'space' : false
  const source: ShapeSource = shapeSource ?? { kind: 'template', template: 'circle', sides: 6, makeAs: biomesLevel && !envLocked ? 'biome' : 'region' }
  // Choosing a biome or a kind of region makes the templates make that, and picks the Place a shape tool (the template chosen stays).
  const makeTemplates = (makeAs: 'biome' | 'region') => {
    const t = source.kind === 'template' ? source : { kind: 'template' as const, template: 'circle' as const, sides: 6 }
    setShapeSource({ ...t, makeAs })
    setTool('shape')
  }
  const makeAs = source.kind === 'template' && source.makeAs === 'biome' && biomesLevel && !envLocked ? 'biome' : 'region'
  // The box a template fills for a click (no box dragged): four cells, centred.
  const clickBox = (x: number, y: number): Rect => ({ x0: x - 2, y0: y - 2, x1: x + 2, y1: y + 2 })
  // The shape a source makes in a box (none when it cannot be made), without putting it on the map: for the preview, and what is placed.
  function sourceShape(box: Rect | null, at: [number, number]): { lib?: ReturnType<typeof fitInBox>; points?: ReturnType<typeof templatePoints> } {
    if (source.kind === 'library') return { lib: box ? fitInBox(source.shape, box) : ownBox(source.shape, at[0], at[1]) }
    if (source.kind === 'way') return { points: wayPoints(source.way, box ?? wayBox(source.way, at)) }
    return { points: templatePoints(source.template, box ?? clickBox(at[0], at[1]), { sides: source.sides, seed: newSeed() }) }
  }
  // ST6: a way placed with a click is its own size, centred on the click (stairs two by three cells).
  const wayBox = (way: MapWay, at: [number, number]): Rect => {
    const [w, h] = WAY_SIZE[way]
    return { x0: Math.round(at[0] - w / 2), y0: Math.round(at[1] - h / 2), x1: Math.round(at[0] - w / 2) + w, y1: Math.round(at[1] - h / 2) + h }
  }
  function placeShape(box: Rect | null, at: [number, number]): boolean {
    if (!draft) return false
    setBlocked(false)
    if (source.kind === 'way') {
      // Stairs lead to the floor above, a hatch to the floor below, an entrance to the map below or back up (ST6).
      const way = addWay(draft, source.way, box ?? wayBox(source.way, at), defaultWayTarget(m.maps, draft.id, source.way), newChangeId)
      if (!way || !m.apply(builtHere(way))) { setBlocked(!way); return false }
      setPicked({ kind: 'shape', id: way.id })
      setFresh(null)
      return true
    }
    const made = sourceShape(box, at)
    const r = source.kind === 'library'
      ? addLibraryShape(draft, source.shape, made.lib!, draft.units)
      : addTemplateShape(draft, makeAs, made.points!, { biome: chosenBiome, look: areaLook, pen: regionPen })
    if (!r || !m.apply(builtHere(r))) return false
    setPicked({ kind: 'shape', id: r.id })
    setFresh(null)
    return true
  }
  function previewShape(box: Rect) {
    if (!draft) return null
    const made = sourceShape(box, [0, 0])
    if (source.kind === 'library') return shapeFromLibrary(source.shape, made.lib!, 'preview', '', draft.units)
    if (source.kind === 'way') return { id: 'preview', layerId: '', type: 'region' as const, points: made.points!, style: 'solid' as const, color: null, width: 0.08, fill: null, opacity: 0.5, pattern: 'solid' as const, kind: `way:${source.way}` }
    const pts = templatePoints(source.template, box, { sides: source.sides, seed: 1 })
    return makeAs === 'biome'
      ? { id: 'preview', layerId: '', type: 'biome' as const, points: pts, style: 'solid' as const, color: null, width: 0.25, fill: null, opacity: 1, pattern: 'solid' as const, biome: chosenBiome }
      : { id: 'preview', layerId: '', type: 'region' as const, points: pts, style: regionPen.style, color: regionPen.color, width: regionPen.width, fill: regionPen.fill, opacity: regionPen.opacity, pattern: regionPen.pattern }
  }

  // A door, a window or an arch put in the wall that was clicked (the wall is chosen, so the opening can be changed); a note when it was not a wall.
  function placeOpening(x: number, y: number) {
    if (!draft) return
    const r = addOpening(draft, x, y, openingKind, openingWidth)
    if (!r) { setOpeningNote('Click on a wall (a line drawn as a wall, or the edge of a room) to put a door, a window, an arch or a gate in it.'); return }
    setOpeningNote(null)
    if (m.apply(r.change)) { setPicked({ kind: 'shape', id: r.wallId }); setFresh(null) }
  }

  // An orbit drawn on a space map (it is chosen, so its size and turn can be set).
  function placeOrbit(cx: number, cy: number, radius: number): boolean {
    if (!draft) return false
    setBlocked(false)
    const r = addOrbit(draft, cx, cy, radius)
    if (!r || !m.apply(r.change)) return false
    setPicked({ kind: 'shape', id: r.id })
    setFresh(null)
    return true
  }

  // A shape picked on the map to combine the chosen one with: merged into it, cut out of it, or the line it is split along.
  // A change of the whole draft as one undo step (on a map at a point of the story, what changed goes to its changes there).
  function commit(before: MapDraft, after: MapDraft) {
    if (!at) { m.commitMove(before, after); return }
    const base = dragBase.current ?? before
    dragBase.current = null
    m.commitMove(base, draftFromAt(base, after, points, at, newChangeId))
  }
  // The context bar changed the chosen shape: the points welded to it follow.
  function changeChosen(next: MapShape) {
    if (isUp(next.id)) { void keepOutline(next); return }
    if (draft) commit(draft, followWelds(withShape(draft, next), next.id))
  }
  // The outline reshaped here: shown at once, and saved on the map above (one undo step there). Read again from it when that is saved.
  async function keepOutline(edited: MapShape) {
    if (!inherited?.outline || !inherited.outlineId || !draft?.frame) return
    const frame = draft.frame, outlineId = inherited.outlineId
    setOutlineEdit(edited)
    const saved = await m.editOther(inherited.parentId, doc => ({
      ...doc, shapes: doc.shapes.map(s => (s.id === outlineId ? outlineOnParent(edited, s, frame) : s)),
    }))
    if (!saved) setOutlineEdit(null)
  }
  // A change of the canvas (a drag shown as it goes, or one step): the outline's part goes to the map above, the rest to this map.
  const outlineOf = (d: MapDraft) => d.shapes.find(s => isUp(s.id)) ?? null
  const withoutOutline = (d: MapDraft): MapDraft => (outlineOf(d) ? { ...d, shapes: d.shapes.filter(s => !isUp(s.id)) } : d)
  const sameShapes = (a: MapDraft, b: MapDraft) => a.shapes.length === b.shapes.length && a.shapes.every((s, i) => s === b.shapes[i])
  // Welding: the chosen point to the point picked on the map (null: Esc).
  function weldTo(to: PointRef | null) {
    setWelding(false)
    if (!to || !draft || selected?.kind !== 'shape' || node === null || to.id === selected.id || isUp(to.id) || isUp(selected.id)) return
    commit(draft, weldPoints(draft, { id: selected.id, i: node }, to))
  }
  function unweld() {
    if (draft && selected?.kind === 'shape' && node !== null) commit(draft, unweldPoint(draft, { id: selected.id, i: node }))
  }
  // A right-click (ST4b): on a place's outline, its details; on another closed shape, making a place of it; on a line or the map, the map's own details.
  function shapeMenu(shapeId: string | null, at: { clientX: number; clientY: number }) {
    if (!draft) return
    const r0 = stage.current?.getBoundingClientRect()
    const near = { left: Math.max(0, at.clientX - (r0?.left ?? 0)), top: Math.max(0, at.clientY - (r0?.top ?? 0)) }
    // What is taken from the map above (ST5): its outline (this place's details), a place beside it (that one's), or a line (refined here, or the map above).
    if (shapeId && isUp(shapeId)) {
      const sib = inherited?.siblings.find(x => x.shape.id === shapeId)
      if (sib) { onPlaceDetails?.(sib.mapId); return }
      if (inherited?.lines.some(l => l.id === shapeId)) { setMenu(null); setRefining({ lineId: shapeId, ...near }); return }
      onPlaceDetails?.(draft.id)
      return
    }
    const shape = shapeId ? draft.shapes.find(s => s.id === shapeId) : undefined
    if (shape?.outlineOf) { onPlaceDetails?.(shape.outlineOf); return }
    if (shape && (shape.type === 'region' || shape.type === 'biome') && !draft.versionOf && !draft.floor) {
      setMaking({ busy: false, problem: '' })
      setRefining(null)
      setMenu({ shapeId: shape.id, ...near })
      return
    }
    onPlaceDetails?.(draft.id)
  }
  async function makePlace(title: string, level: MapLevel) {
    if (!draft || !menu) return
    setMaking({ busy: true, problem: '' })
    try {
      await m.saveNow()
      const made = await makePlaceOfShape(projectId, draft.id, menu.shapeId, { title: title.trim() || undefined, level })
      setMenu(null)
      onPlaceMade?.(made.place)
      await m.reread(draft.id)
      void refreshOutlines(projectId)
      onPlaceDetails?.(made.mapId)
    } catch (err) {
      setMaking({ busy: false, problem: err instanceof Error && err.message ? err.message : 'The place could not be made.' })
    }
  }

  // A line from above made this map's own (its piece inside it), which is chosen.
  function refine(lineId: string) {
    setRefining(null)
    const taken = inherited?.lines.find(l => l.id === lineId)
    if (!draft || !taken) return
    const r = addRefinedLine(draft, taken)
    if (!r) { setBlocked(true); return }
    if (m.apply(builtHere(r))) { setPicked({ kind: 'shape', id: r.id }); setFresh(null) }
  }

  function pickToCombine(ref: ItemRef | null) {
    if (!draft || !combineNow) return
    if (!ref) { setCombining(null); return }
    const a = draft.shapes.find(s => s.id === combineNow.id)
    const b = ref.kind === 'shape' ? draft.shapes.find(s => s.id === ref.id) : undefined
    if (!a || !b) { setCombineNote('Pick a shape on the map.'); return }
    const taken = new Set(draft.shapes.map(s => s.id))
    let n = 1
    const nextId = () => { while (taken.has(`${a.id.slice(0, 34)}_${n}`)) n += 1; const id = `${a.id.slice(0, 34)}_${n}`; taken.add(id); return id }
    const res = combineNow.action === 'merge' ? mergeShapes(a, b) : combineNow.action === 'cut' ? cutShape(a, b) : splitShape(a, b, nextId)
    if ('refused' in res) { setCombineNote(res.refused); return }
    m.apply(combineShapes(draft, res.shapes, res.removed))
    setCombining(null)
    setCombineNote(null)
  }

  function removeChosen() {
    if (!draft || !selected || outlineChosen) return
    m.apply(removeItem(draft, selected))
    setPicked(null)
  }

  function addJourneyStop(x: number, y: number): boolean {
    if (!draft || !journey.journeyId) return false
    const made = addStop(draft, journey.journeyId, x, y, journey.stopPoint, points)
    return made !== null && m.apply(made.change)
  }

  const path = draft ? mapPath(m.maps, draft.id) : []
  const hint = combineNow ? ({ merge: ' · pick the shape to merge with, Esc stops', cut: ' · pick the shape to cut out, Esc stops', split: ' · pick the line to split along, Esc stops' } as const)[combineNow.action]
    : tool === 'line' ? ' · click to add points, double-click or Enter to finish, Esc to cancel'
      : tool === 'river' ? (riverByHand ? ' · click from the source to the mouth, double-click or Enter to finish' : ' · click a river\u2019s source: it runs downhill by itself')
      : tool === 'lake' ? ' · click in a hollow of the land to fill it with a lake'
      : tool === 'contour' ? ` · click round a ${hollowNext ? 'hollow' : 'hill'}, then the first point again (or double-click, or Enter) to close the contour; Esc cancels`
      : tool === 'spot' ? ' · click a peak, a pass or the bottom of a hollow to mark its height'
      : tool === 'route' ? ' · click from a place along the way to another place; double-click or Enter to finish'
      : tool === 'shape' ? ' · drag a box to place the shape, or click to place it at its own size; then drag its points to reshape it'
        : tool === 'orbit' ? ' · press on a star and drag out to draw an orbit round it (a click: 4 cells round); planets dropped on it go round on it'
          : tool === 'opening' ? ` · click on a wall to put a ${openingKind} in it` : ''
  const shapeKind = (id: string) => {
    const sh = draft?.shapes.find(s => s.id === id)
    if (sh && isMarker(sh)) return sh.kind ? markerName(sh.kind) : 'Marker'
    const plan = draft ? levelDef(draft.level).drawn === 'materials' : false
    // ST7: a river, a road or a trail; a lake.
    if (sh && sh.type === 'line' && isRiver(sh)) return 'River'
    if (sh && sh.type === 'line' && isRoad(sh)) return roadOf(sh).surface === 'trail' ? 'Trail' : 'Road'
    if (sh?.lake) return 'Lake'
    if (sh?.contour) return sh.contour.spot ? 'Spot height' : 'Contour'
    return ({ region: 'Region', line: 'Line', biome: plan ? (sh && isRoom(sh) ? 'Room' : 'Floor area') : 'Biome area', orbit: 'Orbit' } as const)[sh?.type ?? 'line']
  }
  const statusText = hover
    ? `Cell ${hover[0] + 1}, ${hover[1] + 1}${under ? ` · ${under.name}${under.height !== null ? `, ${formatHeight(under.height, draft?.units)}` : ''}` : ''}`
    : selected && draft
      ? (outlineChosen ? `The outline of this place, kept on ${aboveTitle}` : selected.kind === 'shape' ? `${shapeKind(selected.id)} chosen` : 'Label chosen')
      : `${draft?.width ?? 0} × ${draft?.height ?? 0} cells`

  return (
    <div className="mapPage" ref={page}>
      <div className="mapBar">
        <h2 className="mapBarTitle">Maps</h2>
        {draft && (
          <div className="mapTools" role="toolbar" aria-label="Map tools">
            {TOOLS.filter(({ tool: t }) => (t !== 'orbit' || isSpace(draft)) && (t !== 'opening' || levelDef(draft.level).drawn === 'materials') && ((t !== 'river' && t !== 'lake') || levelDef(draft.level).drawn === 'biomes') && ((t !== 'contour' && t !== 'spot') || hasHeights)).map(({ tool: t, label, Icon }) => (
              <button key={t} type="button" className="mapIconBtn" aria-pressed={tool === t} aria-label={label} title={label} onClick={() => setTool(t)}><Icon size={18} /></button>
            ))}
            <span className="mapSep" aria-hidden="true" />
            <button type="button" className="mapIconBtn" aria-pressed={grid} aria-label="Grid" title="Show the grid" onClick={() => setGrid(g => !g)}><GridLinesIcon size={18} /></button>
            {levelDef(draft.level).drawn === 'biomes' && (
              <button type="button" className="mapIconBtn" aria-pressed={waterView} aria-label="Water view" title="The Water view: arrows show the way each river flows, and lakes show their level" onClick={() => setWaterView(v => !v)}><WaterIcon size={18} /></button>
            )}
            {hasHeights && (
              <button type="button" className="mapIconBtn" aria-pressed={heightsView} aria-label="Heights view" title="The Heights view: the contours and spot heights, with their heights" onClick={() => setHeightsView(v => !v)}><HeightsIcon size={18} /></button>
            )}
            {POLITICAL_LEVELS.includes(draft.level) && (
              <span className="mapViewSwitch" role="group" aria-label="View of the map">
                {(['biomes', 'nations'] as const).map(mode => (
                  <button
                    key={mode} type="button" className="mapChip" aria-pressed={viewMode === mode}
                    title={mode === 'biomes' ? 'The land in its biomes, shaded by height' : 'The nations, states and municipalities, each in its own colour'}
                    onClick={() => { setViewMode(mode); keepView(draft.id, mode) }}
                  >{mode === 'biomes' ? 'Biomes' : 'Nations'}</button>
                ))}
              </span>
            )}
          </div>
        )}
        <div className="mapBarEnd">
          <button type="button" className="mapIconBtn" aria-haspopup="dialog" onClick={() => setGenerating(true)}><SparkleIcon size={16} />Generate a map</button>
          {!hosted && <SaveCluster
            status={m.saveStatus} onSave={() => { void m.saveNow() }} scope=".mapPage"
            history={{ canUndo: m.canUndo, canRedo: m.canRedo, onUndo: m.undo, onRedo: m.redo }}
            autosave={{ mode: autosaveModeOf(ui), onChange: setAutosaveMode, nextSaveAt: m.saveCountdown.nextSaveAt, wait: m.saveCountdown.wait }}
          />}
        </div>
      </div>
      {m.saveStatus.error && <p className="mapNote mapNote--error" role="alert">{m.saveStatus.error}</p>}
      {m.notice && <p className="mapNote mapNote--error" role="alert">{m.notice}</p>}
      {blocked && <p className="mapNote mapNote--error" role="status">There is no shown, unlocked layer to put that on: show or unlock one in Layers.</p>}
      {combineNote && <p className="mapNote mapNote--error" role="status">{combineNote}</p>}
      {openingNote && tool === 'opening' && <p className="mapNote mapNote--error" role="status">{openingNote}</p>}
      {waterNote && (tool === 'river' || tool === 'lake') && <p className="mapNote mapNote--error" role="status">{waterNote}</p>}
      {heightsNote && <p className="mapNote" role="status">{heightsNote}</p>}
      <div className="mapSplit">
        {!mapId && <MapList m={m} points={points} />}
        {draft ? (
          <>
            <div className="mapStage" ref={stage}>
              {path.length > 1 && (
                <nav className="mapPath" aria-label="Where this map is">
                  <button type="button" className="mapIconBtn" aria-label={`Up to ${path[path.length - 2].title}`} title={`Up to ${path[path.length - 2].title}`} onClick={() => { void m.open(path[path.length - 2].id) }}><ChevronLeftIcon size={16} /></button>
                  <ol className="mapCrumbs">
                    {path.map((p, i) => (
                      <li key={p.id}>{i < path.length - 1 ? <button type="button" className="mapCrumb" onClick={() => { void m.open(p.id) }}>{p.title}</button> : <span className="mapCrumb mapCrumb--here" aria-current="page">{p.title}</span>}</li>
                    ))}
                  </ol>
                </nav>
              )}
              <TimeBar draft={draft} points={points} at={at} scenes={scenesHere} onAt={pointId => setJourney(j => ({ ...j, atPoint: pointId }))} />
              <FloorBar m={m} draft={draft} />
              <ShapeBar
                shape={selected?.kind === 'shape' ? (canvasDraft ?? draft).shapes.find(s => s.id === selected.id) ?? null : null} node={node}
                limited={outlineChosen}
                outline={inherited?.outline ? {
                  locked: !outlineOn, above: aboveTitle,
                  disabled: at ? 'The outline is reshaped on the map as it is kept, not at a point of the story' : draft.versionOf ? 'A version of a map keeps the outline of the map it is a version of' : undefined,
                  onLock: locked => { setOutlineOpen(!locked); setPicked(locked ? null : { kind: 'shape', id: inherited.outline!.id }); setNode(null) },
                } : null}
                snap={snap} onSnap={setSnap} welding={welding} onWelding={setWelding} onUnweld={unweld}
                combining={combineNow?.action ?? null} onCombine={action => { setCombineNote(null); setCombining(action && selected?.kind === 'shape' ? { action, id: selected.id } : null) }}
                onChange={changeChosen}
              />
              {menu && draft.shapes.some(s => s.id === menu.shapeId) && (
                <MakePlaceMenu
                  key={menu.shapeId} shape={draft.shapes.find(s => s.id === menu.shapeId)!} mapLevel={draft.level} at={{ left: menu.left, top: menu.top }}
                  busy={making.busy} problem={making.problem} onMake={(title, level) => { void makePlace(title, level) }} onCancel={() => setMenu(null)}
                />
              )}
              {refining && inherited?.lines.some(l => l.id === refining.lineId) && (
                <RefineMenu
                  key={refining.lineId} name={inherited.lines.find(l => l.id === refining.lineId)?.name ?? ''} above={aboveTitle} at={{ left: refining.left, top: refining.top }}
                  onRefine={() => refine(refining.lineId)} onAbove={() => { setRefining(null); onPlaceDetails?.(inherited.parentId) }} onCancel={() => setRefining(null)}
                />
              )}
              <MapCanvas
                draft={canvasDraft ?? draft} biomes={biomes.index} biome={chosenBiome} tool={tool} showGrid={grid} pen={tool === 'route' ? ROUTE_PEN : tool === 'river' ? riverPen : tool === 'contour' ? CONTOUR_PEN : linePen} selected={selected} onSelect={setPicked}
                onPlace={place} onPlaceShape={(box, at) => placeShape(box, at)} previewShape={box => previewShape(box)} onPlaceOrbit={placeOrbit} onPlaceOpening={placeOpening}
                picking={combineNow !== null} onPick={pickToCombine}
                onFinishShape={finishShape}
                onPreview={whole => {
                  const o = outlineOf(whole)
                  if (o) setOutlineEdit(o)
                  const next = withoutOutline(whole)
                  if (o && sameShapes(next, draft)) return
                  if (!at) { m.preview(next); return }
                  const base = (dragBase.current ??= draft)
                  m.preview(draftFromAt(base, next, points, at, newChangeId))
                }}
                onCommitMove={(before, after) => {
                  const o = outlineOf(after)
                  if (o && o !== outlineOf(before)) void keepOutline(o)
                  const b = withoutOutline(before), a = withoutOutline(after)
                  if (o && sameShapes(a, b) && a.labels === b.labels) return
                  commit(b, a)
                }}
                onChangeShape={shape => {
                  if (isUp(shape.id)) { void keepOutline(shape); return }
                  const base = draft.shapes.find(s => s.id === shape.id)
                  m.apply(replaceShape(draft, base && at ? shapeFromAt(base, shape, points, at) : shape))
                }}
                onDelete={removeChosen}
                onOpenPlace={id => { void m.open(id) }} onMeasure={setMeasured}
                onHover={(cell, at) => { setHover(cell); setHoverAt(at ?? null) }} onBlocked={() => setBlocked(true)}
                journeys={journeyView} onAddStop={addJourneyStop} nations={nationsShown} itemCounts={itemCounts}
                snap={snap} welding={welding} onWeld={weldTo} onNode={setNode} onShapeMenu={shapeMenu}
                inherited={inhShown} outlineEdge={!outlineShape}
                taken={inhShown ? [...inhShown.lines, ...inhShown.siblings.map(x => x.shape), ...(inhShown.outline && !outlineShape ? [inhShown.outline] : [])] : undefined}
                free={outlineShape && aboveBox ? { id: outlineShape.id, box: aboveBox } : null}
                openingState={openingState} ghost={stack.ghost} below={stack.below}
                riverByHand={riverByHand} onWaterClick={waterClick} water={waterView && landMap}
                heights={heightsShown} onSpot={placeSpot} onMeasurePath={setMeasurePath}
              />
              {tool === 'measure' && hasHeights && measurePath.length >= 2 && (
                <HeightProfile path={measurePath} heightAt={(x, y) => groundAt(x, y)} cellSize={draft.cellSize} unit={draft.unit} units={draft.units} />
              )}
              <p className="mapStatus" aria-live="off">{tool === 'measure' && measured !== null ? `${measured} · click to add a point, Backspace takes one back, Esc clears` : `${statusText} · ${formatDistance(draft.width * draft.cellSize, draft.unit)} wide${tool === 'measure' ? ' · click to start measuring' : hint}`}</p>
            </div>
            <MapSide
              projectId={projectId} plotNodes={plotNodes} onOpenPlot={onOpenPlot} outline={outline} onOpenScene={onOpenScene} m={m} draft={draft}
              biomes={biomes} biome={chosenBiome} onBiome={id => { setBiome(id); makeTemplates('biome') }} envLocked={envLocked}
              areaLook={areaLook} onAreaLook={patch => setAreaLook(old => ({ ...old, ...patch }))}
              shapeSource={shapeSource} onShapeSource={next => { setShapeSource(next); setTool('shape') }}
              combining={combineNow?.action ?? null} onCombine={action => { setCombineNote(null); setCombining(action && selected?.kind === 'shape' ? { action, id: selected.id } : null) }}
              projectTitle={projectTitle}
              opening={{ kind: openingKind, width: openingWidth }} onOpening={next => { if (next.kind) setOpeningKind(next.kind); if (next.width !== undefined) setOpeningWidth(next.width); setTool('opening') }}
              pen={linePen} onPen={patch => setLinePen(old => ({ ...old, ...patch }))} onPreset={next => { setLinePen(next); setTool('line') }}
              regionPen={regionPen} onRegionPen={patch => setRegionPen(old => ({ ...old, ...patch }))} onRegionPreset={next => { setRegionPen(next); makeTemplates('region') }}
              selected={ownSelected} fresh={ownSelected !== null && fresh === ownSelected.id}
              groundFromAbove={inherited ? aboveTitle : null} onDeleted={() => setPicked(null)} onPick={ref => { setPicked(ref); setFresh(null) }}
              scenes={scenes} onSetLocation={onSetLocation}
              points={points} cast={cast} journey={journey} onJourney={patch => setJourney(j => ({ ...j, ...patch }))} onJourneyTool={() => setTool('journey')}
              water={waterTools} takenRivers={inherited?.lines.filter(s => isRiver(s)) ?? []} heights={heightTools}
            />
          </>
        ) : (
          <p className="mapNote mapEmpty">{m.maps.length === 0 ? 'Make a map to start: a star system, a planet, a nation, a town or a building, or generate one.' : 'Pick a map in the list to open it.'}</p>
        )}
      </div>
      {generating && <GenerateDialog m={m} level={draft?.level} units={draft?.units ?? 'metric'} biomes={biomes.index} onClose={() => setGenerating(false)} />}
    </div>
  )
}
