import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { MapDoc, MapOpening, MapOpeningState, MapShape } from '../../../../api/types'
import { FitIcon, ZoomInIcon, ZoomOutIcon } from '../../../icons'
import type { BiomeIndex } from './mapBiomes'
import { drawMap } from './mapRender'
import type { Inherited } from './mapInherit'
import { boundsOf, flatten, hitShape, meets } from './mapShapes'
import { fitView, panBy, zoomAt, type MapView } from './mapView'
import { OPENING_KINDS } from './mapOpenings'
import { OPENING_STATES, joinsWords, placedOpenings, roomsBeside, type PlacedOpening } from './mapWalls'
import { WAYS, wayOf } from './mapWays'
import { PACE_NAMES, isRiver, nearRiver, paceAt, riverOf, speedShown } from './mapRivers'
import { CROSSING_NAMES, crossingsOf, isRoad, type Crossing } from './mapRoads'
import { heightAt, heightsOf, mapHeightRange } from './mapHeights'
import { withGround } from './mapInherit'
import { isSpot, spotAt } from './mapContours'
import { formatHeight } from './mapUnits'
import './maps.scss'

// A place on the map being read (ST4): its outline here, its colour, whether a scene is set there, and the outlines of the places inside it (in this
// map's cells), drawn faint and fully while it is pointed at.
export interface ViewerPlace {
  id: string
  title: string
  shape: MapShape
  hue: string
  scenes: number
  inner: Array<Array<[number, number]>>
  // A place beside this one, on the map above (ST5): drawn faint outside the outline, opened like the places in it.
  neighbour?: boolean
}

const FALLBACK_SIZE = { width: 800, height: 520 }
// How far the pointer moves before a press is a drag (the map pans) and not a click.
const DRAG_PX = 4
const POPUP_W = 260

// The map read, not changed (Scrollable mode, ST4): the wheel zooms, a drag pans, pointing at a place shows its popup beside it, a click opens it and a
// right-click opens its details (on the map itself, the map's own). Shapes that are not places are quiet.
export function MapViewer({ doc, biomes, places, popup, onOpen, onMenu, inherited = null, onOpenMap, mapTitle, ghost = null, below = null, water = false, heights = false, openingState }: {
  doc: MapDoc
  biomes: BiomeIndex
  places: ViewerPlace[]
  // What the map takes from the map it is inside (ST5).
  inherited?: Inherited | null
  // What a place's popup says (none: no popup).
  popup?: (place: ViewerPlace) => ReactNode
  onOpen: (id: string) => void
  // A right-click: on a place, its id; on the map, null.
  onMenu: (id: string | null) => void
  // ST6: a door, a gate or a stair that opens another map was clicked; and what a map is called.
  onOpenMap?: (mapId: string) => void
  mapTitle?: (mapId: string) => string
  // ST6: the map above as a faint guide (on the map below it), and the tunnels of the map below (on a map of land).
  ghost?: MapShape[] | null
  below?: MapShape[] | null
  // ST7: the Water view (arrows along the rivers, the lakes' levels).
  water?: boolean
  // ST8: the Heights view (the contours and spot heights with their heights).
  heights?: boolean
  // ST10: each door, window or arch as it is at the moment the map is shown at.
  openingState?: (o: MapOpening) => MapOpeningState
}) {
  const box = useRef<HTMLDivElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const probe = useRef<HTMLSpanElement | null>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const [view, setView] = useState<MapView>({ zoom: 1, x: 16, y: 16 })
  const [hover, setHover] = useState<string | null>(null)
  // ST6: the door, window or arch pointed at (it says what rooms it joins), or the stairs, hatch or entrance (where they lead).
  const [door, setDoor] = useState<PlacedOpening | null>(null)
  const [way, setWay] = useState<MapShape | null>(null)
  // ST7: the river pointed at, and where along it: its name and its pace there.
  const [river, setRiver] = useState<{ shape: MapShape; f: number; x: number; y: number } | null>(null)
  const [crossing, setCrossing] = useState<Crossing | null>(null)
  // ST8: the point of the land pointed at (in cells), for its height; the spot height pointed at.
  const [landAt, setLandAt] = useState<{ x: number; y: number } | null>(null)
  const [spot, setSpot] = useState<MapShape | null>(null)
  const [dragging, setDragging] = useState(false)
  const viewRef = useRef(view)
  viewRef.current = view
  const press = useRef<{ x: number; y: number; view: MapView; moved: boolean; id: number } | null>(null)
  const leaving = useRef<number>(0)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      const next = r.width > 0 && r.height > 0 ? { width: Math.round(r.width), height: Math.round(r.height) } : FALLBACK_SIZE
      setSize(prev => (prev && prev.width === next.width && prev.height === next.height ? prev : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The map is fitted in view when it opens, and stays fitted while the pane settles until it is zoomed or moved by hand.
  const byHand = useRef(false)
  const fit = useCallback(() => { if (size) setView(fitView(doc.width, doc.height, size.width, size.height)) }, [size, doc.width, doc.height])
  const fitted = useRef('')
  useEffect(() => {
    if (!size) return
    const key = `${doc.id}:${doc.width}x${doc.height}`
    if (fitted.current !== key) { fitted.current = key; byHand.current = false; fit() } else if (!byHand.current) fit()
  }, [doc.id, doc.width, doc.height, size, fit])

  // The places pointed at first are the smallest (a town inside a region is found before the region).
  const byArea = useMemo(() => [...places].sort((a, b) => area(boundsOf(a.shape)) - area(boundsOf(b.shape))), [places])
  const placeAt = (px: number, py: number): ViewerPlace | null => {
    const v = viewRef.current
    const x = (px - v.x) / v.zoom, y = (py - v.y) / v.zoom
    return byArea.find(p => hitShape(p.shape, x, y, 4 / v.zoom)) ?? null
  }

  // ST6: the doors, windows and arches of the map, found before the places (they are small, and in their walls).
  const openings = useMemo(() => placedOpenings(doc.shapes), [doc.shapes])
  const openingAt = (px: number, py: number): PlacedOpening | null => {
    const v = viewRef.current
    const x = (px - v.x) / v.zoom, y = (py - v.y) / v.zoom
    let best: PlacedOpening | null = null, bestD = Infinity
    for (const o of openings) {
      const d = Math.hypot(x - o.x, y - o.y)
      if (d <= Math.max(o.opening.width / 2, o.thickness / 2) + 4 / v.zoom && d < bestD) { best = o; bestD = d }
    }
    return best
  }
  // ST6: stairs, hatches and entrances, found after doors and before places.
  const ways = useMemo(() => [...doc.shapes, ...(below ?? []).filter(s => wayOf(s) === 'entrance')].filter(s => wayOf(s)), [doc.shapes, below])
  const wayAt = (px: number, py: number): MapShape | null => {
    const v = viewRef.current
    const x = (px - v.x) / v.zoom, y = (py - v.y) / v.zoom
    return ways.find(s => hitShape(s, x, y, 2 / v.zoom)) ?? null
  }

  // ST7: the rivers (its own and those it takes from above), found after ways and before places, where the pointer is on the water.
  const rivers = useMemo(() => [...doc.shapes.filter(s => isRiver(s)), ...(inherited?.lines.filter(s => isRiver(s)) ?? [])], [doc.shapes, inherited])
  const riverAt = (px: number, py: number): { shape: MapShape; f: number; x: number; y: number } | null => {
    const v = viewRef.current
    const x = (px - v.x) / v.zoom, y = (py - v.y) / v.zoom
    let best: { shape: MapShape; f: number; x: number; y: number; dist: number } | null = null
    for (const s of rivers) {
      const n = nearRiver(s, x, y)
      if (n && n.dist <= Math.max(riverOf(s).source, riverOf(s).mouth) / 2 + 3 / v.zoom && (!best || n.dist < best.dist)) best = { shape: s, f: n.f, x, y, dist: n.dist }
    }
    return best
  }

  // ST7: where the roads cross the rivers, found before the rivers themselves.
  const crossings = useMemo(() => crossingsOf(doc.shapes.filter(s => isRoad(s)), rivers, doc.shapes), [doc.shapes, rivers])
  const crossingAt = (px: number, py: number): Crossing | null => {
    const v = viewRef.current
    const x = (px - v.x) / v.zoom, y = (py - v.y) / v.zoom
    return crossings.find(c => Math.hypot(x - c.x, y - c.y) <= Math.max(c.width / 2, c.road.width) + 4 / v.zoom) ?? null
  }

  // ST8: the spot heights (its own and, in the Heights view, those from above), found first; the height of the land where the pointer is.
  const spots = useMemo(() => [...doc.shapes.filter(s => isSpot(s)), ...(heights ? inherited?.ground.filter(s => isSpot(s)) ?? [] : [])], [doc.shapes, inherited, heights])
  const spotNear = (px: number, py: number): MapShape | null => {
    const v = viewRef.current
    const x = (px - v.x) / v.zoom, y = (py - v.y) / v.zoom
    return spots.find(s => Math.hypot(spotAt(s).x - x, spotAt(s).y - y) <= 7 / v.zoom) ?? null
  }
  const hasHeights = mapHeightRange(doc) > 0

  // Draw: the map as it is, then each place's outline in its colour (stronger where a scene is set), the places inside it faint.
  const frame = useRef(0)
  const latest = useRef({ doc, biomes, places, hover, size, inherited, ghost, below, water, heights, openingState })
  latest.current = { doc, biomes, places, hover, size, inherited, ghost, below, water, heights, openingState }
  const draw = useCallback(() => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      const el = canvas.current
      const { doc, biomes, places, hover, size, inherited, ghost, below, water, heights, openingState } = latest.current
      const ctx = el?.getContext('2d')
      if (!el || !ctx || !size) return
      const dpr = window.devicePixelRatio || 1
      const v = viewRef.current
      const ink = box.current ? getComputedStyle(box.current).color : '#000000'
      drawMap(ctx, {
        width: size.width, height: size.height, dpr, view: v, draft: doc, biomes, showGrid: false, ink, selected: null, selectedNode: null,
        pending: null, measure: null, legend: null, inherited, ghost, below, water, heights: heights && mapHeightRange(doc) > 0, openingState,
      })
      // A place's colour is CSS of the theme (its variables), read as the page draws it.
      const colours = new Map<string, string>()
      const colourOf = (css: string): string => {
        let c = colours.get(css)
        if (c === undefined) {
          const el = probe.current
          if (el) { el.style.color = ''; el.style.color = css }
          c = el ? getComputedStyle(el).color || ink : ink
          colours.set(css, c)
        }
        return c
      }
      ctx.save()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const shown = { x0: -v.x / v.zoom, y0: -v.y / v.zoom, x1: (size.width - v.x) / v.zoom, y1: (size.height - v.y) / v.zoom }
      for (const p of places) {
        if (!meets(boundsOf(p.shape), shown)) continue
        const on = p.id === hover
        const ring = flatten(p.shape).map(s => [v.x + s.x * v.zoom, v.y + s.y * v.zoom] as [number, number])
        trace(ctx, ring, p.shape.type !== 'line')
        const hue = colourOf(p.hue)
        if (on) { ctx.globalAlpha = 0.14; ctx.fillStyle = hue; ctx.fill() }
        ctx.globalAlpha = p.neighbour && !on ? 0.5 : 1
        ctx.strokeStyle = hue
        ctx.lineWidth = (p.scenes > 0 ? 2.5 : 1.25) + (on ? 1 : 0)
        ctx.setLineDash(p.scenes > 0 ? [] : [6, 4])
        ctx.stroke()
        ctx.setLineDash([])
        ctx.globalAlpha = on ? 0.9 : 0.3
        ctx.lineWidth = 1
        for (const inner of p.inner) { trace(ctx, inner.map(([x, y]) => [v.x + x * v.zoom, v.y + y * v.zoom] as [number, number]), true); ctx.stroke() }
      }
      ctx.restore()
    })
  }, [])
  useEffect(() => { draw() }, [draw, size, view, doc, biomes, places, hover, inherited, ghost, below, water, heights, openingState])
  useEffect(() => () => { if (frame.current) { cancelAnimationFrame(frame.current); frame.current = 0 } }, [])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      byHand.current = true
      setView(v => zoomAt(v, e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current?.getBoundingClientRect()
    return { px: e.clientX - (r?.left ?? 0), py: e.clientY - (r?.top ?? 0) }
  }
  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0) return
    const { px, py } = local(e)
    press.current = { x: px, y: py, view: viewRef.current, moved: false, id: e.pointerId }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const { px, py } = local(e)
    const p = press.current
    if (p) {
      if (!p.moved && Math.hypot(px - p.x, py - p.y) < DRAG_PX) return
      if (!p.moved) setDragging(true)
      p.moved = true
      byHand.current = true
      if (size) setView(panBy(p.view, px - p.x, py - p.y, doc.width, doc.height, size.width, size.height))
      return
    }
    window.clearTimeout(leaving.current)
    if (hasHeights) {
      const v = viewRef.current
      const x = (px - v.x) / v.zoom, y = (py - v.y) / v.zoom
      setLandAt(x >= 0 && y >= 0 && x <= doc.width && y <= doc.height ? { x, y } : null)
      const sp = spotNear(px, py)
      setSpot(prev => (prev?.id === sp?.id ? prev : sp))
    }
    const d = openingAt(px, py)
    setDoor(prev => (prev?.opening.id === d?.opening.id && prev?.shapeId === d?.shapeId ? prev : d))
    const w = d ? null : wayAt(px, py)
    setWay(w)
    const c = d || w ? null : crossingAt(px, py)
    setCrossing(prev => (prev && c && prev.road.id === c.road.id && prev.river.id === c.river.id && prev.n === c.n ? prev : c))
    const r = d || w || c ? null : riverAt(px, py)
    setRiver(prev => (prev?.shape.id === r?.shape.id && prev && r && Math.abs(prev.f - r.f) < 0.02 ? prev : r))
    setHover(d || w ? null : placeAt(px, py)?.id ?? null)
  }
  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = press.current
    press.current = null
    setDragging(false)
    if (!p || p.moved) return
    const { px, py } = local(e)
    const d = openingAt(px, py)
    if (d?.opening.mapId && onOpenMap) { onOpenMap(d.opening.mapId); return }
    const w = d ? null : wayAt(px, py)
    if (w?.mapIds?.length && onOpenMap) { onOpenMap(w.mapIds[0]); return }
    const hit = placeAt(px, py)
    if (hit) onOpen(hit.id)
  }
  // The popup stays while the pointer goes over to it (to pin it).
  function onPointerLeave() {
    if (press.current) return
    setDoor(null)
    setWay(null)
    setRiver(null)
    setCrossing(null)
    setLandAt(null)
    setSpot(null)
    leaving.current = window.setTimeout(() => setHover(null), 250)
  }
  function onContextMenu(e: React.MouseEvent<HTMLCanvasElement>) {
    e.preventDefault()
    const { px, py } = local(e)
    onMenu(placeAt(px, py)?.id ?? null)
  }
  function zoomBy(factor: number) {
    if (!size) return
    byHand.current = true
    setView(v => zoomAt(v, factor, size.width / 2, size.height / 2))
  }
  function onKeyDown(e: React.KeyboardEvent) {
    const step = 48
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    if (moves[e.key] && size) {
      e.preventDefault()
      byHand.current = true
      setView(v => panBy(v, moves[e.key][0], moves[e.key][1], doc.width, doc.height, size.width, size.height))
    } else if (e.key === '+' || e.key === '=') zoomBy(1.5)
    else if (e.key === '-') zoomBy(1 / 1.5)
    else if (e.key === '0') { byHand.current = false; fit() }
  }

  const pointed = hover ? places.find(p => p.id === hover) ?? null : null
  const shown = pointed && popup ? popup(pointed) : null
  let at: { left: number; top: number } | null = null
  if (pointed && size) {
    const b = boundsOf(pointed.shape)
    const x0 = view.x + b.x0 * view.zoom, x1 = view.x + b.x1 * view.zoom, y0 = view.y + b.y0 * view.zoom
    const right = x1 + 12
    const left = right + POPUP_W <= size.width - 8 ? right : Math.max(8, x0 - 12 - POPUP_W)
    at = { left, top: Math.max(8, Math.min(y0, size.height - 240)) }
  }

  // ST6: what the door pointed at is: its kind, the rooms it joins, how it is, and the map it opens.
  const doorSays = door ? [
    `${OPENING_KINDS.find(k => k.id === door.opening.kind)?.name ?? 'Opening'} between ${joinsWords(roomsBeside(doc.shapes, door))}`,
    (door.opening.state ?? 'closed') !== 'closed' ? OPENING_STATES.find(x => x.id === door.opening.state)?.name.toLowerCase() : null,
    door.opening.mapId ? `opens ${mapTitle?.(door.opening.mapId) ?? 'another map'}` : null,
  ].filter(Boolean).join(', ') : ''
  const wayName = way ? WAYS.find(x => x.id === wayOf(way))?.name ?? 'Way' : ''
  const waySays = way ? (way.mapIds?.length ? `${wayName} to ${mapTitle?.(way.mapIds[0]) ?? 'another map'}` : `${wayName}, leading nowhere yet`) : ''
  const wayBox = way ? boundsOf(way) : null
  // ST7: what the river pointed at is: its name, and its pace and speed there.
  const stretch = river ? paceAt(riverOf(river.shape), river.f) : null
  const riverSays = river ? [
    river.shape.name || 'A river',
    stretch ? `${PACE_NAMES[stretch.pace].toLowerCase()} here` : null,
    stretch?.speed ? `${speedShown(stretch.speed, doc.units === 'imperial')} ${doc.units === 'imperial' ? 'mph' : 'km/h'}` : null,
  ].filter(Boolean).join(', ') : ''
  // ST7: what is at the crossing pointed at, of which river, on which road.
  const crossingSays = crossing
    ? `${crossing.kind === 'none' ? 'No crossing' : CROSSING_NAMES[crossing.kind]} over ${crossing.river.name || 'a river'}${crossing.road.name ? `, on ${crossing.road.name}` : ''}`
    : ''
  const crossingAtPx = crossing && !door && !way ? { left: Math.max(8, view.x + crossing.x * view.zoom + 12), top: Math.max(8, view.y + crossing.y * view.zoom + 12) } : null
  const riverAtPx = river && !door && !way ? { left: Math.max(8, view.x + river.x * view.zoom + 12), top: Math.max(8, view.y + river.y * view.zoom + 12) } : null
  const doorAt = door ? { left: Math.max(8, view.x + door.x * view.zoom + 12), top: Math.max(8, view.y + door.y * view.zoom + 12) }
    : wayBox ? { left: Math.max(8, view.x + wayBox.x1 * view.zoom + 8), top: Math.max(8, view.y + wayBox.y0 * view.zoom) } : null

  // ST8: the height of the land pointed at (at the foot of the map), and what a spot height pointed at says.
  const grid = hasHeights && landAt ? heightsOf(withGround(doc, inherited), biomes) : null
  const heightSays = grid && landAt ? `Height ${formatHeight(heightAt(grid, landAt.x, landAt.y), doc.units)}` : ''
  const spotSays = spot?.contour ? `${spot.name || 'Spot height'}, ${formatHeight(spot.contour.height, doc.units)}` : ''
  const spotAtPx = spot ? { left: Math.max(8, view.x + spotAt(spot).x * view.zoom + 12), top: Math.max(8, view.y + spotAt(spot).y * view.zoom + 12) } : null

  // The places on it, and those beside it (ST5: on the map above, round this one).
  const onIt = places.filter(p => !p.neighbour).length
  return (
    <div className="mapBox mapViewer" ref={box}>
      <canvas
        ref={canvas} className="mapCanvas" role="img" tabIndex={0}
        aria-label={`${doc.title}, a map ${doc.width} by ${doc.height} squares${onIt ? `, with ${onIt} place${onIt === 1 ? '' : 's'} on it` : ''}${places.length > onIt ? `, ${places.length - onIt} beside it` : ''}`}
        width={size ? Math.round(size.width * (window.devicePixelRatio || 1)) : undefined}
        height={size ? Math.round(size.height * (window.devicePixelRatio || 1)) : undefined}
        style={{ width: size?.width, height: size?.height, cursor: dragging ? 'grabbing' : hover || door?.opening.mapId || way?.mapIds?.length ? 'pointer' : 'grab' }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { press.current = null; setDragging(false) }}
        onPointerLeave={onPointerLeave} onContextMenu={onContextMenu} onKeyDown={onKeyDown}
      />
      <span ref={probe} className="mapProbe" aria-hidden="true" />
      {(door || way) && doorAt && <p className="mapDoorTip" role="status" style={doorAt}>{door ? doorSays : waySays}</p>}
      {!hover && crossingAtPx && <p className="mapDoorTip" role="status" style={crossingAtPx}>{crossingSays}</p>}
      {!hover && !crossing && riverAtPx && <p className="mapDoorTip" role="status" style={riverAtPx}>{riverSays}</p>}
      {!door && !way && spotAtPx && <p className="mapDoorTip" role="status" style={spotAtPx}>{spotSays}</p>}
      {heightSays && <p className="mapHeightTip" aria-live="off">{heightSays}</p>}
      {shown && at && (
        <div
          className="mapPop" style={{ left: at.left, top: at.top, width: POPUP_W }}
          onPointerEnter={() => window.clearTimeout(leaving.current)} onPointerLeave={() => setHover(null)}
        >{shown}</div>
      )}
      <div className="mapZoom" role="group" aria-label="View">
        <button type="button" className="mapIconBtn" aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(1.5)}><ZoomInIcon size={18} /></button>
        <button type="button" className="mapIconBtn" aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(1 / 1.5)}><ZoomOutIcon size={18} /></button>
        <button type="button" className="mapIconBtn" aria-label="Fit the map in view" title="Fit the map in view" onClick={() => { byHand.current = false; fit() }}><FitIcon size={18} /></button>
      </div>
    </div>
  )
}

const area = (b: { x0: number; y0: number; x1: number; y1: number }) => (b.x1 - b.x0) * (b.y1 - b.y0)

function trace(ctx: CanvasRenderingContext2D, ring: Array<[number, number]>, closed: boolean) {
  ctx.beginPath()
  ring.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  if (closed) ctx.closePath()
}
