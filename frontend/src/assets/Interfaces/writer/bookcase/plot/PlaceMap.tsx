import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { MapDoc, MapOpening, OutlineNode, PlotNode } from '../../../../../api/types'
import { accentColorCss } from '../../../../../theme/bookColors'
import { CloseIcon, ExpandIcon, HeightsIcon, InfoIcon, PencilIcon, PinIcon, ScrollIcon, ShrinkIcon, WaterIcon } from '../../../../icons'
import { useBiomes } from '../../maps/mapBiomes'
import { levelName } from '../../maps/mapLevels'
import { drawMap } from '../../maps/mapRender'
import { fitView } from '../../maps/mapView'
import { MapViewer, type ViewerPlace } from '../../maps/MapViewer'
import { cachedMap, outlineRing, placeFrame, useInherited, useMapList, useOutlines, useStackShapes, type OutlinesView } from '../../maps/placeOutlines'
import { floorName, floorsOf, hasUnderground } from '../../maps/mapFloors'
import { ELEMENT_LABEL } from '../../plotElements'
import { fieldGroups, isScrapField, textOf, valuesIn } from '../../plotFields'
import { WorldConsole } from '../../plotParts'
import { nodeLabel } from '../../plotTree'
import { storyPoints } from '../../characters/story'
import { itemsAtPlace } from '../../items/itemModel'
import { useItemStore } from '../../items/itemStore'
import { placeLevelName, settingPlaces, shownPlaceHue } from '../../settingLevels'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useStoredState } from '../../storage'
import { glanceSay, placesIn, setHere } from './placeGlance'
import { TimeBar, type SceneHere } from '../../maps/TimeBar'
import { draftAt } from '../../maps/mapHistory'
import type { MapDraft } from '../../maps/mapModel'
import { openingStateAt } from '../../maps/mapWalls'
import { pointSpot } from '../../storyTime'

export type MapMode = 'scroll' | 'edit'

// A place's map (or the Setting element's), filling the node pane (ST4). It always opens to be read (Scrollable): pointing at a place shows its popup,
// which can be pinned; a click opens the place (the tree follows), a right-click opens its details in a drawer over the map. Editable mode is the map
// editor (today's, until ST4b brings the shape tools). Go wide folds the tree to a strip.
export default function PlaceMap({ w, node, wide, onWide, onPick, renderEdit }: {
  w: WriterWorkspace
  node: PlotNode
  wide: boolean
  onWide: (wide: boolean) => void
  onPick: (id: string, fresh?: boolean) => void
  // The node's details (NodePane's editor), for the drawer.
  renderEdit: (node: PlotNode) => ReactNode
}) {
  const projectId = w.activeProjectId
  const [mode, setMode] = useState<MapMode>('scroll')
  // Editable goes wide by itself (R0 FX4: the tree folds to a strip, the editor takes the room), and back as it was when the map is read again or
  // left. Going wide or back by the button is the writer's own choice and stays.
  const widened = useRef(false)
  const onWideRef = useRef(onWide)
  onWideRef.current = onWide
  const changeMode = (next: MapMode) => {
    if (next === 'edit' && !wide) { widened.current = true; onWide(true) }
    if (next === 'scroll' && widened.current) { widened.current = false; onWide(false) }
    setMode(next)
  }
  useEffect(() => () => { if (widened.current) onWideRef.current(false) }, [])
  // The place whose details are open in the drawer: by its id, or by its map's (a right-click in Editable, or a place just made there, which is in the
  // tree once the plot has been saved).
  const [drawer, setDrawer] = useState<{ place?: string; map?: string } | null>(null)
  const [pins, setPins] = useState<string[]>([])
  const biomes = useBiomes(projectId).index
  const byId = w.plotNodeById
  const placesKey = settingPlaces(w.plotNodes).map(n => `${n.id}:${n.mapId ?? ''}:${n.parentId ?? ''}`).join(',')
  const outlines = useOutlines(projectId, placesKey)
  const [doc, setDoc] = useState<MapDoc | null>(null)
  const [failed, setFailed] = useState(false)
  // The map read when the pane opens and each time Editable mode is left (what was changed there is on it).
  useEffect(() => {
    if (mode !== 'scroll' || !projectId || !node.mapId) return
    let live = true
    setFailed(false)
    cachedMap(projectId, node.mapId).then(d => { if (live) setDoc(d) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [projectId, node.mapId, mode, outlines])

  const set = useMemo(() => setHere(w.outlineNodes, byId), [w.outlineNodes, byId])
  const byMap = useMemo(() => new Map(settingPlaces(w.plotNodes).filter(n => n.mapId).map(n => [n.mapId!, n])), [w.plotNodes])
  // ST6: a building's floors and a map of land's underground, switched at the top left (the place's own map first, then the floors lowest first).
  const list = useMapList(projectId)
  const [floorId, setFloorId] = useState<string | null>(null)
  const [floorDoc, setFloorDoc] = useState<MapDoc | null>(null)
  useEffect(() => { setFloorId(null) }, [node.mapId])
  const own = list?.find(r => r.id === node.mapId) ?? null
  const land = own ? hasUnderground(own.level) : false
  // ST7: the Water view (kept for the writer, as in the map editor): arrows along the rivers, the lakes' levels.
  const [waterView, setWaterView] = useStoredState<boolean>('scriblr.writer.maps.water', false)
  // ST8: the Heights view (kept for the writer, as in the map editor): the contours and spot heights with their heights.
  const [heightsView, setHeightsView] = useStoredState<boolean>('scriblr.writer.maps.heights', false)
  const floors = useMemo(() => (list && node.mapId ? floorsOf(list, node.mapId) : []), [list, node.mapId])
  const floor = floorId ? floors.find(f => f.id === floorId) ?? null : null
  useEffect(() => {
    if (!projectId || !floor) { setFloorDoc(null); return }
    let live = true
    cachedMap(projectId, floor.id).then(d => { if (live) setFloorDoc(d) }, () => { if (live) setFloorDoc(null) })
    return () => { live = false }
  }, [projectId, floor, outlines])
  const shown = floor ? (floorDoc?.id === floor.id ? floorDoc : null) : doc
  const stack = useStackShapes(projectId, shown, list)
  // What the map takes from the map it is inside (ST5): the places beside it are on it too, faint outside its outline.
  const inherited = useInherited(projectId, floor ? null : doc)
  const places = useMemo<ViewerPlace[]>(() => {
    if (!doc || floor) return []
    const here = placesOn(doc, byMap, byId, set, outlines)
    const beside = (inherited?.siblings ?? []).flatMap(sib => {
      const place = byMap.get(sib.mapId)
      return place ? [{ id: place.id, title: nodeLabel(place), shape: sib.shape, hue: accentColorCss(shownPlaceHue(place, byId)), scenes: set.get(place.id)?.length ?? 0, inner: [], neighbour: true }] : []
    })
    return [...here, ...beside]
  }, [doc, floor, byMap, byId, set, outlines, inherited])
  const placeById = useMemo(() => new Map(places.map(p => [p.id, p])), [places])
  // The items kept at each place at the end of the story (an item's place is its outline on this map: "place:<map>/<shape>").
  const { items } = useItemStore(projectId)
  const points = useMemo(() => storyPoints(w.outlineNodes), [w.outlineNodes])
  // ST10: the moment the map is shown at: the chapter or scene chosen in the Outline when it has a time, else the start; the time bar moves it.
  const [at, setAt] = useState(() => (w.pickedId && !Number.isNaN(pointSpot(points, w.pickedId).t) ? w.pickedId : ''))
  const atShown = useMemo(() => (shown && at ? { ...shown, shapes: draftAt(shown as unknown as MapDraft, points, at).shapes } : shown), [shown, at, points])
  const openingState = useMemo(() => (at ? (o: MapOpening) => openingStateAt(o, points, at) : undefined), [at, points])
  const scenesHere = useMemo<SceneHere[]>(() => {
    if (!shown) return []
    const mapIds = new Set([shown.id, ...shown.shapes.flatMap(s => (s.outlineOf ? [s.outlineOf] : []))])
    const placeIds = new Set(settingPlaces(w.plotNodes).filter(n => n.mapId && mapIds.has(n.mapId)).map(n => n.id))
    return w.outlineNodes.filter(n => n.kind === 'scene' && (n.placeIds ?? []).some(id => placeIds.has(id))).map(n => ({ id: n.id, title: n.title.trim() || 'Untitled scene' }))
  }, [shown, w.plotNodes, w.outlineNodes])
  const kept = (p: ViewerPlace): string[] => (doc ? itemsAtPlace(items, points, `place:${doc.id}/${p.shape.id}`, at || null).map(h => h.item.name) : [])

  const title = node.kind === 'element' ? ELEMENT_LABEL.setting : nodeLabel(node)
  const level = node.kind === 'place' ? placeLevelName(node) : doc ? levelName(doc.level) : ''
  const shownDrawer = !drawer ? undefined : drawer.place ? byId.get(drawer.place) : drawer.map === node.mapId ? node : byMap.get(drawer.map ?? '')
  const openDrawer = (place: string | null) => setDrawer(place ? { place } : null)

  // ST6: a door, stairs, a hatch or an entrance opens the map it leads to: another place's, a floor of this one, or (a floor of another place) that place.
  const openMap = (mapId: string) => {
    const place = byMap.get(mapId)
    if (place && mapId !== node.mapId) { onPick(place.id); return }
    if (mapId === node.mapId) { setFloorId(null); return }
    if (floors.some(f => f.id === mapId)) { setFloorId(mapId); return }
    const row = list?.find(r => r.id === mapId)
    const owner = row?.parentId ? byMap.get(row.parentId) : undefined
    if (owner) onPick(owner.id)
  }
  const mapTitle = (mapId: string) => {
    if (mapId === node.mapId) return land ? 'the surface' : title
    const f = floors.find(x => x.id === mapId)
    if (f) return floorName(f.floor, land).replace(/^Underground$/, 'the underground')
    const place = byMap.get(mapId)
    return place ? nodeLabel(place) : list?.find(r => r.id === mapId)?.title ?? 'another map'
  }

  if (!node.mapId) return null
  const popup = (p: ViewerPlace, pinned: boolean) => (
    <PlacePopup
      w={w} place={byId.get(p.id)!} set={set.get(p.id) ?? []} kept={kept(p)} pinned={pinned}
      onPin={() => setPins(prev => (prev.includes(p.id) ? prev.filter(x => x !== p.id) : [...prev, p.id]))}
      onOpen={() => onPick(p.id)} onDetails={() => openDrawer(p.id)}
    />
  )
  return (
    <div className="bkMap">
      <div className="bkMapHead">
        <span className="bkGrow bkSoft">{level}{doc ? ` \u00b7 ${doc.width} \u00d7 ${doc.height} squares of ${doc.cellSize} ${doc.unit}` : ''}</span>
        <button type="button" className="bkIcon" aria-pressed={wide} aria-label={wide ? 'Show the tree beside the map' : 'Go wide: fold the tree to a strip'} title={wide ? 'Show the tree' : 'Go wide'} onClick={() => { widened.current = false; onWide(!wide) }}>
          {wide ? <ShrinkIcon size={16} /> : <ExpandIcon size={16} />}
        </button>
        {land && mode === 'scroll' && (
          <button type="button" className="bkIcon" aria-pressed={waterView} aria-label="Water view" title="The Water view: arrows show the way each river flows, and lakes show their level" onClick={() => setWaterView(v => !v)}><WaterIcon size={16} /></button>
        )}
        {land && mode === 'scroll' && (
          <button type="button" className="bkIcon" aria-pressed={heightsView} aria-label="Heights view" title="The Heights view: the contours and spot heights, with their heights" onClick={() => setHeightsView(v => !v)}><HeightsIcon size={16} /></button>
        )}
        <button type="button" className="bkIcon" aria-pressed={shownDrawer?.id === node.id} aria-label={`Details of ${title}`} title="Details" onClick={() => openDrawer(shownDrawer?.id === node.id ? null : node.id)}><InfoIcon size={16} /></button>
        <div className="bkSeg" role="group" aria-label="Read or change the map">
          <button type="button" aria-pressed={mode === 'scroll'} onClick={() => changeMode('scroll')}><ScrollIcon size={14} /> Scrollable</button>
          <button type="button" aria-pressed={mode === 'edit'} onClick={() => { setDrawer(null); changeMode('edit') }}><PencilIcon size={14} /> Editable</button>
        </div>
      </div>
      {mode === 'scroll' && shown && <TimeBar compact draft={shown} points={points} at={at} onAt={setAt} scenes={scenesHere} />}
      <div className={`bkMapBody${mode === 'edit' ? ' bkMapBody--edit' : ''}`}>
          {mode === 'edit' ? <div className="wrCharLineTiles bkWorldTools"><WorldConsole w={w} node={node} onPlaceDetails={map => setDrawer({ map })} /></div>
          : failed ? <p className="bkNote" role="alert">The map could not be opened.</p>
            : !shown || !atShown ? <p className="bkNote">Opening the map…</p>
            : (
              <MapViewer
                doc={atShown} openingState={openingState} biomes={biomes} places={places} inherited={inherited} ghost={stack.ghost} below={stack.below}
                popup={p => (pins.includes(p.id) ? null : popup(p, false))}
                onOpen={id => onPick(id)} onMenu={id => openDrawer(id ?? node.id)}
                onOpenMap={openMap} mapTitle={mapTitle} water={land && waterView} heights={land && heightsView}
              />
            )}
          {mode === 'scroll' && floors.length > 0 && (
            <div className="bkSeg bkMapFloors" role="group" aria-label={land ? 'Surface and underground' : 'Floors'}>
              <button type="button" aria-pressed={!floor} onClick={() => setFloorId(null)}>{land ? 'Surface' : title}</button>
              {floors.map(f => <button key={f.id} type="button" aria-pressed={floor?.id === f.id} onClick={() => setFloorId(f.id)}>{floorName(f.floor, land)}</button>)}
            </div>
          )}
          {mode === 'scroll' && pins.length > 0 && (
            <div className={`bkMapPins${floors.length > 0 ? ' bkMapPins--low' : ''}`} role="group" aria-label="Pinned places">
              {pins.map(id => placeById.get(id) && <div key={id} className="mapPop mapPop--pinned">{popup(placeById.get(id)!, true)}</div>)}
            </div>
          )}
          {shownDrawer && (
            <aside className="bkMapDrawer" aria-label={`Details of ${shownDrawer.kind === 'element' ? ELEMENT_LABEL.setting : nodeLabel(shownDrawer)}`}>
              <div className="bkMapDrawerHead">
                <div className="bkGrow"><span className="bkLab">{shownDrawer.kind === 'place' ? placeLevelName(shownDrawer) : 'Element'}</span><h4>{shownDrawer.kind === 'element' ? ELEMENT_LABEL.setting : nodeLabel(shownDrawer)}</h4></div>
                <button type="button" className="bkIcon" aria-label="Close the details" title="Close" onClick={() => setDrawer(null)}><CloseIcon size={16} /></button>
              </div>
              <div className="bkEdit">{renderEdit(shownDrawer)}</div>
            </aside>
          )}
      </div>
    </div>
  )
}

// The places on a map: each outline that opens a place's map, in the place's colour, with how much of the outline is set there and the places inside it
// (their outlines on its own map, brought onto this one).
export function placesOn(doc: MapDoc, byMap: Map<string, PlotNode>, byId: Map<string, PlotNode>, set: Map<string, OutlineNode[]>, outlines: OutlinesView): ViewerPlace[] {
  const out: ViewerPlace[] = []
  for (const shape of doc.shapes) {
    const place = shape.outlineOf ? byMap.get(shape.outlineOf) : undefined
    if (!place || shape.points.length < 2) continue
    const own = outlines.byMap.get(shape.outlineOf!)
    const inner: Array<Array<[number, number]>> = []
    if (own && own.outlines.length > 0) {
      // Where its map is pinned (ST5), else fitted into its outline.
      const f = own.frame ? { x0: own.frame.x, y0: own.frame.y, k: own.frame.scale } : placeFrame(shape, own.width, own.height)
      for (const o of own.outlines) inner.push(outlineRing(o).ring.map(([x, y]) => [f.x0 + x * f.k, f.y0 + y * f.k]))
    }
    out.push({ id: place.id, title: nodeLabel(place), shape, hue: accentColorCss(shownPlaceHue(place, byId)), scenes: set.get(place.id)?.length ?? 0, inner })
  }
  return out
}

// A place's popup: its level and name, a picture of its map, its description, keywords and values, the items kept there, where it is set, and buttons
// to pin it, open it and open its details.
function PlacePopup({ w, place, set, kept, pinned, onPin, onOpen, onDetails }: {
  w: WriterWorkspace
  place: PlotNode
  set: OutlineNode[]
  // The names of the items kept there.
  kept: string[]
  pinned: boolean
  onPin: () => void
  onOpen: () => void
  onDetails: () => void
}) {
  const byId = w.plotNodeById
  const label = nodeLabel(place)
  const inside = placesIn(w.plotChildrenByParentId, place.id).length
  const groups = fieldGroups(place, byId)
  const values = Object.values(groups).flat()
    .filter(f => !isScrapField(f.def))
    .map(f => ({ name: f.def.name, said: valuesIn(w.plotNodes, place.id, f.def.id).map(v => textOf(v, byId).title.trim()).filter(Boolean) }))
    .filter(f => f.said.length > 0)
    .slice(0, 4)
  return (
    <div className="bkPlacePop" role="dialog" aria-label={label}>
      <div className="bkPlacePopHead">
        <div className="bkGrow"><span className="bkLab">{placeLevelName(place)}</span><h5>{label}</h5></div>
        <button type="button" className="bkIcon" aria-pressed={pinned} aria-label={pinned ? `Unpin ${label}` : `Pin ${label}`} title={pinned ? 'Unpin' : 'Pin'} onClick={onPin}>{pinned ? <CloseIcon size={14} /> : <PinIcon size={14} />}</button>
      </div>
      {place.mapId && w.activeProjectId && <MapThumb projectId={w.activeProjectId} mapId={place.mapId} label={label} />}
      {place.body.trim() && <p className="bkPlacePopText">{place.body}</p>}
      {place.keywords.length > 0 && <div className="bkChips">{place.keywords.map(k => <span key={k} className="bkChip">{k}</span>)}</div>}
      {values.length > 0 && (
        <dl className="bkPlacePopFields">{values.map(v => <div key={v.name}><dt>{v.name}</dt><dd>{v.said.join(', ')}</dd></div>)}</dl>
      )}
      <p className="bkSoft">{glanceSay(inside, set.length) || 'Nothing inside it or set here yet.'}</p>
      {kept.length > 0 && <p className="bkPlacePopKept"><span className="bkLab">Kept here</span> {kept.slice(0, 4).join(', ')}{kept.length > 4 ? `, and ${kept.length - 4} more` : ''}</p>}
      {set.length > 0 && <ul className="bkPlacePopSet">{set.slice(0, 3).map(n => <li key={n.id}>{n.title.trim() || `Untitled ${n.kind}`}</li>)}{set.length > 3 && <li>and {set.length - 3} more</li>}</ul>}
      <div className="bkRow">
        <button type="button" className="bkBtn" onClick={onOpen}>Open its map</button>
        <button type="button" className="bkBtn" onClick={onDetails}><InfoIcon size={13} /> Details</button>
      </div>
    </div>
  )
}

// A picture of a place's map, fitted in the popup.
function MapThumb({ projectId, mapId, label }: { projectId: string; mapId: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const biomes = useBiomes(projectId).index
  const [doc, setDoc] = useState<MapDoc | null>(null)
  useEffect(() => {
    let live = true
    cachedMap(projectId, mapId).then(d => { if (live) setDoc(d) }, () => undefined)
    return () => { live = false }
  }, [projectId, mapId])
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!doc || !ctx) return
    const width = THUMB.width, height = THUMB.height, dpr = window.devicePixelRatio || 1
    const ink = getComputedStyle(canvas.current!).color
    drawMap(ctx, {
      width, height, dpr, view: fitView(doc.width, doc.height, width, height, 4), draft: doc, biomes, showGrid: false, ink, selected: null, selectedNode: null,
      pending: null, measure: null, legend: null,
    })
  }, [doc, biomes])
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return <canvas ref={canvas} className="bkPlacePopThumb" role="img" aria-label={`The map of ${label}`} width={THUMB.width * dpr} height={THUMB.height * dpr} style={{ width: THUMB.width, height: THUMB.height }} />
}
const THUMB = { width: 236, height: 110 }
