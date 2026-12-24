import { useCallback, useEffect, useRef, useState } from 'react'
import type { MapOpening, MapOpeningState, MapShape } from '../../../../api/types'
import { FitIcon, ZoomInIcon, ZoomOutIcon } from '../../../icons'
import { findItem, hitItem, legendEntries, movedItem, placeOf as placeOfItem, settled, showsPoints, snapPoint, withShape, type ItemRef } from './mapItems'
import { isBody, makeOrbit, middleOf } from './mapOrbits'
import { isRoom, isWall } from './mapOpenings'
import { wayOf } from './mapWays'
import { levelDef } from './mapLevels'
import type { MapDraft } from './mapModel'
import type { JourneyView } from './mapDrawJourneys'
import { drawMap } from './mapRender'
import { resolveBiome, type BiomeIndex } from './mapBiomes'
import { MIN_POINTS, hitShape, insertPoint, isClosed, movePoint, moveSegment, nearestOnShape, outVector, removePoint, setHandle, snapVertex, toggleSmooth, translateShape, type Pen, type Rect } from './mapShapes'
import { keptSymmetric } from './mapSymmetry'
import { BOX_HANDLES, BOX_PAD_PX, TURN_PX, boxOf, handleAt, heldToBox, resizeFrom, turnFrom, turnHandleAt, type BoxHandle } from './mapTransform'
import { followWelds, type PointRef } from './mapWelds'
import type { Inherited } from './mapInherit'
import { boxFrom } from './mapTemplates'
import { cellAt, fitView, measureText, panBy, pathLength, zoomAt, type MapView } from './mapView'
import { moveStop, stopNear } from './mapJourneys'

// Only a line is drawn point by point (M1): a biome area or a region is a shape placed with the Place a shape tool and reshaped by its points.
// The Plan a route tool (M4) draws a line too, from one place to another.
export type MapTool = 'select' | 'shape' | 'orbit' | 'opening' | 'label' | 'line' | 'route' | 'measure' | 'hand' | 'journey' | 'river' | 'lake' | 'contour' | 'spot'
type DrawTool = 'line' | 'contour'
// The tools that draw a line point by point (ST7: the River tool too, when a river is drawn by hand rather than run downhill; ST8: a contour, closed).
const drawsShape = (tool: MapTool, riverByHand = false): boolean => tool === 'line' || tool === 'route' || tool === 'contour' || (tool === 'river' && riverByHand)

export interface MapCanvasProps {
  draft: MapDraft
  // The biomes the map is drawn with, and the one a new biome area is made in.
  biomes: BiomeIndex
  biome: string
  tool: MapTool
  showGrid: boolean
  // What a new line is drawn with (the line tool's pen).
  pen: Pen
  // The chosen label or shape (the Select tool picks one, and moves it).
  selected: ItemRef | null
  onSelect: (ref: ItemRef | null) => void
  // Put a label at a point (in cells); false when there is no layer to put it on (hidden or locked).
  onPlace: (kind: 'label', x: number, y: number) => boolean
  // The Place a shape tool: a box was dragged (in cells; `square` while Shift is held), or (box null) a click at a point; false when nothing can be put there.
  onPlaceShape?: (box: Rect | null, at: [number, number], square: boolean) => boolean
  // What a box would place, drawn while it is dragged.
  previewShape?: (box: Rect, square: boolean) => MapShape | null
  // The opening tool: a click at a point (in cells) puts a door, a window or an arch in the wall there.
  onPlaceOpening?: (x: number, y: number) => void
  // The orbit tool: an orbit was drawn round a centre (a body's middle when it was pressed on one), with a radius in cells; false when it cannot be.
  onPlaceOrbit?: (cx: number, cy: number, radius: number) => boolean
  // Picking a shape for something (combining the chosen shape with another): a click hands over what is under it (null: Esc, nothing picked).
  picking?: boolean
  onPick?: (ref: ItemRef | null) => void
  // A line, region or biome area was drawn (its points, in cells); false when there is no layer to put it on.
  onFinishShape: (type: DrawTool, points: Array<[number, number]>) => boolean
  // A drag of an item is shown as it goes (a draft with the item moved) and is handed over, before and after, when it ends: one undo step.
  onPreview: (next: MapDraft) => void
  onCommitMove: (before: MapDraft, after: MapDraft) => void
  // A shape was changed in one step (a point put in, taken away or made smooth).
  onChangeShape: (shape: MapShape) => void
  // Delete or Backspace on the chosen item.
  onDelete: () => void
  // A double-click on a place that opens maps: the first of them is opened.
  onOpenPlace: (mapId: string) => void
  // What the Measure tool says of the path so far (null when it has none).
  onMeasure: (text: string | null) => void
  // The cell under the pointer (null off the map), and the point it is at (in cells), for the status line.
  onHover: (cell: [number, number] | null, at?: [number, number]) => void
  // A try to draw or place where nothing can be put (the layer is hidden or locked).
  onBlocked: () => void
  // The journeys to draw, and a click of the Journey tool: a stop at a cell centre of the chosen journey (false when there is no journey chosen).
  journeys?: JourneyView
  // How many items are kept at each place (a shape id and a number), drawn as a badge on it.
  itemCounts?: Map<string, number>
  onAddStop?: (x: number, y: number) => boolean
  // The Nations view: the land neutral and the political areas filled in their own colours.
  nations?: boolean
  // Points go to the grid (corners and cell middles; whole cells for a resize) unless Alt is held; off, where they are put (ST4b, Snap to grid).
  snap?: boolean
  // Welding (ST4b): the next click near a point of any shape hands that point over (null: Esc).
  welding?: boolean
  onWeld?: (to: PointRef | null) => void
  // The chosen point of the chosen shape, told whenever it changes (null: none).
  onNode?: (i: number | null) => void
  // A right-click, not a drag, on a shape (its id) or on the map (null), at a place on the page (ST4b).
  onShapeMenu?: (shapeId: string | null, at: { clientX: number; clientY: number }) => void
  // What the map takes from the map it is inside (ST5), and whether its outline is drawn as its edge (not while it is edited as a shape here).
  inherited?: Inherited | null
  outlineEdge?: boolean
  // What a right-click can find of what is taken (lines, the places beside it, its outline), after the map's own shapes.
  taken?: MapShape[]
  // A shape held to another box than the map (ST5: a place's outline, unlocked, is held to the map above, which reaches past this map).
  free?: { id: string; box: Rect } | null
  // ST6: how each door, window or arch is at the point of the story shown; the map above as a faint guide (on the map below it) and the tunnels of the
  // map below (on a map of land).
  openingState?: (o: MapOpening) => MapOpeningState
  ghost?: MapShape[] | null
  below?: MapShape[] | null
  // ST7: the River tool draws point by point (no heights, or Runs downhill off); else a click of the River or Lake tool hands over the point (cells).
  riverByHand?: boolean
  onWaterClick?: (tool: 'river' | 'lake', x: number, y: number) => void
  // The Water view: arrows along the rivers, the lakes' levels.
  water?: boolean
  // ST8: the contours and spot heights shown (and picked); a click of the Spot height tool hands over the point (cells); the Measure tool's path as it is
  // (with the pointer's point), for the height profile.
  heights?: boolean
  onSpot?: (x: number, y: number) => void
  onMeasurePath?: (points: Array<[number, number]>) => void
}

const FALLBACK_SIZE = { width: 800, height: 520 }
// The orbit being drawn: round its centre, out to the pointer (none until it is a quarter cell wide).
const orbitPreview = (from: [number, number], to: [number, number]): MapShape | null => {
  const r = Math.hypot(to[0] - from[0], to[1] - from[1])
  return r < 0.25 ? null : makeOrbit('preview', '', from[0], from[1], r)
}
// How close, in pixels, the pointer has to be to a point or a handle of the chosen shape to take it.
const GRAB_PX = 9

type Drag =
  | { kind: 'pan'; x: number; y: number }
  | { kind: 'move'; ref: ItemRef; before: MapDraft; current: MapDraft; dx: number; dy: number }
  | { kind: 'shape'; id: string; before: MapDraft; current: MapDraft; fx: number; fy: number }
  | { kind: 'node'; id: string; i: number; before: MapDraft; current: MapDraft }
  | { kind: 'handle'; id: string; i: number; sign: 1 | -1; before: MapDraft; current: MapDraft }
  | { kind: 'stop'; journeyId: string; stopId: string; before: MapDraft; current: MapDraft }
  | { kind: 'box'; from: [number, number] }
  // ST4b: the chosen shape's box (a handle to resize, the one above to turn), a piece of its outline, and the right button (a click or, moved, a pan).
  | { kind: 'resize'; id: string; h: BoxHandle; s0: MapShape; b0: Rect; off: [number, number]; before: MapDraft; current: MapDraft }
  | { kind: 'turn'; id: string; s0: MapShape; b0: Rect; start: [number, number]; before: MapDraft; current: MapDraft }
  | { kind: 'segment'; id: string; seg: number; fx: number; fy: number; before: MapDraft; current: MapDraft }
  | { kind: 'right'; x: number; y: number; cx: number; cy: number; moved: boolean }
  | null

const clampTo = (draft: Pick<MapDraft, 'width' | 'height'>, x: number, y: number): [number, number] => [Math.min(draft.width, Math.max(0, x)), Math.min(draft.height, Math.max(0, y))]
const clampIn = (box: Rect, x: number, y: number): [number, number] => [Math.min(box.x1, Math.max(box.x0, x)), Math.min(box.y1, Math.max(box.y0, y))]

// The map as a canvas: place shapes (biome areas, regions, markers) and draw lines, stamp symbols and place text with the pointer, pick and move things with the Select tool (a chosen
// shape shows its points and handles to drag; double-click a point to curve or straighten it, a line to put a point in; double-click a place to open its
// map), wheel to zoom at the pointer, drag with the Hand tool (or the middle or right button) to pan. The Measure tool adds up the pieces of a path (and says
// how long it takes at the map's day's travel). Arrow keys move the chosen item (or point) by a cell, Delete removes it, Escape lets go of it.
export default function MapCanvas(p: MapCanvasProps) {
  const { draft } = p
  const box = useRef<HTMLDivElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const [view, setView] = useState<MapView>({ zoom: 8, x: 16, y: 16 })
  const viewRef = useRef(view)
  viewRef.current = view
  const [hover, setHover] = useState<[number, number] | null>(null)
  // The chosen point of the chosen shape, and the line or region that is being drawn (its clicked points and where the pointer is).
  const [node, setNode] = useState<number | null>(null)
  // The console is told which point is chosen (to weld it, ST4b).
  const onNodeRef = useRef(p.onNode)
  onNodeRef.current = p.onNode
  useEffect(() => { onNodeRef.current?.(node) }, [node])
  const [pending, setPending] = useState<Array<[number, number]>>([])
  const [cursor, setCursor] = useState<[number, number] | null>(null)
  // The Measure tool's path, and where the pointer is on it.
  const [measure, setMeasure] = useState<Array<[number, number]>>([])
  const [measureCursor, setMeasureCursor] = useState<[number, number] | null>(null)
  // The box the Place a shape tool is dragging (its corners in cells, and whether Shift is held).
  const [placing, setPlacing] = useState<{ from: [number, number]; to: [number, number]; square: boolean } | null>(null)
  const placingRef = useRef(placing)
  placingRef.current = placing
  const drag = useRef<Drag>(null)
  const latest = useRef(p)
  latest.current = p
  const nodeRef = useRef(node)
  nodeRef.current = node
  const pendingRef = useRef({ points: pending, cursor })
  pendingRef.current = { points: pending, cursor }
  const measureRef = useRef({ points: measure, cursor: measureCursor })
  measureRef.current = { points: measure, cursor: measureCursor }

  // The canvas takes the size of its box.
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

  // A map that is opened (or made another size) is fitted in view, and stays fitted while the canvas changes size (the console settling into its
  // tile) until the view is zoomed or moved by hand.
  const fit = useCallback(() => {
    if (size) setView(fitView(latest.current.draft.width, latest.current.draft.height, size.width, size.height))
  }, [size])
  const fitted = useRef('')
  const byHand = useRef(false)
  useEffect(() => {
    const key = `${draft.id}:${draft.width}x${draft.height}`
    if (!size) return
    if (fitted.current !== key) { fitted.current = key; byHand.current = false; fit() }
    else if (!byHand.current) fit()
  }, [draft.id, draft.width, draft.height, size, fit])

  // Another thing chosen, another tool, or another map: the chosen point and the line that was being drawn are let go.
  const selectedId = p.selected?.kind === 'shape' ? p.selected.id : null
  useEffect(() => { setNode(null) }, [selectedId, draft.id])
  useEffect(() => { setPending([]); setCursor(null); setMeasure([]); setMeasureCursor(null); setPlacing(null) }, [p.tool, draft.id])

  // What the Measure tool says: the length of the path and the pointer's piece on to it, and how long that takes.
  const measured = measure.length > 0 ? measureText(pathLength(measureCursor ? [...measure, measureCursor] : measure), draft.cellSize, draft.unit, draft.pace) : null
  const onMeasure = p.onMeasure
  useEffect(() => { onMeasure(p.tool === 'measure' ? measured : null) }, [measured, p.tool, onMeasure])
  // ST8: the path itself (with the pointer's point on it), for the height profile under the map.
  const onMeasurePath = p.onMeasurePath
  useEffect(() => {
    onMeasurePath?.(p.tool === 'measure' && measure.length > 0 ? (measureCursor ? [...measure, measureCursor] : measure) : [])
  }, [measure, measureCursor, p.tool, onMeasurePath])

  // Draw. (A frame at a time: many pointer moves in one frame draw once. The frame reads the size as it is when it runs: a frame asked for before the
  // canvas had its size would otherwise draw nothing, and keep the later ask from drawing.)
  const frame = useRef(0)
  const sizeRef = useRef(size)
  sizeRef.current = size
  const draw = useCallback(() => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      const el = canvas.current
      const d = latest.current
      const size = sizeRef.current
      if (!el || !size) return
      const ctx = el.getContext('2d')
      if (!ctx) return
      const ink = box.current ? getComputedStyle(box.current).color : '#000000'
      const pendingType = drawsShape(d.tool, d.riverByHand) ? (d.tool === 'contour' ? 'region' as const : 'line' as const) : null
      drawMap(ctx, {
        width: size.width, height: size.height, dpr: window.devicePixelRatio || 1, view: viewRef.current, draft: d.draft, biomes: d.biomes,
        showGrid: d.showGrid, ink, selected: d.selected, selectedNode: nodeRef.current, journeys: d.journeys, itemCounts: d.itemCounts,
        measure: d.tool === 'measure' && measureRef.current.points.length > 0 ? { points: measureRef.current.points, cursor: measureRef.current.cursor, text: measureText(pathLength(measureRef.current.cursor ? [...measureRef.current.points, measureRef.current.cursor] : measureRef.current.points), d.draft.cellSize, d.draft.unit, d.draft.pace) } : null,
        pending: pendingType && pendingRef.current.points.length > 0
          ? { type: pendingType, points: pendingRef.current.points, cursor: pendingRef.current.cursor, pen: d.pen, color: resolveBiome(d.biomes, d.biome).color }
          : null,
        legend: d.draft.legend ? legendEntries(d.draft, d.biomes, d.nations) : null, nations: d.nations,
        transformBox: d.tool === 'select' && !d.picking && !d.welding,
        inherited: d.inherited, outlineEdge: d.outlineEdge, openingState: d.openingState, ghost: d.ghost, below: d.below, water: d.water, heights: d.heights,
        preview: d.tool === 'shape' && placingRef.current && d.previewShape ? d.previewShape(boxFrom(placingRef.current.from, placingRef.current.to, placingRef.current.square), placingRef.current.square)
          : d.tool === 'orbit' && placingRef.current ? orbitPreview(placingRef.current.from, placingRef.current.to) : null,
      })
    })
  }, [])
  useEffect(() => { draw() }, [draw, size, p.nations, view, draft, p.biomes, p.biome, p.showGrid, p.tool, p.selected, p.pen, p.journeys, p.itemCounts, p.picking, p.welding, p.inherited, p.outlineEdge, p.openingState, p.ghost, p.below, p.water, p.heights, p.riverByHand, hover, node, pending, cursor, measure, measureCursor, placing])
  useEffect(() => () => { if (frame.current) { cancelAnimationFrame(frame.current); frame.current = 0 } }, [])

  // The wheel zooms at the pointer (a listener of its own: React's wheel handler cannot stop the page scrolling).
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

  const point = (e: { clientX: number; clientY: number; currentTarget: EventTarget }) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    return { px: e.clientX - r.left, py: e.clientY - r.top }
  }
  // A point of the canvas as a place on the map, in cells (not rounded).
  const placeOf = (px: number, py: number): [number, number] => [(px - view.x) / view.zoom, (py - view.y) / view.zoom]
  const screenOf = (x: number, y: number): [number, number] => [view.x + x * view.zoom, view.y + y * view.zoom]
  // A point of a shape as drawn: snapped to the grid (corners and cell centres; a wall of a building, to corners only, so it runs on the cell edges) unless
  // Alt is held, and held to the map.
  const building = levelDef(draft.level).drawn === 'materials'
  // What a shape is held to: the map, or for the one held elsewhere (`free`), its box.
  const boxFor = (id?: string | null): Rect => (p.free && id === p.free.id ? p.free.box : { x0: 0, y0: 0, x1: draft.width, y1: draft.height })
  const shapePoint = (fx: number, fy: number, free: boolean, corners = false, id?: string): [number, number] => {
    const [x, y] = free || p.snap === false ? [fx, fy] : corners ? [Math.round(fx), Math.round(fy)] : snapVertex(fx, fy)
    return clampIn(boxFor(id), x, y)
  }
  const drawingWall = () => building && p.tool === 'line' && p.pen.style === 'wall'
  // ST8: how near a contour's line or a spot height's point a click picks it (only while they are shown).
  const heightsReach = () => (p.heights ? GRAB_PX / view.zoom : null)

  const chosenShape = (): MapShape | null => {
    const ref = latest.current.selected
    return ref?.kind === 'shape' ? latest.current.draft.shapes.find(s => s.id === ref.id) ?? null : null
  }

  // The point or handle of the chosen shape under a canvas point, if any.
  function grabbed(shape: MapShape, px: number, py: number): { kind: 'node'; i: number } | { kind: 'handle'; i: number; sign: 1 | -1 } | null {
    if (!showsPoints(shape, view.zoom)) return null
    const closed = shape.type !== 'line'
    for (let i = 0; i < shape.points.length; i += 1) {
      const [sx, sy] = screenOf(shape.points[i].x, shape.points[i].y)
      if (Math.abs(px - sx) <= GRAB_PX && Math.abs(py - sy) <= GRAB_PX) return { kind: 'node', i }
    }
    for (let i = 0; i < shape.points.length; i += 1) {
      const pt = shape.points[i]
      if (!pt.smooth) continue
      const [vx, vy] = outVector(shape.points, i, closed)
      for (const sign of [1, -1] as const) {
        const [hx, hy] = screenOf(pt.x + sign * vx, pt.y + sign * vy)
        if (Math.hypot(px - hx, py - hy) <= GRAB_PX) return { kind: 'handle', i, sign }
      }
    }
    return null
  }

  // The handle of the chosen shape's box under a canvas point (ST4b): one of the eight to resize it, or the one above to turn it.
  function boxGrab(shape: MapShape, px: number, py: number): BoxHandle | 'turn' | null {
    if (shape.type === 'orbit') return null
    const b = boxOf(shape)
    if (!b) return null
    const pad = BOX_PAD_PX / view.zoom
    const [tx, ty] = screenOf(...turnHandleAt(b, pad + TURN_PX / view.zoom))
    if (Math.hypot(px - tx, py - ty) <= GRAB_PX) return 'turn'
    for (const h of BOX_HANDLES) {
      const [hx, hy] = screenOf(...handleAt(b, h, pad))
      if (Math.abs(px - hx) <= GRAB_PX - 2 && Math.abs(py - hy) <= GRAB_PX - 2) return h
    }
    return null
  }

  // The nearest point of any shape to a canvas point, within reach (welding, ST4b).
  function pointNear(px: number, py: number): PointRef | null {
    let best: PointRef | null = null, dist = GRAB_PX + 1
    for (const s of draft.shapes) {
      if (s.type === 'orbit') continue
      s.points.forEach((q, i) => {
        const [sx, sy] = screenOf(q.x, q.y)
        const d = Math.hypot(px - sx, py - sy)
        if (d < dist) { dist = d; best = { id: s.id, i } }
      })
    }
    return best
  }

  // A shape edited in one step (a point put in, taken away, curved or moved by a key): a symmetric shape's other side is made again, and the points welded
  // to it follow (ST4b). The new index of `index` comes back.
  function changeShape(shape: MapShape, index: number | null): number | null {
    const kept = shape.mirror ? keptSymmetric(shape, index) : { shape, index }
    if (!shape.mirror && !kept.shape.points.some(q => q.weld)) p.onChangeShape(kept.shape)
    else p.onCommitMove(draft, followWelds(withShape(draft, kept.shape), kept.shape.id))
    return kept.index
  }
  // A draft with a shape changed by a drag: kept symmetric from the point dragged, its welds followed.
  function dragged(before: MapDraft, next: MapShape, index: number | null): MapDraft {
    let shape = next
    if (shape.mirror && index !== null) {
      const kept = keptSymmetric(shape, index)
      shape = kept.shape
      if (kept.index !== null && kept.index !== index) setNode(kept.index)
    }
    return followWelds(withShape(before, shape), shape.id)
  }

  function finishDrawing() {
    const type: DrawTool = p.tool === 'contour' ? 'contour' : 'line'
    const points = pending
    setPending([]); setCursor(null)
    if (points.length >= (type === 'contour' ? 3 : MIN_POINTS.line) && !p.onFinishShape(type, points)) p.onBlocked()
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!size) return
    e.currentTarget.focus()
    const { px, py } = point(e)
    // The right button: a click opens what is under it (a shape's place, a point's corner or curve), a drag pans (ST4b).
    if (e.button === 2) {
      drag.current = { kind: 'right', x: px, y: py, cx: e.clientX, cy: e.clientY, moved: false }
      e.currentTarget.setPointerCapture?.(e.pointerId)
      e.preventDefault()
      return
    }
    const panning = p.tool === 'hand' || e.button === 1
    if (panning) {
      drag.current = { kind: 'pan', x: px, y: py }
      e.currentTarget.setPointerCapture?.(e.pointerId)
      e.preventDefault()
      return
    }
    if (e.button !== 0) return
    const cell = cellAt(view, px, py, draft.width, draft.height)
    const [fx, fy] = placeOf(px, py)
    // Picking a shape for something: a click hands over what is under it, and does nothing else.
    if (p.picking) { p.onPick?.(hitItem(draft, fx, fy)); return }
    // Welding: a click near a point hands that point over.
    if (p.welding) { const near = pointNear(px, py); if (near) p.onWeld?.(near); return }
    if (p.tool === 'orbit') {
      if (!cell) return
      // Pressed on a body (a star): the orbit goes round its middle; else round the nearest cell middle or corner (Alt: where it is).
      const hit = hitItem(draft, fx, fy, 0)
      const body = hit?.kind === 'shape' ? draft.shapes.find(s => s.id === hit.id) : undefined
      const m = body && isBody(body) ? middleOf(body) : null
      const at: [number, number] = m ? [m.x, m.y] : shapePoint(fx, fy, e.altKey)
      drag.current = { kind: 'box', from: at }
      setPlacing({ from: at, to: at, square: false })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    if (p.tool === 'shape') {
      if (!cell) return
      const at = shapePoint(fx, fy, e.altKey)
      drag.current = { kind: 'box', from: at }
      setPlacing({ from: at, to: at, square: e.shiftKey })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    if (p.tool === 'select') {
      const shape = chosenShape()
      const grab = shape ? grabbed(shape, px, py) : null
      if (shape && grab?.kind === 'node') {
        setNode(grab.i)
        drag.current = { kind: 'node', id: shape.id, i: grab.i, before: draft, current: draft }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        return
      }
      if (shape && grab?.kind === 'handle') {
        setNode(grab.i)
        drag.current = { kind: 'handle', id: shape.id, i: grab.i, sign: grab.sign, before: draft, current: draft }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        return
      }
      // The chosen shape's box: a handle resizes it, the one above turns it (ST4b).
      const boxed = shape ? boxGrab(shape, px, py) : null
      const b0 = shape ? boxOf(shape) : null
      if (shape && boxed && b0) {
        if (boxed === 'turn') drag.current = { kind: 'turn', id: shape.id, s0: shape, b0, start: [fx, fy], before: draft, current: draft }
        else {
          // The pointer is taken as if it pressed the side itself (the handle sits a little outside it), so the side does not jump.
          const [hx, hy] = handleAt(b0, boxed)
          drag.current = { kind: 'resize', id: shape.id, h: boxed, s0: shape, b0, off: [fx - hx, fy - hy], before: draft, current: draft }
        }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        return
      }
      // A piece of a closed shape's outline (not a point) is dragged on its own: both its ends move (ST4b, the old Designer's segment drags).
      if (shape && isClosed(shape) && shape.type !== 'orbit' && showsPoints(shape, view.zoom)) {
        const near = nearestOnShape(shape, fx, fy)
        if (near && near.dist * view.zoom <= GRAB_PX - 3) {
          setNode(null)
          drag.current = { kind: 'segment', id: shape.id, seg: near.seg, fx, fy, before: draft, current: draft }
          e.currentTarget.setPointerCapture?.(e.pointerId)
          return
        }
      }
      const hit = hitItem(draft, fx, fy, 0.3, heightsReach())
      p.onSelect(hit)
      if (hit?.kind === 'shape') {
        setNode(null)
        drag.current = { kind: 'shape', id: hit.id, before: draft, current: draft, fx, fy }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        return
      }
      const item = hit ? findItem(draft, hit) : undefined
      if (hit && item && 'x' in item) {
        drag.current = { kind: 'move', ref: hit, before: draft, current: draft, dx: fx - item.x, dy: fy - item.y }
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }
      return
    }
    if (p.tool === 'measure') {
      if (!cell) return
      const at = snapPoint(fx, fy, e.altKey)
      const last = measure[measure.length - 1]
      if (!last || Math.hypot(last[0] - at[0], last[1] - at[1]) > 1e-6) setMeasure(list => [...list, at])
      return
    }
    if (p.tool === 'opening') {
      p.onPlaceOpening?.(fx, fy)
      return
    }
    // ST7: a river's source, run downhill from there; a hollow, filled with a lake.
    if (p.tool === 'lake' || (p.tool === 'river' && !p.riverByHand)) {
      if (cell) p.onWaterClick?.(p.tool, fx, fy)
      return
    }
    // ST8: a spot height where it is clicked.
    if (p.tool === 'spot') {
      if (cell) p.onSpot?.(...snapPoint(fx, fy, e.altKey))
      return
    }
    if (drawsShape(p.tool, p.riverByHand)) {
      if (!cell) return
      // ST8: a contour is closed by a click on its first point.
      if (p.tool === 'contour' && pending.length >= 3) {
        const [sx, sy] = screenOf(pending[0][0], pending[0][1])
        if (Math.hypot(px - sx, py - sy) <= GRAB_PX) { finishDrawing(); return }
      }
      const at = shapePoint(fx, fy, e.altKey, drawingWall())
      const last = pending[pending.length - 1]
      // (A double-click is two presses in one place: the second is not another point.)
      if (!last || Math.hypot(last[0] - at[0], last[1] - at[1]) > 1e-6) setPending(list => [...list, at])
      return
    }
    if (!cell) return
    if (p.tool === 'journey') {
      // A stop of the chosen journey is taken and dragged; anywhere else a click makes a new stop.
      const jv = p.journeys
      const chosen = jv?.list.find(j => j.id === jv.selectedId)
      const near = jv && jv.showPaths ? stopNear(chosen, fx, fy, GRAB_PX / view.zoom) : null
      if (chosen && near) {
        drag.current = { kind: 'stop', journeyId: chosen.id, stopId: near.id, before: draft, current: draft }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        return
      }
      if (!p.onAddStop?.(cell[0] + 0.5, cell[1] + 0.5)) p.onBlocked()
      return
    }
    if (p.tool === 'label') {
      const [sx, sy] = snapPoint(fx, fy, e.altKey)
      if (!p.onPlace('label', sx, sy)) p.onBlocked()
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!size) return
    const { px, py } = point(e)
    const d = drag.current
    if (d?.kind === 'right') {
      if (!d.moved && Math.hypot(px - d.x, py - d.y) < 4) return
      d.moved = true
      byHand.current = true
      setView(v => panBy(v, px - d.x, py - d.y, draft.width, draft.height, size.width, size.height))
      d.x = px; d.y = py
      return
    }
    if (d?.kind === 'resize' || d?.kind === 'turn') {
      const [fx, fy] = placeOf(px, py)
      const next = d.kind === 'resize'
        ? resizeFrom(d.s0, d.b0, d.h, fx - d.off[0], fy - d.off[1], { keep: e.shiftKey, fromMiddle: e.ctrlKey || e.metaKey, snap: p.snap !== false && !e.altKey })
        : turnFrom(d.s0, d.b0, d.start, fx, fy, e.shiftKey).shape
      d.current = followWelds(withShape(d.before, heldToBox(next, boxFor(d.id))), d.id)
      p.onPreview(d.current)
      return
    }
    if (d?.kind === 'segment') {
      const shape = d.before.shapes.find(s => s.id === d.id)
      if (!shape) return
      const [fx, fy] = placeOf(px, py)
      const snap = (n: number) => (e.altKey || p.snap === false ? n : Math.round(n * 2) / 2)
      const held = boxFor(d.id)
      const seg = moveSegment(shape, d.seg, snap(fx - d.fx), snap(fy - d.fy), held.x1, held.y1, held.x0, held.y0)
      d.current = dragged(d.before, seg, shape.points.length ? (d.seg + 1) % shape.points.length : null)
      p.onPreview(d.current)
      return
    }
    if (d?.kind === 'pan') {
      byHand.current = true
      setView(v => panBy(v, px - d.x, py - d.y, draft.width, draft.height, size.width, size.height))
      d.x = px; d.y = py
      return
    }
    if (d?.kind === 'move') {
      const [fx, fy] = placeOf(px, py)
      const [sx, sy] = snapPoint(fx - d.dx, fy - d.dy, e.altKey)
      d.current = movedItem(d.before, d.ref, sx, sy)
      p.onPreview(d.current)
      return
    }
    if (d?.kind === 'box') {
      const [fx, fy] = placeOf(px, py)
      setPlacing({ from: d.from, to: p.tool === 'orbit' ? [fx, fy] : shapePoint(fx, fy, e.altKey), square: e.shiftKey })
      return
    }
    if (d?.kind === 'stop') {
      const [fx, fy] = placeOf(px, py)
      const [sx, sy] = clampTo(draft, e.altKey ? fx : Math.round(fx * 2) / 2, e.altKey ? fy : Math.round(fy * 2) / 2)
      d.current = moveStop(d.before, d.journeyId, d.stopId, sx, sy)?.draft ?? d.before
      p.onPreview(d.current)
      return
    }
    if (d && (d.kind === 'shape' || d.kind === 'node' || d.kind === 'handle')) {
      const shape = d.before.shapes.find(s => s.id === d.id)
      if (!shape) return
      const [fx, fy] = placeOf(px, py)
      let next: MapShape
      let index: number | null = null
      if (d.kind === 'node') {
        const [sx, sy] = shapePoint(fx, fy, e.altKey, building && (isWall(shape) || isRoom(shape)), d.id)
        next = movePoint(shape, d.i, sx, sy)
        index = d.i
      } else if (d.kind === 'handle') {
        index = d.i
        const pt = shape.points[d.i]
        // Dragging the far end of a handle is dragging the near end from the other side.
        next = setHandle(shape, d.i, d.sign === 1 ? fx : 2 * pt.x - fx, d.sign === 1 ? fy : 2 * pt.y - fy)
      } else {
        // A wall of a building moves by whole cells (it stays on the cell edges); anything else by half cells.
        const snap = (n: number) => (e.altKey || p.snap === false ? n : building && (isWall(shape) || isRoom(shape)) ? Math.round(n) : Math.round(n * 2) / 2)
        // A planet keeps to its orbit, or is caught by one it is dropped near (space maps).
        const held = boxFor(d.id)
        next = settled(d.before, translateShape(shape, snap(fx - d.fx), snap(fy - d.fy), held.x1, held.y1, held.x0, held.y0))
      }
      d.current = dragged(d.before, next, index)
      p.onPreview(d.current)
      return
    }
    const cell = cellAt(view, px, py, draft.width, draft.height)
    setHover(prev => (prev && cell && prev[0] === cell[0] && prev[1] === cell[1] ? prev : cell))
    p.onHover(cell, cell ? placeOf(px, py) : undefined)
    if (p.tool === 'measure' && measure.length > 0) {
      const [fx, fy] = placeOf(px, py)
      setMeasureCursor(snapPoint(fx, fy, e.altKey))
    }
    if (drawsShape(p.tool, p.riverByHand) && pending.length > 0) {
      const [fx, fy] = placeOf(px, py)
      setCursor(shapePoint(fx, fy, e.altKey, drawingWall()))
    }
  }

  function finish(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current
    drag.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (d?.kind === 'right') {
      if (!d.moved && e.type !== 'pointercancel') rightClick(d.x, d.y, d.cx, d.cy)
      return
    }
    if (d?.kind === 'box') {
      const b = placingRef.current
      setPlacing(null)
      if (!b || e.type === 'pointercancel') return
      if (p.tool === 'orbit') {
        // A click makes an orbit 4 cells round; a drag, as wide as it was dragged (by half cells; Alt: as it is).
        const dragged = Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1])
        const radius = dragged < 0.25 ? 4 : e.altKey ? dragged : Math.max(0.5, Math.round(dragged * 2) / 2)
        if (!p.onPlaceOrbit?.(b.from[0], b.from[1], radius)) p.onBlocked()
        return
      }
      const r = boxFrom(b.from, b.to, b.square)
      // A click (or a box too small to hold anything) places the shape at its own size, at the middle of the cell (Alt: where it is).
      const small = r.x1 - r.x0 < 0.25 && r.y1 - r.y0 < 0.25
      const [fx, fy] = placeOf(point(e).px, point(e).py)
      if (!p.onPlaceShape?.(small ? null : r, snapPoint(fx, fy, e.altKey), b.square)) p.onBlocked()
      return
    }
    if (d && d.kind !== 'pan' && d.current !== d.before) p.onCommitMove(d.before, d.current)
  }

  // A right-click (ST4b): on a point of the chosen shape, it is made a corner or a curve; on a shape, or on the map, what is there is opened (the console
  // says what: a place's details, or making a place of a drawn shape).
  function rightClick(px: number, py: number, clientX: number, clientY: number) {
    const shape = chosenShape()
    const grab = shape ? grabbed(shape, px, py) : null
    if (shape && grab?.kind === 'node') { const i = changeShape(toggleSmooth(shape, grab.i), grab.i); setNode(i); return }
    const [fx, fy] = placeOf(px, py)
    const hit = hitItem(draft, fx, fy, 0.3, heightsReach())
    if (hit?.kind === 'shape') p.onSelect(hit)
    // Nothing of its own there: what it takes from the map above (a line, a place beside it, its outline). A line is found as wide as it is drawn (a
    // road's verges, a canyon's rims), and a little more.
    const taken = hit?.kind === 'shape' ? undefined : p.taken?.find(s => hitShape(s, fx, fy, 6 / view.zoom + (s.type === 'line' ? s.width * 0.5 : 0)))
    p.onShapeMenu?.(hit?.kind === 'shape' ? hit.id : taken?.id ?? null, { clientX, clientY })
  }

  function leave() {
    if (drag.current) return
    setHover(null)
    p.onHover(null)
  }

  // Double-click: finishes a shape being drawn; with the Select tool, on a point of the chosen shape it curves or straightens it, on its outline it puts a
  // point in, and anywhere else on a place that opens maps (a named symbol or area) it opens the first of them.
  function onDoubleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (drawsShape(p.tool, p.riverByHand)) { finishDrawing(); return }
    if (p.tool !== 'select') return
    const { px, py } = point(e)
    const [fx, fy] = placeOf(px, py)
    const shape = chosenShape()
    if (shape) {
      const grab = grabbed(shape, px, py)
      if (grab?.kind === 'node') { setNode(changeShape(toggleSmooth(shape, grab.i), grab.i)); return }
      const near = showsPoints(shape, view.zoom) ? nearestOnShape(shape, fx, fy) : null
      if (near && near.dist * view.zoom <= GRAB_PX + (shape.type === 'line' ? (shape.width * view.zoom) / 2 : 0)) {
        const more = insertPoint(shape, near.seg, near.t)
        if (more) setNode(changeShape(more, near.seg + 1))
        return
      }
    }
    const here = hitItem(draft, fx, fy)
    // ST6: stairs, a hatch or an entrance open the map they lead to.
    const way = here?.kind === 'shape' ? draft.shapes.find(s => s.id === here.id) : undefined
    if (way && wayOf(way) && way.mapIds?.length) { p.onOpenPlace(way.mapIds[0]); return }
    const place = here ? placeOfItem(draft, here) : null
    if (place && place.name && place.mapIds.length > 0) p.onOpenPlace(place.mapIds[0])
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    if (p.picking && e.key === 'Escape') { p.onPick?.(null); return }
    if (p.welding && e.key === 'Escape') { p.onWeld?.(null); return }
    if ((p.tool === 'shape' || p.tool === 'orbit') && e.key === 'Escape' && placing) { drag.current = null; setPlacing(null); return }
    if (p.tool === 'measure') {
      if (e.key === 'Escape') { setMeasure([]); setMeasureCursor(null) }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); setMeasure(list => list.slice(0, -1)) }
      return
    }
    if (drawsShape(p.tool, p.riverByHand)) {
      if (e.key === 'Enter') { e.preventDefault(); finishDrawing() }
      else if (e.key === 'Escape') { setPending([]); setCursor(null) }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); setPending(list => list.slice(0, -1)) }
      return
    }
    const ref = p.selected
    if (!ref) return
    const shape = chosenShape()
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      // With a point chosen, it is the point that goes (the shape keeps its fewest); otherwise the whole thing.
      if (shape && node !== null) {
        const less = removePoint(shape, node)
        if (less) { changeShape(less, Math.max(0, node - 1)); setNode(null) }
        return
      }
      p.onDelete()
      return
    }
    if (e.key === 'Escape') { if (node !== null) setNode(null); else p.onSelect(null); return }
    const step = e.shiftKey ? 0.25 : 1
    const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const move = by[e.key]
    if (!move) return
    if (shape) {
      e.preventDefault()
      if (node !== null) {
        const pt = shape.points[node]
        const [nx, ny] = clampIn(boxFor(shape.id), pt.x + move[0], pt.y + move[1])
        setNode(changeShape(movePoint(shape, node, nx, ny), node))
      } else {
        const held = boxFor(shape.id)
        p.onCommitMove(draft, followWelds(withShape(draft, settled(draft, translateShape(shape, move[0], move[1], held.x1, held.y1, held.x0, held.y0))), shape.id))
      }
      return
    }
    const item = findItem(draft, ref)
    if (item && 'x' in item) {
      e.preventDefault()
      p.onCommitMove(draft, movedItem(draft, ref, item.x + move[0], item.y + move[1]))
    }
  }

  const zoomBy = (factor: number) => {
    byHand.current = true
    if (size) setView(v => zoomAt(v, factor, size.width / 2, size.height / 2))
  }

  const cursorStyle = p.welding ? 'crosshair' : p.picking ? 'copy' : p.tool === 'hand' ? (drag.current?.kind === 'pan' ? 'grabbing' : 'grab') : p.tool === 'select' ? 'default' : 'crosshair'

  return (
    <div className="mapBox" ref={box}>
      <canvas
        ref={canvas} className="mapCanvas" role="img" tabIndex={0}
        aria-label={`${draft.title}, a map ${draft.width} by ${draft.height} cells`}
        width={size ? Math.round(size.width * (window.devicePixelRatio || 1)) : undefined}
        height={size ? Math.round(size.height * (window.devicePixelRatio || 1)) : undefined}
        style={{ width: size?.width, height: size?.height, cursor: cursorStyle }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={finish} onPointerCancel={finish} onPointerLeave={leave}
        onDoubleClick={onDoubleClick} onKeyDown={onKeyDown} onContextMenu={e => e.preventDefault()}
      />
      <div className="mapZoom" role="group" aria-label="View">
        <button type="button" className="mapIconBtn" aria-label="Zoom in" title="Zoom in" onClick={() => zoomBy(1.5)}><ZoomInIcon size={18} /></button>
        <button type="button" className="mapIconBtn" aria-label="Zoom out" title="Zoom out" onClick={() => zoomBy(1 / 1.5)}><ZoomOutIcon size={18} /></button>
        <button type="button" className="mapIconBtn" aria-label="Fit the map in view" title="Fit the map in view" onClick={() => { byHand.current = false; fit() }}><FitIcon size={18} /></button>
        <span className="mapZoomLevel" aria-live="polite">{Math.round(view.zoom * 100) / 100}×</span>
      </div>
    </div>
  )
}
