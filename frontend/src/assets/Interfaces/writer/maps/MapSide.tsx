import { useMemo, useState } from 'react'
import {
  MAP_MAX_HEIGHT_RANGE, MAP_MAX_PROJECT_BIOMES, MAP_MAX_SIDE, MAP_MAX_SLOPE, type MapBiome, type MapHeightMode, type MapLevel, type MapPolitical, type MapProfile, type MapUnits, type OutlineNode, type PlotNode, type MapSummary, type MapLayerKind,
  type MapLineStyle, type MapOpeningKind, type MapOpeningState, type MapPattern, type MapPlaceState, type MapRoadSurface, type MapShape, type MapShapeType, type MapWall, type MapWallMaterial,
} from '../../../../api/types'
import { storyPoints } from '../characters/story'
import { MAP_MAX_CHANGES, PLACE_STATES, addChange, changeText, changesInOrder, editChange, plainChange, removeChange, thereFromStart } from './mapHistory'
import { ChevronDownIcon, ChevronUpIcon, CheckIcon, CloseIcon, EyeClosedIcon, EyeIcon, FolderPlusIcon, ImageIcon, LockIcon, MapIcon, PlusIcon, RestoreIcon, TrashIcon, UnlockIcon } from '../../../icons'
import { ColourInput, CommitNumber, CommitText, Field } from './MapFields'
import { EXPORT_SCALES, exportMapImage, exportSize, type ExportScale } from './mapExport'
import {
  HEIGHT_LIMIT, LABEL_SIZE_RANGE, MARKER_SIZE_RANGE, MAX_PLACE_MAPS, PLACE_NAME_MAX, addPlaces, bodiesOn, editLabel, editOrbit, editPlace, editShape, findItem, isMarker, leaveOrbit,
  moveShapeOrder, placeKey, type AreaLook, placeOf, removeItem, replaceShape, resizeShape, shapeWidth, type ItemRef,
} from './mapItems'
import { ORBIT_RADIUS, ORBIT_TURN } from './mapOrbits'
import { OPENING_KINDS, OPENING_WIDTH, editOpening, holdsOpenings, isRoom, isWall, withoutOpening } from './mapOpenings'
import { WAYS, wayOf } from './mapWays'
import { OPENING_STATES, WALL_HEIGHT, WALL_MATERIALS, WALL_THICKNESS, defaultWall, isThickWall, joinsWords, openingStateAt, placedOpenings, roomsBeside, setStateFrom, wallColour } from './mapWalls'
import { FLOOR_NAME_MAX, FLOOR_RANGE, floorName, hasUnderground } from './mapFloors'
import { ShapeTools, ShapesPanel, type ShapeSource } from './ShapesPanel'
import { RoutesPanel } from './RoutesPanel'
import { TRAVEL_MODES, speedsOf } from './mapRoutes'
import type { CombineAction } from './mapCombine'
import { markerName } from './mapShapeSeed'
import { looksLikePlaceKey } from './placesStore'
import type { ScenePlace } from './MapsConsole'
import { LINE_PRESETS, LINE_STYLES, PATTERNS, REGION_PRESETS, SHAPE_WIDTH_RANGE, setAllSmooth, type Pen } from './mapShapes'
import { biomeCounts, offeredBiomes, ownBiomeId, resolveBiome, saveOwnBiomes, type BiomesView } from './mapBiomes'
import { LEVELS, defaultsFor, heightRangeOf, levelDef, levelsBelow, nextLevelDown, sideCap } from './mapLevels'
import { formatHeight, heightUnit, roundNice, unitsOf, type ConvertMode } from './mapUnits'
import {
  LAYER_NAMES, MAP_TITLE_MAX, addLayer, moveLayer, removeLayer, renameLayer, resize, setScale, setTitle,
  descendantIds, environmentLocked, setAppliesFrom, setBase, setFloor, setHeightRange, setLevel, setOverlay, setPace, setParent, setTravel, setUnits, toggleLayer, type MapDraft,
} from './mapModel'
import type { Maps } from './useMaps'
import { ForReadersPanel } from './ForReadersPanel'
import { V2_FEATURES } from '../../../../features'
import { JourneysPanel, type JourneyState } from './JourneysPanel'
import type { StoryPoint } from '../characters/story'
import { WorldLinks } from '../links/WorldLinks'
import { PlaceItems } from '../items/PlaceItems'
import { LakeFields, LineName, RiverFields, RoadFields, WaterPanel, type WaterTools } from './WaterFields'
import { isRiver } from './mapRivers'
import { SURFACES, isRoad, roadOf } from './mapRoads'

// What a pen and a drawn shape have in common: how they are drawn.
type ShapeLook = Pick<MapShape, 'style' | 'color' | 'width' | 'fill' | 'opacity' | 'pattern'>

const NEW_BIOME_COLOURS = ['#c06c84', '#6c9bd2', '#d9a441', '#7a5c8e', '#4fa89a', '#b5654a', '#9aa86a', '#5a6f8e']
const LAYER_KINDS: Array<Exclude<MapLayerKind, 'terrain'>> = ['shapes', 'symbols', 'labels', 'notes']
const HEIGHT_MODES: Array<{ id: MapHeightMode; name: string }> = [
  { id: 'none', name: 'Keeps the height' }, { id: 'raise', name: 'Raises the land' }, { id: 'lower', name: 'Lowers the land' }, { id: 'set', name: 'Sets the height' },
]
const PROFILES: Array<{ id: MapProfile; name: string; title: string }> = [
  { id: 'plateau', name: 'Plateau', title: 'Flat on top, with a ramp at the edge as wide as the slope (none: a step)' },
  { id: 'hill', name: 'Hill', title: 'A smooth rise over the slope (0: to the middle of the area)' },
  { id: 'peak', name: 'Peak', title: 'Rising straight to the middle of the area' },
  { id: 'basin', name: 'Basin', title: 'Steep at the edge and flat in the middle: a bowl when it lowers the land' },
]
const POLITICAL: Array<{ id: MapPolitical | ''; name: string }> = [
  { id: '', name: 'No: an ordinary region' }, { id: 'nation', name: 'A nation' }, { id: 'state', name: 'A state or province' }, { id: 'municipality', name: 'A municipality' },
]
const UNIT_SYSTEMS: Array<{ id: MapUnits; name: string }> = [{ id: 'metric', name: 'Metric' }, { id: 'imperial', name: 'Imperial' }, { id: 'custom', name: 'Custom' }]

export interface MapSideProps {
  projectId: string
  // The chapters and scenes of the outline in book order, the characters of the project, and the state of the journeys drawn on the map.
  points: StoryPoint[]
  cast: Array<{ id: string; name: string }>
  journey: JourneyState
  onJourney: (patch: Partial<JourneyState>) => void
  onJourneyTool: () => void
  plotNodes: PlotNode[]
  onOpenPlot?: (nodeId: string) => void
  // The outline and a way to open a chapter or scene, for the links of a place.
  outline?: OutlineNode[]
  onOpenScene?: (nodeId: string) => void
  m: Maps
  draft: MapDraft
  // The biomes of the project (the admin's and its own), and the one a placed biome area is made in (choosing one picks the Place a shape tool).
  biomes: BiomesView
  biome: string
  onBiome: (id: string) => void
  // Whether the environment (the biomes layer and the Base) is locked (M2).
  envLocked: boolean
  // ST5: the map above's name when this is a place's map that takes its ground from it (its Base is not used then).
  groundFromAbove?: string | null
  // What a new biome area does to the height.
  areaLook: AreaLook
  onAreaLook: (patch: AreaLook) => void
  // What the Place a shape tool places (a template or a library shape), and choosing one (it picks the tool).
  shapeSource: ShapeSource | null
  onShapeSource: (source: ShapeSource) => void
  // Combining the chosen shape with another that is picked on the map (null = not combining), and the open project's title (for My shapes).
  combining: CombineAction | null
  onCombine: (action: CombineAction | null) => void
  projectTitle: string
  // What the opening tool puts in a wall (buildings), and a change to it (it picks the tool).
  opening: { kind: MapOpeningKind; width: number }
  onOpening: (patch: Partial<{ kind: MapOpeningKind; width: number }>) => void
  // What new lines are drawn with (the line tool's pen), a change to it, and a kind of line (it picks the tool).
  pen: Pen
  onPen: (patch: Partial<Pen>) => void
  onPreset: (pen: Pen) => void
  // What new regions are made with (the templates, when they make regions), a change to it, and a kind of region (it picks the Place a shape tool).
  regionPen: Pen
  onRegionPen: (patch: Partial<Pen>) => void
  onRegionPreset: (pen: Pen) => void
  // The chosen symbol or label (null = none); `fresh` is true for one that was just made (its text takes the cursor); and choosing one (a route from Routes).
  selected: ItemRef | null
  fresh: boolean
  onDeleted: () => void
  onPick: (ref: ItemRef) => void
  // The scenes of the project, and how to give one another location (for the places and the old-locations tool).
  scenes: ScenePlace[]
  onSetLocation?: (sceneId: string, location: string) => void
  // ST7: the River and Lake tools and what new rivers and lakes are made with (maps of land only), and the rivers taken from the map above (a road
  // crosses them too).
  water?: WaterTools | null
  takenRivers?: MapShape[]
}

// The right-hand side of the Maps console: what is chosen on the map, the biomes to draw with, the shapes to place, the layers, and the map's own fields.
export function MapSide(p: MapSideProps) {
  const { projectId, points, cast, journey, onJourney, onJourneyTool, plotNodes, onOpenPlot, outline, onOpenScene, m, draft } = p
  const { pen, onPen, onPreset, selected, fresh, onDeleted, scenes, onSetLocation } = p
  const tools = { projectId, projectTitle: p.projectTitle, combining: p.combining, onCombine: p.onCombine }
  return (
    <aside className="mapSide" aria-label="Map details">
      {selected && <InspectorPanel projectId={projectId} plotNodes={plotNodes} onOpenPlot={onOpenPlot} outline={outline} onOpenScene={onOpenScene} m={m} draft={draft} selected={selected} fresh={fresh} onDeleted={onDeleted} scenes={scenes} biomes={p.biomes} tools={tools} at={journey.atPoint} points={p.points} water={p.water ?? null} takenRivers={p.takenRivers ?? []} />}
      <OldLocations m={m} draft={draft} scenes={scenes} onSetLocation={onSetLocation} />
      <BiomesPanel projectId={projectId} m={m} draft={draft} biomes={p.biomes} biome={p.biome} onBiome={p.onBiome} look={p.areaLook} onLook={p.onAreaLook} locked={p.envLocked} groundFromAbove={p.groundFromAbove ?? null} />
      <ShapesPanel draft={draft} source={p.shapeSource} onSource={p.onShapeSource} envLocked={p.envLocked} regions={<RegionKinds pen={p.regionPen} onPen={p.onRegionPen} onPreset={p.onRegionPreset} level={draft.level} />} />
      <LinesPanel pen={pen} onPen={onPen} onPreset={onPreset} level={draft.level} />
      {p.water && <WaterPanel t={p.water} />}
      {levelDef(draft.level).drawn === 'materials' && <OpeningsPanel value={p.opening} onChange={p.onOpening} />}
      <LayerPanel m={m} draft={draft} />
      <RoutesPanel m={m} draft={draft} points={points} at={journey.atPoint} cast={cast} onPick={p.onPick} />
      <JourneysPanel m={m} draft={draft} points={points} cast={cast} state={journey} onState={onJourney} onTool={onJourneyTool} />
      <MapFieldsPanel m={m} draft={draft} points={points} />
      <ExportPanel draft={draft} biomes={p.biomes} />
      {V2_FEATURES && <ForReadersPanel projectId={projectId} m={m} draft={draft} selected={selected} />}
    </aside>
  )
}

// The fields of how a line or region is drawn, for the pen (what new ones are drawn with) and for the chosen one: a line's style, colour and width, and
// for a region its fill, how solid it is and its pattern.
function ShapeFields({ type, value, onChange }: { type: MapShapeType; value: ShapeLook; onChange: (patch: Partial<ShapeLook>) => void }) {
  return (
    <div className="mapFields">
      <Field label={type === 'region' ? 'Outline' : 'Style'}>
        <select className="mapSelect" aria-label={type === 'region' ? 'Outline style' : 'Line style'} value={value.style} onChange={e => onChange({ style: e.target.value as MapLineStyle })}>
          {LINE_STYLES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </Field>
      <div className="mapRow">
        <Field label="Width" short>
          <CommitNumber label={type === 'region' ? 'Width of the outline in cells' : 'Width of the line in cells'} value={value.width} min={SHAPE_WIDTH_RANGE.min} max={SHAPE_WIDTH_RANGE.max} step={0.05} onCommit={width => onChange({ width })} />
        </Field>
        <Field label="Colour" short>
          <span className="mapRow">
            <ColourInput label={type === 'region' ? 'Colour of the outline' : 'Colour of the line'} value={value.color ?? '#22262c'} onCommit={color => onChange({ color })} />
            <button type="button" className="mapIconBtn" aria-label="Use the ink of the map" title="Use the ink of the map" disabled={value.color === null} onClick={() => onChange({ color: null })}><RestoreIcon size={16} /></button>
          </span>
        </Field>
      </div>
      {type === 'region' && (
        <>
          <div className="mapRow">
            <Field label="Fill" short>
              <span className="mapRow">
                <ColourInput label="Fill colour" value={value.fill ?? value.color ?? '#7a8aa0'} onCommit={fill => onChange({ fill })} />
                <button type="button" className="mapIconBtn" aria-label="Fill with the outline colour" title="Fill with the outline colour" disabled={value.fill === null} onClick={() => onChange({ fill: null })}><RestoreIcon size={16} /></button>
              </span>
            </Field>
            <Field label="Solid" short>
              <CommitNumber label="How solid the fill is, in percent" value={Math.round(value.opacity * 100)} min={0} max={100} step={5} onCommit={n => onChange({ opacity: n / 100 })} />
            </Field>
          </div>
          <Field label="Pattern">
            <select className="mapSelect" aria-label="Pattern of the fill" value={value.pattern} onChange={e => onChange({ pattern: e.target.value as MapPattern })}>
              {PATTERNS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        </>
      )}
    </div>
  )
}

// How a height change spreads over an area: its profile (chips) and how far in from the edge the slope reaches.
function ProfileFields({ value, onChange }: { value: AreaLook; onChange: (patch: AreaLook) => void }) {
  const profile = value.profile ?? 'plateau'
  return (
    <>
      <div className="mapSizes" role="group" aria-label="Profile of the height">
        {PROFILES.map(pr => <button key={pr.id} type="button" className="mapChip" aria-pressed={profile === pr.id} title={pr.title} onClick={() => onChange({ profile: pr.id })}>{pr.name}</button>)}
      </div>
      {profile !== 'peak' && (
        <Field label="Slope (cells)" short>
          <CommitNumber label="How far in from the edge the slope reaches, in cells" value={value.slope ?? 0} min={0} max={MAP_MAX_SLOPE} step={0.5} onCommit={slope => onChange({ slope })} />
        </Field>
      )}
    </>
  )
}

// The line tool's pen: what a new line (a river, a road, a wall) is drawn with. A kind of line sets it and picks the tool; the fields below change it.
function LinesPanel({ pen, onPen, onPreset, level }: { pen: Pen; onPen: (patch: Partial<Pen>) => void; onPreset: (pen: Pen) => void; level: MapLevel }) {
  // The kinds the map's level offers: rivers and roads on land, routes in space.
  const drawn = levelDef(level).drawn
  return (
    <section className="mapPanel" aria-label="Lines">
      <header className="mapPanelHead"><h3 className="mapPanelTitle">Lines</h3></header>
      <div className="mapSizes" role="group" aria-label="Kinds of line">
        {LINE_PRESETS.filter(pr => pr.drawn.includes(drawn)).map(pr => <button key={pr.id} type="button" className="mapChip" title={`Draw a ${pr.name.toLowerCase()}`} onClick={() => onPreset(pr.pen)}>{pr.name}</button>)}
      </div>
      <h4 className="mapSubTitle">New lines</h4>
      {pen.road && (
        <Field label="Surface">
          <select className="mapSelect" aria-label="What new roads are laid with" value={pen.road.surface} onChange={e => { const surface = e.target.value as MapRoadSurface; onPen({ road: { surface }, style: surface === 'trail' ? 'dotted' : 'road' }) }}>
            {SURFACES.map(s => <option key={s.id} value={s.id} title={s.title}>{s.name}</option>)}
          </select>
        </Field>
      )}
      <ShapeFields type="line" value={pen} onChange={onPen} />
      <label className="mapCheck"><input type="checkbox" checked={pen.smooth} onChange={e => onPen({ smooth: e.target.checked })} />Curve the points</label>
      <p className="mapHint">Click to add points; double-click or Enter finishes, Escape cancels. Points snap to grid corners and cell centres; Alt: no snapping.</p>
    </section>
  )
}

// The kinds of region (in the Shapes panel, when the templates make regions): a nation, a forest, a danger zone… each sets the outline and the fill of the
// regions placed next, and picks the Place a shape tool; the fields below change them. A region is a shape: placed, then reshaped by its points.
function RegionKinds({ pen, onPen, onPreset, level }: { pen: Pen; onPen: (patch: Partial<Pen>) => void; onPreset: (pen: Pen) => void; level: MapLevel }) {
  const drawn = levelDef(level).drawn
  const same = (a: Pen, b: Pen) => a.style === b.style && a.color === b.color && a.fill === b.fill && a.pattern === b.pattern && a.opacity === b.opacity && (a.political ?? null) === (b.political ?? null)
  return (
    <div className="mapFields" role="group" aria-label="New regions">
      <div className="mapSizes" role="group" aria-label="Kinds of region">
        {REGION_PRESETS.filter(pr => pr.drawn.includes(drawn)).map(pr => (
          <button key={pr.id} type="button" className="mapChip" aria-pressed={same(pen, pr.pen)} title={`Place a ${pr.name.toLowerCase()} region`} onClick={() => onPreset(pr.pen)}>{pr.name}</button>
        ))}
      </div>
      <ShapeFields type="region" value={pen} onChange={onPen} />
      <PoliticalField value={pen.political ?? null} onChange={political => onPen({ political })} />
    </div>
  )
}

// Doors and windows (buildings): what the opening tool puts in a wall, and how wide. Picking one picks the tool.
function OpeningsPanel({ value, onChange }: { value: { kind: MapOpeningKind; width: number }; onChange: (patch: Partial<{ kind: MapOpeningKind; width: number }>) => void }) {
  return (
    <section className="mapPanel" aria-label="Doors and windows">
      <header className="mapPanelHead"><h3 className="mapPanelTitle">Doors and windows</h3></header>
      <div className="mapSizes" role="group" aria-label="Kind of opening">
        {OPENING_KINDS.map(k => <button key={k.id} type="button" className="mapChip" aria-pressed={value.kind === k.id} title={`Put a ${k.name.toLowerCase()} in a wall`} onClick={() => onChange({ kind: k.id })}>{k.name}</button>)}
      </div>
      <Field label="Width (cells)" short>
        <CommitNumber label="Width of a new opening, in cells" value={value.width} min={OPENING_WIDTH.min} max={OPENING_WIDTH.max} step={0.25} onCommit={width => onChange({ width })} />
      </Field>
      <p className="mapHint">Draw walls with the Wall pen: on a building they run on the cell edges. Then click on a wall with this tool to put a {value.kind} in it.</p>
    </section>
  )
}

// Whether a region is a political area: a nation, a state or province, or a municipality (its border and name over the land; filled in its own colour in
// the Nations view of planetary to regional maps).
function PoliticalField({ value, onChange }: { value: MapPolitical | null; onChange: (value: MapPolitical | null) => void }) {
  return (
    <Field label="Political area">
      <select className="mapSelect" aria-label="Political area" value={value ?? ''} onChange={e => onChange((e.target.value || null) as MapPolitical | null)}>
        {POLITICAL.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </Field>
  )
}

// A symbol or an area (a biome area or a region) that has a name is a place: a scene can happen there, and the maps that open from it are listed (the town's
// map, the floors of a building). A map made for a place is the next level down from this one, or any lower level.
function PlaceFields({ projectId, plotNodes, onOpenPlot, outline, onOpenScene, m, draft, item, scenes, at }: { projectId: string; plotNodes: PlotNode[]; onOpenPlot?: (nodeId: string) => void; outline?: OutlineNode[]; onOpenScene?: (nodeId: string) => void; m: Maps; draft: MapDraft; item: ItemRef; scenes: ScenePlace[]; at: string }) {
  const place = placeOf(draft, item) ?? { name: '', mapIds: [] }
  const linked = place.mapIds.map(id => m.maps.find(x => x.id === id)).filter((x): x is MapSummary => !!x)
  const free = m.maps.filter(x => x.id !== draft.id && !x.versionOf && !place.mapIds.includes(x.id))
  const [pick, setPick] = useState('')
  const below = levelsBelow(draft.level)
  const [level, setLevelChoice] = useState<MapLevel>(() => nextLevelDown(draft.level))
  const childLevel = below.includes(level) ? level : below[0] ?? draft.level
  const key = placeKey(draft.id, item.id)
  // A shape that is a place's outline (ST3) has the scenes set at that place; any place, the scenes whose old location is its key.
  const outlineOf = draft.shapes.find(s => s.id === item.id)?.outlineOf
  const placeNode = outlineOf ? plotNodes.find(n => n.kind === 'place' && n.mapId === outlineOf) : undefined
  const here = scenes.filter(sc => sc.location === key || (!!placeNode && (sc.placeIds ?? []).includes(placeNode.id)))

  async function makeMap() {
    const units = draft.units === 'custom' ? 'metric' : draft.units
    const d = defaultsFor(childLevel, units)
    const id = await m.create({ title: place.name, level: childLevel, units, width: d.width, height: d.height, cellSize: d.cellSize, unit: d.unit, base: d.base, parentId: draft.id }, false)
    if (id) m.apply(editPlace(draft, item, { mapIds: [...place.mapIds, id] }))
  }

  return (
    <>
      <Field label="Place name"><CommitText label="Name of the place" value={place.name} max={PLACE_NAME_MAX} onCommit={name => m.apply(editPlace(draft, item, { name }))} /></Field>
      {place.name === '' && <p className="mapHint">Give it a name to make it a place: a scene can happen there, and maps can open from it.</p>}
      {place.name !== '' && (
        <div className="mapLinks" role="group" aria-label="Maps from this place">
          <h4 className="mapSubTitle">Maps from here</h4>
          {linked.length === 0 && <p className="mapHint">No map opens from here yet. Double-click the place with the Select tool to open its first map.</p>}
          <ul className="mapLinked">
            {linked.map(x => (
              <li key={x.id} className="mapRow">
                <button type="button" className="mapLinkOpen" title={`Open ${x.title}`} aria-label={`Open ${x.title}`} onClick={() => { void m.open(x.id) }}><MapIcon size={14} /><span>{x.title}</span></button>
                <button type="button" className="mapIconBtn" aria-label={`Stop opening ${x.title} from here`} title="Stop opening this map from here" onClick={() => m.apply(editPlace(draft, item, { mapIds: place.mapIds.filter(id => id !== x.id) }))}><CloseIcon size={14} /></button>
              </li>
            ))}
          </ul>
          <div className="mapRow">
            {below.length > 0 && (
              <select className="mapSelect" aria-label="Level of a new map for this place" value={childLevel} onChange={e => setLevelChoice(e.target.value as MapLevel)}>
                {below.map(lv => <option key={lv} value={lv}>{levelDef(lv).name}</option>)}
              </select>
            )}
            <button type="button" className="mapIconBtn" aria-label="Make a map for this place" title={`Make a ${levelDef(childLevel).name.toLowerCase()} map for this place (inside this map)`} disabled={place.mapIds.length >= MAX_PLACE_MAPS} onClick={() => { void makeMap() }}><FolderPlusIcon size={16} /></button>
          </div>
          {free.length > 0 && (
            <div className="mapRow">
              <select className="mapSelect" aria-label="Another map to open from here" value={pick} onChange={e => setPick(e.target.value)}>
                <option value="">Link a map that exists…</option>
                {free.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
              <button type="button" className="mapIconBtn" aria-label="Link the map" title="Link the map" disabled={pick === ''} onClick={() => { m.apply(editPlace(draft, item, { mapIds: [...place.mapIds, pick] })); setPick('') }}><PlusIcon size={16} /></button>
            </div>
          )}
          <h4 className="mapSubTitle">Scenes here</h4>
          {here.length === 0 ? <p className="mapHint">No scene is set here. Choose it as a scene's Location in the Outline.</p> : <ul className="mapScenes">{here.map(sc => <li key={sc.id}>{sc.title || 'Untitled scene'}</li>)}</ul>}
          <PlaceItems projectId={projectId} outline={outline ?? []} placeKey={key} at={at} />
          <WorldLinks projectId={projectId} self={`place:${key}`} plotNodes={plotNodes} onOpenPlot={onOpenPlot} outline={outline} onOpenScene={onOpenScene} />
        </div>
      )}
      {item.kind === 'shape' && <PlaceHistory m={m} draft={draft} shapeId={item.id} outline={outline ?? []} at={at} />}
    </>
  )
}

// A place over the story (M3): how it is from the start, then each change at a point (built, changed, ruined, gone, with a few words), in the order of the
// story. "A change from…" adds one at the point the map is shown at (or the first point): changed, with its shape there, so the map shown at that point
// reshapes it there. A change keeps the place, so its scenes and links stay.
function PlaceHistory({ m, draft, shapeId, outline, at }: { m: Maps; draft: MapDraft; shapeId: string; outline: OutlineNode[]; at: string }) {
  const points = useMemo(() => storyPoints(outline), [outline])
  const shape = draft.shapes.find(s => s.id === shapeId)
  if (!shape || points.length === 0) return null
  const set = (next: MapShape) => m.apply(replaceShape(draft, next))
  const list = changesInOrder(shape, points)
  const lost = (shape.history ?? []).filter(c => !points.some(p => p.id === c.at))
  const from = at || points[0].id
  return (
    <section className="mapHistory" aria-label="Over the story">
      <h4 className="mapSubTitle">Over the story</h4>
      <ul className="mapChanges">
        <li className="mapChange mapChange--start"><b>From the start</b><span>{thereFromStart(shape, points) ? 'There' : 'Not there yet'}</span></li>
        {[...list, ...lost].map(c => (
          <li key={c.id} className="mapChange" role="group" aria-label={changeText(c, points)}>
            <select className="mapSelect" aria-label="From the point" value={c.at} onChange={e => set(editChange(shape, c.id, { at: e.target.value }))}>
              {!points.some(p => p.id === c.at) && <option value={c.at}>A point the outline no longer has</option>}
              {points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <select className="mapSelect" aria-label="What happens" value={c.state} onChange={e => set(editChange(shape, c.id, { state: e.target.value as MapPlaceState }))}>
              {/* (A biome area is the land itself: it is built, changed or gone, not ruined.) */}
              {PLACE_STATES.filter(s => s.id !== 'ruined' || shape.type !== 'biome' || c.state === 'ruined').map(s => <option key={s.id} value={s.id} title={s.title}>{s.name}</option>)}
            </select>
            <CommitText label="What happened" value={c.note} max={200} onCommit={note => set(editChange(shape, c.id, { note }))} />
            {c.points.length > 0 && <button type="button" className="mapChip" title="Draw it as before from this point (its own shape)" onClick={() => set(plainChange(shape, c.id))}>Its own shape</button>}
            <button type="button" className="mapIconBtn" aria-label="Take the change away" title="Take the change away" onClick={() => set(removeChange(shape, c.id))}><TrashIcon size={14} /></button>
          </li>
        ))}
      </ul>
      <button
        type="button" className="mapChip" disabled={(shape.history?.length ?? 0) >= MAP_MAX_CHANGES}
        title={`A change from ${points.find(p => p.id === from)?.title ?? 'that point'}: show the map at that point to reshape it there`}
        onClick={() => set(addChange(shape, points, from, () => Math.random().toString(36).slice(2, 8)))}
      ><PlusIcon size={14} />A change from {points.find(p => p.id === from)?.title}</button>
      <p className="mapHint">A change keeps the place, so its scenes and links stay. Show the map at a change's point to reshape it there. Whole-map versions are still there for a map that changes everywhere.</p>
    </section>
  )
}

// The tool for scenes whose Location is old text (typed before places existed): turn the texts that are checked into places on this map, and drop the rest.
function OldLocations({ m, draft, scenes, onSetLocation }: { m: Maps; draft: MapDraft; scenes: ScenePlace[]; onSetLocation?: (id: string, location: string) => void }) {
  const counts = new Map<string, number>()
  for (const sc of scenes) {
    const text = sc.location.trim()
    if (text !== '' && !looksLikePlaceKey(text)) counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  const texts = [...counts.keys()].sort((a, b) => a.localeCompare(b))
  const [off, setOff] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  if (texts.length === 0 || !onSetLocation) return null
  const chosen = texts.filter(t => !off.has(t))

  async function convert() {
    const r = addPlaces(draft, chosen)
    if (!r) return
    setBusy(true)
    m.apply(r.change)
    // The places are saved before any scene points at them.
    await m.saveNow()
    chosen.forEach((text, i) => {
      for (const sc of scenes) if (sc.location.trim() === text) onSetLocation!(sc.id, placeKey(draft.id, r.ids[i]))
    })
    setBusy(false)
  }
  function dropRest() {
    setConfirming(false)
    for (const sc of scenes) {
      const text = sc.location.trim()
      if (text !== '' && !looksLikePlaceKey(text)) onSetLocation!(sc.id, '')
    }
  }

  return (
    <section className="mapPanel" aria-label="Old locations">
      <header className="mapPanelHead"><h3 className="mapPanelTitle">Old locations</h3></header>
      <p className="mapHint">These scenes have a Location typed before places existed. Make places of the texts you want to keep, here on {draft.title}; the rest can be dropped.</p>
      <ul className="mapOld">
        {texts.map(t => (
          <li key={t}>
            <label className="mapCheck">
              <input type="checkbox" checked={!off.has(t)} onChange={e => setOff(prev => { const next = new Set(prev); if (e.target.checked) next.delete(t); else next.add(t); return next })} />
              <span>{t}</span><span className="mapHint">{counts.get(t)} {counts.get(t) === 1 ? 'scene' : 'scenes'}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mapRow">
        <button type="button" className="mapChip" disabled={chosen.length === 0 || busy} onClick={() => { void convert() }}>Make places of the checked texts</button>
        {confirming ? (
          <span className="mapConfirm" role="group" aria-label="Drop the old locations?">
            <button type="button" className="mapIconBtn" aria-label="Confirm drop" title="Drop every old location that is still text" onClick={dropRest}><CheckIcon size={16} /></button>
            <button type="button" className="mapIconBtn" aria-label="Cancel drop" title="Cancel" onClick={() => setConfirming(false)}><CloseIcon size={16} /></button>
          </span>
        ) : (
          <button type="button" className="mapChip" onClick={() => setConfirming(true)}>Drop the old texts</button>
        )}
      </div>
    </section>
  )
}

// Save the map as an image: a size, and which layers are in it.
function ExportPanel({ draft, biomes }: { draft: MapDraft; biomes: BiomesView }) {
  const [scale, setScale] = useState<ExportScale>(1)
  const [off, setOff] = useState<Set<string>>(new Set())
  const [note, setNote] = useState('')
  const chosen = new Set(draft.layers.map(l => l.id).filter(id => !off.has(id)))
  const size = exportSize(draft.width, draft.height, scale)

  async function save() {
    setNote('')
    const r = await exportMapImage(draft, biomes.index, scale, chosen)
    if (r === 'unavailable') setNote('The image could not be made.')
  }

  return (
    <section className="mapPanel" aria-label="Export">
      <header className="mapPanelHead">
        <h3 className="mapPanelTitle">Image</h3>
        <button type="button" className="mapIconBtn" aria-label="Save the map as an image" title={`Save as a PNG, ${size.width} × ${size.height} pixels`} onClick={() => { void save() }}><ImageIcon size={16} /></button>
      </header>
      <div className="mapSizes" role="group" aria-label="Size of the image">
        {EXPORT_SCALES.map(n => <button key={n} type="button" className="mapChip" aria-pressed={scale === n} title={`${exportSize(draft.width, draft.height, n).width} × ${exportSize(draft.width, draft.height, n).height} pixels`} onClick={() => setScale(n)}>{n}×</button>)}
      </div>
      <div className="mapChecks" role="group" aria-label="Layers in the image">
        {draft.layers.map(l => (
          <label key={l.id} className="mapCheck">
            <input type="checkbox" checked={!off.has(l.id)} onChange={e => setOff(prev => { const next = new Set(prev); if (e.target.checked) next.delete(l.id); else next.add(l.id); return next })} />{l.name}
          </label>
        ))}
      </div>
      <p className="mapHint">{size.width} × {size.height} pixels. The scale bar, compass and legend that are on are in it; a layer that is hidden is left out.</p>
      {note && <p className="mapHint" role="alert">{note}</p>}
    </section>
  )
}

// ST6: the walls of a chosen room (a closed shape whose edges are walls: switched off, it is a floor), or what a wall line or a thick wall shape is built
// of: the material, a room's thickness, and the height.
function WallFields({ shape, units, onChange }: { shape: MapShape; units: MapDraft['units']; onChange: (next: MapShape) => void }) {
  const roomy = shape.type !== 'line' && !isThickWall(shape)
  const unit = heightUnit(units)
  if (roomy && !shape.wall) {
    return (
      <div className="mapRow" role="group" aria-label="Walls">
        <button type="button" className="mapChip" aria-pressed={false} title="Give it walls: its edges become walls, and it is a room" onClick={() => onChange({ ...shape, wall: defaultWall(units) })}>Walls</button>
        <span className="mapHint">A floor without walls (grounds, a yard).</span>
      </div>
    )
  }
  const w: MapWall = shape.wall ?? defaultWall(units)
  const set = (patch: Partial<MapWall>) => onChange({ ...shape, wall: { ...w, ...patch } })
  return (
    <div className="mapFields" role="group" aria-label="Walls">
      {roomy && (
        <div className="mapRow">
          <button type="button" className="mapChip" aria-pressed title="Take its walls away: it is a floor again, and its doors and windows go" onClick={() => onChange({ ...shape, wall: null, openings: [] })}>Walls</button>
          {isRoom(shape) && <span className="mapHint">A room: its edges are its walls, shared with a room beside it.</span>}
        </div>
      )}
      <Field label="Built of">
        <span className="mapRow">
          <span className="mapSwatch" style={{ background: wallColour(w) }} aria-hidden="true" />
          <select className="mapSelect" aria-label="What the walls are built of" value={w.material} onChange={e => set({ material: e.target.value as MapWallMaterial })}>
            {WALL_MATERIALS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </span>
      </Field>
      {roomy && (
        <Field label="Thick (cells)" short>
          <CommitNumber label="Thickness of the walls, in cells" value={w.thickness} min={WALL_THICKNESS.min} max={WALL_THICKNESS.max} step={0.05} onCommit={thickness => set({ thickness })} />
        </Field>
      )}
      <Field label={`High (${unit})`} short>
        <CommitNumber label={`Height of the walls in ${unit === 'm' ? 'metres' : 'feet'}`} value={w.height} min={WALL_HEIGHT.min} max={WALL_HEIGHT.max} step={unit === 'm' ? 0.5 : 1} onCommit={height => set({ height })} />
      </Field>
    </div>
  )
}

// ST6: where stairs, a hatch or an entrance lead: another map of the project (a floor of the building, the map below or above, another building).
function WayFields({ shape, draft, maps, onChange }: { shape: MapShape; draft: MapDraft; maps: MapSummary[]; onChange: (next: MapShape) => void }) {
  const way = wayOf(shape)!
  const target = shape.mapIds?.[0] ?? ''
  const land = levelDef(draft.level).drawn === 'biomes'
  const others = maps.filter(x => x.id !== draft.id && !x.versionOf)
  return (
    <div className="mapFields" role="group" aria-label="Where it leads">
      <Field label="Leads to">
        <select className="mapSelect" aria-label={`Where the ${WAYS.find(w => w.id === way)!.name.toLowerCase()} lead${way === 'stairs' ? '' : 's'}`} value={target} onChange={e => onChange({ ...shape, mapIds: e.target.value ? [e.target.value] : [] })}>
          <option value="">Nowhere yet</option>
          {target && !others.some(x => x.id === target) && <option value={target}>A map no longer there</option>}
          {others.map(x => <option key={x.id} value={x.id}>{x.floor ? `${x.title} (${floorName(x.floor, land || x.level !== 'architectural')})` : x.title}</option>)}
        </select>
      </Field>
      <p className="mapHint">{target ? 'Double-click it to open where it leads; on the map read, a click opens it.' : way === 'entrance' ? 'Add the map below this one (above the map) to lead it there.' : 'Add the floor it leads to (above the map), then choose it here.'}</p>
    </div>
  )
}

// ST6: how far below the surface a line or a region lies (0: on it). On the surface it is drawn dashed under the land; on the map below, deeper tunnels
// pass under shallower ones.
function DepthField({ shape, units, below, onChange }: { shape: MapShape; units: MapDraft['units']; below: boolean; onChange: (next: MapShape) => void }) {
  const unit = heightUnit(units)
  return (
    <Field label={`Depth (${unit})`} short>
      <CommitNumber label={`How far below the surface it lies, in ${unit === 'm' ? 'metres' : 'feet'}`} value={shape.depth ?? 0} min={0} max={100000} step={unit === 'm' ? 5 : 10} onCommit={depth => onChange({ ...shape, depth })} />
      <span className="mapHint">{below ? 'Deeper tunnels pass under shallower ones.' : '0: on the surface. Deeper, it is drawn dashed under the land.'}</span>
    </Field>
  )
}

const newOpeningChangeId = () => `oc_${Math.random().toString(36).slice(2, 8)}`

// The doors, windows, arches, gates and secret doors of a chosen wall or room: each one's kind, width, where it is along its piece of the wall, the side
// a door swings to and a delete; ST6: its state (from the start, or from the point of the story shown on), the map it opens, and the rooms it joins.
function WallOpenings({ shape, draft, maps, points, at, onChange }: { shape: MapShape; draft: MapDraft; maps: MapSummary[]; points: StoryPoint[]; at: string; onChange: (next: MapShape) => void }) {
  const openings = shape.openings ?? []
  if (openings.length === 0) return <p className="mapHint">No door or window yet: use the door tool and click on {isRoom(shape) ? 'an edge of the room' : 'the wall'}.</p>
  const placed = placedOpenings([shape])
  const others = maps.filter(x => x.id !== draft.id && !x.versionOf)
  return (
    <div className="mapFields" role="group" aria-label="Doors and windows of the wall">
      {openings.map((o, i) => {
        const label = `${OPENING_KINDS.find(k => k.id === o.kind)?.name ?? 'Opening'} ${i + 1}`
        const set = (patch: Parameters<typeof editOpening>[2]) => { const next = editOpening(shape, o.id, patch); if (next) onChange(next) }
        const p = placed.find(x => x.opening.id === o.id)
        const state = openingStateAt(o, points, at)
        const setState = (next: MapOpeningState) => { const n = setStateFrom(o, points, at, next, newOpeningChangeId); set({ state: n.state ?? 'closed', changes: n.changes ?? [] }) }
        const swings = o.kind === 'door' || o.kind === 'gate' || o.kind === 'secret'
        return (
          <div key={o.id} className="mapOpening" role="group" aria-label={label}>
            <div className="mapRow">
              <select className="mapSelect" aria-label={`Kind of ${label}`} value={o.kind} onChange={e => set({ kind: e.target.value as MapOpeningKind })}>
                {OPENING_KINDS.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
              <CommitNumber label={`Width of ${label}, in cells`} value={o.width} min={OPENING_WIDTH.min} max={OPENING_WIDTH.max} step={0.25} onCommit={width => set({ width })} />
              <CommitNumber label={`Where ${label} is along its piece of the wall, in percent`} value={Math.round(o.t * 100)} min={0} max={100} step={5} onCommit={pc => set({ t: pc / 100 })} />
              {swings && <button type="button" className="mapChip" aria-pressed={o.flip} title="Swing it to the other side of the wall" onClick={() => set({ flip: !o.flip })}>Other side</button>}
              <button type="button" className="mapIconBtn" aria-label={`Take ${label} away`} title={`Take ${label.toLowerCase()} away`} onClick={() => onChange(withoutOpening(shape, o.id))}><TrashIcon size={16} /></button>
            </div>
            <div className="mapRow">
              <select
                className="mapSelect" aria-label={at ? `State of ${label} from this point of the story` : `State of ${label}`} value={state}
                title={at ? 'How it is from the point of the story shown on' : 'How it is from the start of the story (show the map at a point to change it from there)'}
                onChange={e => setState(e.target.value as MapOpeningState)}
              >
                {OPENING_STATES.map(x => <option key={x.id} value={x.id} title={x.title}>{x.name}</option>)}
              </select>
              <select className="mapSelect" aria-label={`Map ${label} opens`} value={o.mapId ?? ''} onChange={e => set({ mapId: e.target.value || null })}>
                <option value="">Opens no map</option>
                {o.mapId && !others.some(x => x.id === o.mapId) && <option value={o.mapId}>A map no longer there</option>}
                {others.map(x => <option key={x.id} value={x.id}>Opens {x.floor ? `${x.title} (${floorName(x.floor)})` : x.title}</option>)}
              </select>
            </div>
            {p && <p className="mapHint">Between {joinsWords(roomsBeside(draft.shapes, p))}.{(o.changes?.length ?? 0) > 0 ? ` Changes ${o.changes!.length === 1 ? 'once' : `${o.changes!.length} times`} over the story.` : ''}</p>}
          </div>
        )
      })}
    </div>
  )
}

type ToolProps = { projectId: string; projectTitle: string; combining: CombineAction | null; onCombine: (action: CombineAction | null) => void }

// What is chosen on the map: a biome area (its biome and height), a marker (its width and colour), a label (its text and height) or a line or region (how it
// is drawn), with its rough edge, combining it with another and saving it to My shapes, and a delete. An area or a marker can be named, which makes it a place.
function InspectorPanel({ projectId, plotNodes, onOpenPlot, outline, onOpenScene, m, draft, selected, fresh, onDeleted, scenes, biomes, tools, at, points, water, takenRivers }: { projectId: string; plotNodes: PlotNode[]; onOpenPlot?: (nodeId: string) => void; outline?: OutlineNode[]; onOpenScene?: (nodeId: string) => void; m: Maps; draft: MapDraft; selected: ItemRef; fresh: boolean; onDeleted: () => void; scenes: ScenePlace[]; biomes: BiomesView; tools: ToolProps; at: string; points: StoryPoint[]; water: WaterTools | null; takenRivers: MapShape[] }) {
  const item = findItem(draft, selected)
  if (!item) return null
  const remove = () => { m.apply(removeItem(draft, selected)); onDeleted() }
  const place = <PlaceFields projectId={projectId} plotNodes={plotNodes} onOpenPlot={onOpenPlot} outline={outline} onOpenScene={onOpenScene} m={m} draft={draft} item={selected} scenes={scenes} at={at} />
  if (selected.kind === 'shape') {
    const sh = draft.shapes.find(y => y.id === selected.id)!
    const shapeTools = <ShapeTools draft={draft} shape={sh} {...tools} onRough={rough => m.apply(editShape(draft, sh.id, { rough }))} />
    const order = (
      <div className="mapSizes" role="group" aria-label="Order">
        <button type="button" className="mapChip" onClick={() => m.apply(moveShapeOrder(draft, sh.id, 'front'))}>Bring to front</button>
        <button type="button" className="mapChip" onClick={() => m.apply(moveShapeOrder(draft, sh.id, 'back'))}>Send to back</button>
      </div>
    )
    // A planet or a moon going round on an orbit: it keeps to it when dragged, until it leaves it.
    const onOrbit = sh.orbit && draft.shapes.some(o => o.id === sh.orbit!.id) ? (
      <div className="mapRow" role="group" aria-label="Orbit">
        <span className="mapHint">Goes round on an orbit: dragging it keeps it on the orbit.</span>
        <button type="button" className="mapChip" title="Take it off the orbit, where it is" onClick={() => m.apply(leaveOrbit(draft, sh.id))}>Leave the orbit</button>
      </div>
    ) : null
    // ST6: a room's walls, a wall line's or a thick wall's material and height; and the doors and windows a wall holds.
    const building = levelDef(draft.level).drawn === 'materials'
    const walls = (building && sh.type !== 'orbit' && sh.type !== 'line') || isWall(sh) || isThickWall(sh) || !!sh.wall
      ? <WallFields shape={sh} units={draft.units} onChange={next => m.apply(replaceShape(draft, next))} />
      : null
    const openings = holdsOpenings(sh)
      ? <WallOpenings shape={sh} draft={draft} maps={m.maps} points={points} at={at} onChange={next => m.apply(replaceShape(draft, next))} />
      : null
    // ST6: where stairs, a hatch or an entrance lead; how far below the surface a line or a region lies (land, and the map below a map of land).
    const way = wayOf(sh)
    const leads = way ? <WayFields shape={sh} draft={draft} maps={m.maps} onChange={next => m.apply(replaceShape(draft, next))} /> : null
    const depth = !way && levelDef(draft.level).drawn === 'biomes' && (sh.type === 'line' || sh.type === 'region')
      ? <DepthField shape={sh} units={draft.units} below={!!draft.floor && draft.floor.order < 0} onChange={next => m.apply(replaceShape(draft, next))} />
      : null
    const curves = (
      <div className="mapSizes" role="group" aria-label="Curves">
        <button type="button" className="mapChip" onClick={() => m.apply(replaceShape(draft, setAllSmooth(sh, true)))}>Curve all points</button>
        <button type="button" className="mapChip" onClick={() => m.apply(replaceShape(draft, setAllSmooth(sh, false)))}>Straighten all points</button>
      </div>
    )
    if (sh.type === 'orbit') {
      const e = sh.ellipse ?? { cx: 0, cy: 0, rx: 4, ry: 4, turn: 0 }
      const bodies = bodiesOn(draft, sh.id)
      return (
        <section className="mapPanel" aria-label="Chosen orbit">
          <header className="mapPanelHead">
            <h3 className="mapPanelTitle">Orbit</h3>
            <button type="button" className="mapIconBtn" aria-label="Delete the orbit" title="Delete (Delete key): its planets stay where they are" onClick={remove}><TrashIcon size={16} /></button>
          </header>
          <div className="mapFields">
            <Field label="Across (cells)" short>
              <CommitNumber label="Radius of the orbit across, in cells" value={e.rx} min={ORBIT_RADIUS.min} max={ORBIT_RADIUS.max} step={0.5} onCommit={rx => m.apply(editOrbit(draft, sh.id, { rx }))} />
            </Field>
            <Field label="Down (cells)" short>
              <CommitNumber label="Radius of the orbit down, in cells" value={e.ry} min={ORBIT_RADIUS.min} max={ORBIT_RADIUS.max} step={0.5} onCommit={ry => m.apply(editOrbit(draft, sh.id, { ry }))} />
            </Field>
            <Field label="Turn (degrees)" short>
              <CommitNumber label="Turn of the orbit, in degrees" value={e.turn} min={ORBIT_TURN.min} max={ORBIT_TURN.max} step={5} onCommit={turn => m.apply(editOrbit(draft, sh.id, { turn }))} />
            </Field>
          </div>
          <ShapeFields type="line" value={sh} onChange={patch => m.apply(editShape(draft, sh.id, patch))} />
          <p className="mapHint">
            {bodies.length === 0 ? 'Nothing goes round on it yet: drop a planet or a moon on its path.' : `${bodies.length === 1 ? 'One body goes' : `${bodies.length} bodies go`} round on it: ${bodies.map(b => b.name || resolveBiome(biomes.index, b.biome).name).join(', ')}.`}
            {' '}Drag it to move it with them; a different size or turn takes them along.
          </p>
          {order}
        </section>
      )
    }
    if (sh.type === 'biome') {
      const offered = offeredBiomes(biomes.index, draft.level)
      const current = sh.biome ? resolveBiome(biomes.index, sh.biome) : null
      const unit = heightUnit(draft.units)
      // On a space map a biome area is a planet or a star: its biome is its kind, and it has no height.
      const space = levelDef(draft.level).drawn === 'space'
      return (
        <section className="mapPanel" aria-label={building ? (isRoom(sh) ? 'Chosen room' : 'Chosen floor area') : sh.lake ? 'Chosen lake' : 'Chosen biome area'}>
          <header className="mapPanelHead">
            <h3 className="mapPanelTitle">{sh.name || (sh.lake ? 'Lake' : current ? current.name : 'Height only')}</h3>
            <button type="button" className="mapIconBtn" aria-label={building ? (isRoom(sh) ? 'Delete the room' : 'Delete the floor area') : sh.lake ? 'Delete the lake' : 'Delete the biome area'} title="Delete (Delete key)" onClick={remove}><TrashIcon size={16} /></button>
          </header>
          <div className="mapFields">
            <Field label={space ? 'Kind' : 'Biome'}>
              <span className="mapRow">
                {current && <span className="mapSwatch" style={{ background: current.color }} aria-hidden="true" />}
                <select className="mapSelect" aria-label={space ? 'Kind of planet or star' : 'Biome of the area'} value={sh.biome ?? ''} onChange={e => m.apply(editShape(draft, sh.id, { biome: e.target.value || null }))}>
                  <option value="">{space ? 'None' : 'None: keeps the biome under it'}</option>
                  {current && !offered.some(b => b.id === current.id) && <option value={current.id}>{current.name}</option>}
                  {offered.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </span>
            </Field>
            {!space && <Field label="Height">
              <select className="mapSelect" aria-label="What the area does to the height" value={sh.heightMode ?? 'none'} onChange={e => m.apply(editShape(draft, sh.id, { heightMode: e.target.value as MapHeightMode }))}>
                {HEIGHT_MODES.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </Field>}
            {!space && (sh.heightMode ?? 'none') !== 'none' && (
              <>
                <Field label={sh.heightMode === 'set' ? `Height (${unit})` : `By (${unit})`} short>
                  <CommitNumber label={`Height in ${unit === 'm' ? 'metres' : 'feet'}`} value={sh.height ?? 0} min={sh.heightMode === 'set' ? -HEIGHT_LIMIT : 0} max={HEIGHT_LIMIT} step={unit === 'm' ? 50 : 100} onCommit={height => m.apply(editShape(draft, sh.id, { height }))} />
                </Field>
                <ProfileFields value={sh} onChange={patch => m.apply(editShape(draft, sh.id, patch))} />
              </>
            )}
          </div>
          {sh.lake && water && <LakeFields shape={sh} draft={draft} onChange={next => m.apply(replaceShape(draft, next))} refill={water.refill} />}
          {walls}
          {openings}
          {onOrbit}
          {order}
          {curves}
          {shapeTools}
          {place}
          <p className="mapHint">{space ? 'A star or a planet takes the colour of its kind. Drop a planet on an orbit to set it going round.' : 'Higher land is drawn lighter, lower land darker.'} Drag the area, a point (square) or a handle (circle); double-click the outline to put a point in.</p>
        </section>
      )
    }
    if (isMarker(sh)) {
      const title = sh.kind ? markerName(sh.kind) : 'Marker'
      return (
        <section className="mapPanel" aria-label="Chosen marker">
          <header className="mapPanelHead">
            <h3 className="mapPanelTitle">{sh.name || title}</h3>
            <button type="button" className="mapIconBtn" aria-label={`Delete ${sh.name || title}`} title="Delete (Delete key)" onClick={remove}><TrashIcon size={16} /></button>
          </header>
          <div className="mapRow">
            <Field label="Cells wide" short><CommitNumber label="Width of the marker in cells" value={shapeWidth(sh)} min={MARKER_SIZE_RANGE.min} max={MARKER_SIZE_RANGE.max} step={0.25} onCommit={w => m.apply(resizeShape(draft, sh.id, w))} /></Field>
            <Field label="Colour" short>
              <span className="mapRow">
                <ColourInput label="Colour of the marker" value={sh.fill ?? sh.color ?? '#22262c'} onCommit={fill => m.apply(editShape(draft, sh.id, { fill }))} />
                <button
                  type="button" className="mapIconBtn" aria-label="Use the ink colour" title="Use the ink colour" disabled={sh.fill === null && sh.color === null}
                  onClick={() => m.apply(editShape(draft, sh.id, { fill: null, color: null }))}
                ><RestoreIcon size={16} /></button>
              </span>
            </Field>
          </div>
          {order}
          {shapeTools}
          {place}
          <p className="mapHint">Drag it with the Select tool, or move it with the arrow keys (Shift for a quarter cell).</p>
        </section>
      )
    }
    // ST7: a river (its widths, stretches and joins), and the name of any line, written along it.
    const river = sh.type === 'line' && isRiver(sh)
    const kind = sh.type === 'region' ? 'region' : river ? 'river' : isRoad(sh) ? 'road' : 'line'
    const isWater = (s: MapShape) => !!s.lake || (s.type === 'biome' && !!s.biome && resolveBiome(biomes.index, s.biome).group === 'water')
    const set = (next: MapShape) => m.apply(replaceShape(draft, next))
    return (
      <section className="mapPanel" aria-label={`Chosen ${kind}`}>
        <header className="mapPanelHead">
          <h3 className="mapPanelTitle">{way ? WAYS.find(w => w.id === way)!.name : sh.type === 'region' ? (sh.name || 'Region') : sh.name || (river ? 'River' : isRoad(sh) ? (roadOf(sh).surface === 'trail' ? 'Trail' : 'Road') : 'Line')}</h3>
          <button type="button" className="mapIconBtn" aria-label={`Delete the ${kind}`} title="Delete (Delete key)" onClick={remove}><TrashIcon size={16} /></button>
        </header>
        {river ? <RiverFields shape={sh} draft={draft} onChange={set} isWater={isWater} /> : (
          <>
            {sh.type === 'line' && isRoad(sh) && <RoadFields shape={sh} draft={draft} rivers={[...draft.shapes.filter(s => isRiver(s)), ...takenRivers]} onChange={set} />}
            {sh.type === 'line' && !isRoad(sh) && <LineName shape={sh} onChange={set} />}
            <ShapeFields type={sh.type} value={sh} onChange={patch => m.apply(editShape(draft, sh.id, patch))} />
          </>
        )}
        {leads}
        {walls}
        {openings}
        {depth}
        {sh.type === 'region' && !way && <PoliticalField value={sh.political ?? null} onChange={political => m.apply(editShape(draft, sh.id, { political }))} />}
        {onOrbit}
        {order}
        {curves}
        {shapeTools}
        {sh.type === 'region' && !way && place}
        {sh.type === 'line' && <PlaceHistory m={m} draft={draft} shapeId={sh.id} outline={outline ?? []} at={at} />}
        <p className="mapHint">Drag the shape, a point (square) or a handle (circle). Double-click a point to curve or straighten it, the line to put a point in. With a point chosen, Delete takes it away.</p>
      </section>
    )
  }
  const l = draft.labels.find(y => y.id === selected.id)!
  return (
    <section className="mapPanel" aria-label="Chosen label">
      <header className="mapPanelHead">
        <h3 className="mapPanelTitle">Label</h3>
        <button type="button" className="mapIconBtn" aria-label="Delete the label" title="Delete (Delete key)" onClick={remove}><TrashIcon size={16} /></button>
      </header>
      <Field label="Text"><CommitText label="Text of the label" value={l.text} max={120} autoFocus={fresh} onCommit={text => m.apply(editLabel(draft, l.id, { text }))} /></Field>
      <Field label="Cells tall" short><CommitNumber label="Height of the label in cells" value={l.size} min={LABEL_SIZE_RANGE.min} max={LABEL_SIZE_RANGE.max} step={0.25} onCommit={size => m.apply(editLabel(draft, l.id, { size }))} /></Field>
      <p className="mapHint">Drag it with the Select tool, or move it with the arrow keys.</p>
    </section>
  )
}

// The biomes: what lies under everything (the base, a biome and its height), the biomes the map's level offers (choosing one draws a biome area in it),
// and the project's own biomes (added here, renamed and recoloured; one a map still uses is kept, no longer offered, when it is removed). The admin's
// biomes and their colours are set in Configuration > Maps.
function BiomesPanel({ projectId, m, draft, biomes, biome, onBiome, look, onLook, locked, groundFromAbove }: { projectId: string; m: Maps; draft: MapDraft; biomes: BiomesView; biome: string; onBiome: (id: string) => void; look: AreaLook; onLook: (patch: AreaLook) => void; locked: boolean; groundFromAbove: string | null }) {
  const offered = offeredBiomes(biomes.index, draft.level)
  const counts = useMemo(() => biomeCounts(draft), [draft])
  const own = biomes.own.filter(b => !b.retired)
  const [editing, setEditing] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const unit = heightUnit(draft.units)
  const base = resolveBiome(biomes.index, draft.base.biome)
  const mine = own.find(b => b.id === editing)

  async function add() {
    const fresh: MapBiome = {
      id: ownBiomeId(biomes.own.map(b => b.id)), name: 'New biome', color: NEW_BIOME_COLOURS[biomes.own.length % NEW_BIOME_COLOURS.length],
      group: levelDef(draft.level).drawn === 'materials' ? 'material' : levelDef(draft.level).drawn === 'space' ? 'space' : 'land', levels: [], retired: false,
    }
    if (await saveOwnBiomes(projectId, [...biomes.own, fresh])) { setEditing(fresh.id); onBiome(fresh.id) }
  }
  const editOwn = (id: string, patch: Partial<MapBiome>) => { void saveOwnBiomes(projectId, biomes.own.map(b => (b.id === id ? { ...b, ...patch } : b))) }
  function removeOwn(id: string) {
    setConfirming(null)
    setEditing(null)
    void saveOwnBiomes(projectId, biomes.own.filter(b => b.id !== id))
  }

  return (
    <section className="mapPanel" aria-label="Biomes">
      <header className="mapPanelHead">
        <h3 className="mapPanelTitle">{levelDef(draft.level).drawn === 'materials' ? 'Floors' : 'Biomes'}</h3>
        <button type="button" className="mapIconBtn" aria-label="Add a biome of this project" title="Add a biome of this project" disabled={biomes.own.length >= MAP_MAX_PROJECT_BIOMES} onClick={() => { void add() }}><PlusIcon size={16} /></button>
      </header>
      {groundFromAbove ? (
        <p className="mapHint" role="note">The ground is taken from {groundFromAbove}: its land, heights and biome areas lie under this map's own. Biome areas drawn here go on top.</p>
      ) : (
      <div className="mapFields">
        <Field label="Base">
          <span className="mapRow">
            <span className="mapSwatch" style={{ background: base.color }} aria-hidden="true" />
            {locked ? <span className="mapLockedValue" aria-label="Biome under everything (the environment is locked)">{base.name}</span> : (
              <select className="mapSelect" aria-label="Biome under everything" value={draft.base.biome} onChange={e => m.apply(setBase(draft, { biome: e.target.value }))}>
                {!offered.some(b => b.id === base.id) && <option value={base.id}>{base.name}</option>}
                {offered.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            )}
          </span>
        </Field>
        {levelDef(draft.level).drawn === 'biomes' && (
          <Field label={`Base height (${unit})`} short>
            {locked ? <span className="mapLockedValue">{formatHeight(draft.base.height, draft.units)}</span> : (
              <CommitNumber label={`Height of the base in ${unit === 'm' ? 'metres' : 'feet'}`} value={draft.base.height} min={-HEIGHT_LIMIT} max={HEIGHT_LIMIT} step={unit === 'm' ? 50 : 100} onCommit={height => m.apply(setBase(draft, { height }))} />
            )}
          </Field>
        )}
      </div>
      )}
      {levelDef(draft.level).drawn === 'materials' && <p className="mapHint">A floor of wood, stone, tile, marble or carpet is a room: it comes walled. Grass, dirt, paving and the outside are its grounds.</p>}
      <ul className="mapTerrains">
        {offered.map(b => (
          <li key={b.id}>
            <button
              type="button" className={`mapTerrain${b.id === biome ? ' mapTerrain--on' : ''}`} aria-pressed={b.id === biome} aria-label={`Place with ${b.name}`} disabled={locked}
              title={locked ? 'The environment is locked: unlock it in Layers to place land or water' : `Place biome areas of ${b.name}: choose a template or a shape, then click or drag on the map`} onClick={() => onBiome(b.id)}
            >
              <span className="mapSwatch" style={{ background: b.color }} aria-hidden="true" />
              <span className="mapTerrainName">{b.name}{b.id.startsWith('own_') ? ' (this project)' : ''}</span>
              {(counts.get(b.id) ?? 0) > 0 && <span className="mapTerrainCount" title={`${counts.get(b.id)} areas`}>{counts.get(b.id)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {own.length > 0 && (
        <div className="mapRow" role="group" aria-label="This project's biomes">
          <select className="mapSelect" aria-label="A biome of this project to change" value={editing ?? ''} onChange={e => setEditing(e.target.value || null)}>
            <option value="">Change a biome of this project…</option>
            {own.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      )}
      {mine && (
        <div className="mapEdit">
          <div className="mapRow">
            <ColourInput label={`Colour of ${mine.name}`} value={mine.color} onCommit={color => editOwn(mine.id, { color })} />
            <CommitText label={`Name of ${mine.name}`} value={mine.name} max={40} onCommit={name => editOwn(mine.id, { name })} />
            {confirming === mine.id ? (
              <span className="mapConfirm" role="group" aria-label={`Remove ${mine.name}?`}>
                <button type="button" className="mapIconBtn" aria-label="Confirm remove" title="Confirm remove" onClick={() => removeOwn(mine.id)}><CheckIcon size={16} /></button>
                <button type="button" className="mapIconBtn" aria-label="Cancel remove" title="Cancel" onClick={() => setConfirming(null)}><CloseIcon size={16} /></button>
              </span>
            ) : (
              <button type="button" className="mapIconBtn" aria-label={`Remove ${mine.name}`} title={`Remove ${mine.name}`} onClick={() => setConfirming(mine.id)}><TrashIcon size={16} /></button>
            )}
          </div>
          {confirming === mine.id && <p className="mapHint">Maps that use it keep its colour; it is no longer offered.</p>}
        </div>
      )}
      {levelDef(draft.level).drawn === 'biomes' && (
        <div className="mapFields" role="group" aria-label="What new areas do to the height">
          <Field label="New areas">
            <select className="mapSelect" aria-label="What a new area does to the height" value={look.heightMode ?? 'none'} onChange={e => onLook({ heightMode: e.target.value as MapHeightMode })}>
              {HEIGHT_MODES.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </Field>
          {(look.heightMode ?? 'none') !== 'none' && (
            <>
              <Field label={look.heightMode === 'set' ? `Height (${unit})` : `By (${unit})`} short>
                <CommitNumber label={`Height of a new area in ${unit === 'm' ? 'metres' : 'feet'}`} value={look.height ?? 0} min={look.heightMode === 'set' ? -HEIGHT_LIMIT : 0} max={HEIGHT_LIMIT} step={unit === 'm' ? 50 : 100} onCommit={height => onLook({ height })} />
              </Field>
              <ProfileFields value={look} onChange={onLook} />
            </>
          )}
        </div>
      )}
      <p className="mapHint">Choose a biome, then place a shape (a template or one of the land shapes): a click places it at its own size, a drag fills a box; drag its points to reshape it, double-click its outline to put a point in. Later areas lie over earlier ones. Higher land is drawn lighter, lower land darker.</p>
    </section>
  )
}

function LayerPanel({ m, draft }: { m: Maps; draft: MapDraft }) {
  const [kind, setKind] = useState<Exclude<MapLayerKind, 'terrain'>>('shapes')
  // Top layer first, as a stack of sheets reads.
  const rows = [...draft.layers].reverse()
  return (
    <section className="mapPanel" aria-label="Layers">
      <header className="mapPanelHead">
        <h3 className="mapPanelTitle">Layers</h3>
        <span className="mapRow">
          <select className="mapSelect" aria-label="Kind of layer to add" value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
            {LAYER_KINDS.map(k => <option key={k} value={k}>{LAYER_NAMES[k]}</option>)}
          </select>
          <button type="button" className="mapIconBtn" aria-label="Add a layer" title="Add a layer" onClick={() => m.apply(addLayer(draft, kind))}><PlusIcon size={16} /></button>
        </span>
      </header>
      <ul className="mapLayers">
        {rows.map((layer, row) => {
          // The biomes layer is the environment (M2): the land, the water and the biome areas, with the Base under them, locked in one.
          const env = layer.kind === 'terrain'
          return (
          <li key={layer.id} className={`mapLayer${layer.visible ? '' : ' mapLayer--hidden'}`}>
            <button
              type="button" className="mapIconBtn" aria-pressed={layer.visible} aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
              title={layer.visible ? 'Hide' : 'Show'} onClick={() => m.apply(toggleLayer(draft, layer.id, 'visible'))}
            >{layer.visible ? <EyeIcon size={16} /> : <EyeClosedIcon size={16} />}</button>
            <button
              type="button" className="mapIconBtn" aria-pressed={layer.locked} aria-label={env ? `${layer.locked ? 'Unlock' : 'Lock'} the environment` : `${layer.locked ? 'Unlock' : 'Lock'} ${layer.name}`}
              title={env ? (layer.locked ? 'Unlock the environment: the land, the water and the biomes can be changed again' : 'Lock the environment: the land, the water, the biomes and the Base can\'t be moved or changed by accident') : layer.locked ? 'Unlock' : 'Lock'}
              onClick={() => m.apply(toggleLayer(draft, layer.id, 'locked'))}
            >{layer.locked ? <LockIcon size={16} /> : <UnlockIcon size={16} />}</button>
            {env ? (
              <span className="mapLayerEnv"><span className="mapLayerEnvName"><b>Environment</b>{layer.locked && <span className="mapTag">Locked</span>}</span><span className="mapHint">land, water, biomes</span></span>
            ) : <CommitText label={`Name of the ${layer.name} layer`} value={layer.name} max={40} className="mapInput mapInput--layer" onCommit={name => m.apply(renameLayer(draft, layer.id, name))} />}
            <button
              type="button" className="mapIconBtn" aria-label={`Move ${layer.name} up`} title="Move up" disabled={row === 0}
              onClick={() => m.apply(moveLayer(draft, layer.id, 1))}
            ><ChevronUpIcon size={16} /></button>
            <button
              type="button" className="mapIconBtn" aria-label={`Move ${layer.name} down`} title="Move down" disabled={row === rows.length - 1}
              onClick={() => m.apply(moveLayer(draft, layer.id, -1))}
            ><ChevronDownIcon size={16} /></button>
            <button
              type="button" className="mapIconBtn" aria-label={`Delete ${layer.name}`} title={layer.kind === 'terrain' ? 'The biomes layer stays' : 'Delete'}
              disabled={layer.kind === 'terrain'} onClick={() => m.apply(removeLayer(draft, layer.id))}
            ><TrashIcon size={16} /></button>
          </li>
          )
        })}
      </ul>
      {environmentLocked(draft) && <p className="mapEnvNote" role="status">The environment is locked: new shapes go on the layer of regions and lines, and the land, the water and the Base can't be moved by accident.</p>}
      <p className="mapHint">Things are placed on the top layer of their kind that is shown and not locked. A line or region goes on the top shown, unlocked layer of regions and lines; a biome area on the environment. Lock the environment before drawing roads, buildings and the rest over it.</p>
    </section>
  )
}

function MapFieldsPanel({ m, draft, points }: { m: Maps; draft: MapDraft; points: StoryPoint[] }) {
  // A move to another unit system asks first: convert the numbers, or keep them and only rename the units.
  const [asking, setAsking] = useState<MapUnits | null>(null)
  const units = draft.units ?? 'custom'
  const offeredUnits = unitsOf(units)
  // No map grows larger than the map it is inside (ST4); one made larger before keeps its size.
  const sideMost = Math.max(draft.width, draft.height, sideCap(m.maps.find(x => x.id === draft.parentId), MAP_MAX_SIDE))
  function chooseUnits(next: MapUnits) {
    if (next === units) return
    // Into custom, or out of it, nothing is converted: no question.
    if (next === 'custom' || units === 'custom') m.apply(setUnits(draft, next, 'keep'))
    else setAsking(next)
  }
  function answer(mode: ConvertMode) {
    if (asking) m.apply(setUnits(draft, asking, mode))
    setAsking(null)
  }
  return (
    <section className="mapPanel" aria-label="Map">
      <header className="mapPanelHead"><h3 className="mapPanelTitle">Map</h3></header>
      <div className="mapFields">
        <Field label="Title"><CommitText label="Map title" value={draft.title} max={MAP_TITLE_MAX} onCommit={title => m.apply(setTitle(draft, title))} /></Field>
        {draft.floor && hasUnderground(draft.level) && (
          <Field label={`Name (empty: ${floorName({ order: draft.floor.order, name: '' }, true)})`}>
            <CommitText label="Name of the floor" value={draft.floor.name} max={FLOOR_NAME_MAX} onCommit={name => m.apply(setFloor(draft, { name }))} />
          </Field>
        )}
        {draft.floor && !hasUnderground(draft.level) && (
          <div className="mapRow" role="group" aria-label="Floor">
            <Field label="Floor" short>
              <CommitNumber label="Place of the floor (0 is the ground floor, below it the basements)" value={draft.floor.order} min={FLOOR_RANGE.min} max={FLOOR_RANGE.max} step={1} onCommit={order => m.apply(setFloor(draft, { order }))} />
            </Field>
            <Field label={`Name (empty: ${floorName({ order: draft.floor.order, name: '' })})`}>
              <CommitText label="Name of the floor" value={draft.floor.name} max={FLOOR_NAME_MAX} onCommit={name => m.apply(setFloor(draft, { name }))} />
            </Field>
          </div>
        )}
        <Field label="Level">
          <select className="mapSelect" aria-label="Level of the map" value={draft.level} onChange={e => m.apply(setLevel(draft, e.target.value as MapLevel))}>
            {LEVELS.map(lv => <option key={lv.id} value={lv.id}>{lv.name}: {lv.holds}</option>)}
          </select>
        </Field>
        <div className="mapRow">
          <Field label="Width" short><CommitNumber label="Width in cells" value={draft.width} min={1} max={sideMost} onCommit={w => m.apply(resize(draft, w, draft.height))} /></Field>
          <Field label="Height" short><CommitNumber label="Height in cells" value={draft.height} min={1} max={sideMost} onCommit={h => m.apply(resize(draft, draft.width, h))} /></Field>
        </div>
        <Field label="Units">
          <select className="mapSelect" aria-label="Unit system of the map" value={asking ?? units} onChange={e => chooseUnits(e.target.value as MapUnits)}>
            {UNIT_SYSTEMS.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Field>
        {asking && (
          <div className="mapConfirm" role="group" aria-label={`Change to ${asking} units`}>
            <span className="mapHint">Change to {asking} units:</span>
            <button type="button" className="mapChip" onClick={() => answer('convert')}>Convert the numbers</button>
            <button type="button" className="mapChip" onClick={() => answer('keep')}>Keep the numbers</button>
            <button type="button" className="mapIconBtn" aria-label="Cancel the change of units" title="Cancel" onClick={() => setAsking(null)}><CloseIcon size={16} /></button>
          </div>
        )}
        <div className="mapRow">
          <Field label="One cell is" short><CommitNumber label="Size of one cell" value={draft.cellSize} min={0.001} max={1_000_000} step="any" onCommit={s => m.apply(setScale(draft, s, draft.unit))} /></Field>
          <Field label="Unit" short>
            {units === 'custom' ? (
              <CommitText label="Unit of a cell" value={draft.unit} max={20} className="mapInput mapInput--unit" onCommit={u => m.apply(setScale(draft, draft.cellSize, u))} />
            ) : (
              <select className="mapSelect" aria-label="Unit of a cell" value={draft.unit} onChange={e => m.apply(setScale(draft, draft.cellSize, e.target.value))}>
                {!offeredUnits.some(u => u.id === draft.unit) && <option value={draft.unit}>{draft.unit}</option>}
                {offeredUnits.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            )}
          </Field>
        </div>
        {draft.versionOf ? (
          <Field label="True from">
            <select className="mapSelect" aria-label="This version is true from" value={draft.appliesFrom ?? ''} onChange={e => m.apply(setAppliesFrom(draft, e.target.value || null))}>
              <option value="">Not placed yet</option>
              {draft.appliesFrom && !points.some(p => p.id === draft.appliesFrom) && <option value={draft.appliesFrom}>A part of the book that is gone</option>}
              {points.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="Inside">
            <select className="mapSelect" aria-label="Inside which map" value={draft.parentId ?? ''} onChange={e => m.apply(setParent(draft, e.target.value || null))}>
              <option value="">No map (a top-level map)</option>
              {m.maps.filter(x => x.id !== draft.id && !x.versionOf && !descendantIds(m.maps, draft.id).has(x.id)).map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
          </Field>
        )}
        <Field label="A day's travel" short>
          <span className="mapRow">
            <CommitNumber label="How far a traveller goes in a day" value={draft.pace ?? 0} min={0} max={1_000_000} step="any" onCommit={n => m.apply(setPace(draft, n > 0 ? n : null))} />
            <span className="mapHint">{draft.unit} on foot (0: not set)</span>
          </span>
        </Field>
        {/* The other ways of travel, for the routes (M4); 0 = about so many times a walker's. */}
        {TRAVEL_MODES.filter(t => t.id !== 'foot').map(t => {
          const mode = t.id as 'cart' | 'horse' | 'ship'
          return (
            <Field key={mode} label={t.name} short>
              <span className="mapRow">
                <CommitNumber label={`How far a traveller goes in a day ${t.short}`} value={draft.travel?.[mode] ?? 0} min={0} max={1_000_000} step="any" onCommit={n => m.apply(setTravel(draft, mode, n > 0 ? n : null))} />
                <span className="mapHint">{draft.travel?.[mode] ? draft.unit : speedsOf(draft)[mode] !== null ? `about ${speedsOf(draft)[mode]} ${draft.unit}` : draft.unit}</span>
              </span>
            </Field>
          )
        })}
        {levelDef(draft.level).drawn === 'biomes' && (
          <Field label={`Height range (${heightUnit(draft.units)})`} short>
            <span className="mapRow">
              <CommitNumber
                label={`The height drawn lightest (the same depth darkest), in ${heightUnit(draft.units) === 'm' ? 'metres' : 'feet'}`}
                value={draft.heightRange ?? Math.round(heightRangeOf(draft.level, draft.units))} min={1} max={MAP_MAX_HEIGHT_RANGE} step={heightUnit(draft.units) === 'm' ? 100 : 500}
                onCommit={n => m.apply(setHeightRange(draft, n))}
              />
              <button type="button" className="mapIconBtn" aria-label="Use the height range of the level" title="Use the height range of the level" disabled={!draft.heightRange} onClick={() => m.apply(setHeightRange(draft, null))}><RestoreIcon size={16} /></button>
            </span>
          </Field>
        )}
        <div className="mapChecks" role="group" aria-label="Drawn over the map">
          {([['scaleBar', 'Scale bar'], ['compass', 'Compass'], ['legend', 'Legend']] as const).map(([field, label]) => (
            <label key={field} className="mapCheck"><input type="checkbox" checked={draft[field]} onChange={e => m.apply(setOverlay(draft, field, e.target.checked))} />{label}</label>
          ))}
          {levelDef(draft.level).drawn === 'biomes' && ([['contours', 'Contour lines'], ['relief', 'Relief']] as const).map(([field, label]) => (
            <label key={field} className="mapCheck"><input type="checkbox" checked={Boolean(draft[field])} onChange={e => m.apply(setOverlay(draft, field, e.target.checked))} />{label}</label>
          ))}
        </div>
        <p className="mapHint">The map covers {roundNice(draft.width * draft.cellSize)} × {roundNice(draft.height * draft.cellSize)} {draft.unit}. The grid shows the scale; a new size keeps every shape where it is.</p>
      </div>
    </section>
  )
}
