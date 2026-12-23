import type { MapRiver, MapRiverPace, MapRiverStretch, MapShape, MapShapePoint } from '../../../../api/types'
import type { MapDraft } from './mapModel'
import { flatten, insertPoint, nearestOnShape } from './mapShapes'
import { hexToRgb } from './mapThemes'
import { randomWeldId, weldPoints } from './mapWelds'

// Rivers (Setting and Timeline ST7): a line that flows from its first point (its source) to its last (its mouth), widening from one to the other and
// below each river that joins it, drawn as a tapering line or a ribbon with banks; each stretch of it runs at its own pace. A line drawn before ST7 as a
// river (solid, in a blue) is read as one, as wide all along as it was drawn.

export const PACES: Array<{ id: MapRiverPace; name: string; title: string }> = [
  { id: 'still', name: 'Still', title: 'Hardly moving: a backwater, a mere' },
  { id: 'slow', name: 'Slow', title: 'A slow, deep river' },
  { id: 'steady', name: 'Steady', title: 'An ordinary river' },
  { id: 'fast', name: 'Fast', title: 'A fast river' },
  { id: 'rapids', name: 'Rapids', title: 'White water over rocks: drawn with strokes across it' },
  { id: 'falls', name: 'Falls', title: 'A waterfall: drawn as a bar across the river' },
]
export const PACE_NAMES: Record<MapRiverPace, string> = { still: 'Still', slow: 'Slow', steady: 'Steady', fast: 'Fast', rapids: 'Rapids', falls: 'Falls' }
export const RIVER_WIDTH = { min: 0.01, max: 60 }
export const RIVER_SPEED = { min: 0, max: 200 }
export const MAX_STRETCHES = 30
export const KMH_PER_MPH = 1.609344

// ---- what is a river ----

// A colour that is a blue (a river drawn before ST7 was a solid blue line).
export function isBlue(hex: string): boolean {
  const rgb = hexToRgb(hex)
  if (!rgb) return false
  const [r, g, b] = rgb.map(v => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  if (max - min < 0.12 || max !== b) return false
  const hue = 60 * ((r - g) / (max - min) + 4)
  return hue >= 180 && hue <= 260
}

export function isRiver(s: Pick<MapShape, 'type' | 'style' | 'color' | 'route' | 'river' | 'road'>): boolean {
  if (s.type !== 'line' || s.route || s.road) return false
  return !!s.river || (s.style === 'solid' && !!s.color && isBlue(s.color))
}

// A river's widths and stretches (one drawn before ST7: as wide at both ends as its line).
export function riverOf(s: Pick<MapShape, 'river' | 'width'>): MapRiver {
  return s.river ?? { source: s.width, mouth: s.width }
}

// A river with new widths, how it is drawn or stretches: kept on the shape, its line as wide as its widest end (so it is found and drawn where it is).
export function withRiver(shape: MapShape, patch: Partial<MapRiver>): MapShape {
  const river = { ...riverOf(shape), ...patch }
  const clamp = (n: number) => Math.min(RIVER_WIDTH.max, Math.max(RIVER_WIDTH.min, Math.round(n * 1000) / 1000))
  const next: MapRiver = { ...river, source: clamp(river.source), mouth: clamp(river.mouth) }
  return { ...shape, river: next, width: Math.max(next.source, next.mouth) }
}

// ---- along a river ----

export interface PathPoint { x: number; y: number; d: number }
export interface RiverPath { pts: PathPoint[]; length: number }
const pathsKept = new WeakMap<object, RiverPath>()

// The line as a polyline from its source, with the distance along it (cells) at each point; kept with the shape.
export function riverPath(shape: Pick<MapShape, 'type' | 'points'>): RiverPath {
  let p = pathsKept.get(shape)
  if (p) return p
  const flat = flatten(shape)
  let total = 0
  for (let i = 1; i < flat.length; i += 1) total += Math.hypot(flat[i].x - flat[i - 1].x, flat[i].y - flat[i - 1].y)
  // A long straight piece is cut into steps (about 48 along the whole line), so a river widens smoothly along it.
  const most = Math.max(0.25, total / 48)
  const pts: PathPoint[] = []
  let d = 0
  for (const s of flat) {
    const last = pts[pts.length - 1]
    if (last) {
      const step = Math.hypot(s.x - last.x, s.y - last.y)
      if (step < 1e-9) continue
      const parts = Math.min(64, Math.ceil(step / most))
      for (let k = 1; k < parts; k += 1) pts.push({ x: last.x + ((s.x - last.x) * k) / parts, y: last.y + ((s.y - last.y) * k) / parts, d: d + (step * k) / parts })
      d += step
    }
    pts.push({ x: s.x, y: s.y, d })
  }
  p = { pts, length: d }
  pathsKept.set(shape, p)
  return p
}

// The point at a fraction of the way from the source, and which way the river runs there (a unit vector).
export function pointAlong(path: RiverPath, f: number): { x: number; y: number; ux: number; uy: number } {
  const { pts, length } = path
  if (pts.length === 0) return { x: 0, y: 0, ux: 1, uy: 0 }
  if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, ux: 1, uy: 0 }
  const d = Math.max(0, Math.min(1, f)) * length
  let i = 1
  while (i < pts.length - 1 && pts[i].d < d) i += 1
  const a = pts[i - 1], b = pts[i]
  const seg = b.d - a.d || 1
  const t = Math.max(0, Math.min(1, (d - a.d) / seg))
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ux: (b.x - a.x) / len, uy: (b.y - a.y) / len }
}

// Where along a river (a fraction of its length from the source) its point `i` is.
export function fractionAtPoint(shape: Pick<MapShape, 'type' | 'points'>, i: number): number {
  const path = riverPath(shape)
  if (path.length <= 0 || i <= 0) return 0
  if (i >= shape.points.length - 1) return 1
  const p = shape.points[i]
  let best = 0, bestD = Infinity
  for (const q of path.pts) {
    const dd = Math.hypot(q.x - p.x, q.y - p.y)
    if (dd < bestD) { bestD = dd; best = q.d }
  }
  return best / path.length
}

// How far a point is from a river's line (cells), and where along the river (a fraction of its length) the nearest point of it is.
export function nearRiver(shape: Pick<MapShape, 'type' | 'points'>, x: number, y: number): { dist: number; f: number } | null {
  const { pts, length } = riverPath(shape)
  if (pts.length < 2 || length <= 0) return null
  let best: { dist: number; f: number } | null = null
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const a = pts[i], b = pts[i + 1]
    const dx = b.x - a.x, dy = b.y - a.y
    const len2 = dx * dx + dy * dy
    const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2))
    const dist = Math.hypot(x - (a.x + dx * u), y - (a.y + dy * u))
    if (!best || dist < best.dist) best = { dist, f: (a.d + (b.d - a.d) * u) / length }
  }
  return best
}

// A river that joins this one: where (a fraction of this one's length) and how much wider it makes it below (half its own width at its mouth).
export interface Inflow { at: number; add: number; shape: MapShape }

// How wide a river is at a fraction of its length: from its source width to its mouth width, and wider below each river that joins it (the step eased
// over a few times its added width, so the banks do not jump).
export function widthAt(river: MapRiver, f: number, inflows: Inflow[] = [], length = 1): number {
  let w = river.source + (river.mouth - river.source) * Math.max(0, Math.min(1, f))
  for (const j of inflows) {
    if (f <= j.at) continue
    const ease = length > 0 ? Math.min(1, ((f - j.at) * length) / Math.max(0.3, j.add * 4)) : 1
    w += j.add * ease
  }
  return w
}

// The rivers that flow into `river`: those whose mouth (last point) is welded to one of its points.
export function inflowsOf(shapes: MapShape[], river: MapShape): Inflow[] {
  const welds = new Map<string, number>()
  river.points.forEach((p, i) => { if (p.weld) welds.set(p.weld, i) })
  if (welds.size === 0) return []
  const out: Inflow[] = []
  for (const s of shapes) {
    if (s.id === river.id || !isRiver(s) || s.points.length < 2) continue
    const mouth = s.points[s.points.length - 1]
    const i = mouth.weld ? welds.get(mouth.weld) : undefined
    if (i === undefined) continue
    out.push({ at: fractionAtPoint(river, i), add: riverOf(s).mouth / 2, shape: s })
  }
  return out.sort((a, b) => a.at - b.at)
}

// ---- stretches ----

export const stretchesOf = (river: MapRiver): MapRiverStretch[] => [...(river.stretches ?? [])].sort((a, b) => a.start - b.start || a.end - b.end)

// The pace at a fraction of the river's length (the last stretch that holds it), or none.
export function paceAt(river: MapRiver, f: number): MapRiverStretch | null {
  let found: MapRiverStretch | null = null
  for (const s of stretchesOf(river)) if (f >= s.start - 1e-9 && f <= s.end + 1e-9) found = s
  return found
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

// A new stretch: the whole river at first; then the longest part no stretch holds, or else the second half of the longest stretch.
export function addStretch(river: MapRiver, makeId: () => string): MapRiver {
  const list = stretchesOf(river)
  if (list.length >= MAX_STRETCHES) return river
  const id = `st_${makeId()}`
  if (list.length === 0) return { ...river, stretches: [{ id, start: 0, end: 1, pace: 'steady' }] }
  let gap: [number, number] = [0, 0]
  let at = 0
  for (const s of list) {
    if (s.start - at > gap[1] - gap[0]) gap = [at, s.start]
    at = Math.max(at, s.end)
  }
  if (1 - at > gap[1] - gap[0]) gap = [at, 1]
  if (gap[1] - gap[0] >= 0.02) return { ...river, stretches: [...list, { id, start: round3(gap[0]), end: round3(gap[1]), pace: 'steady' }] }
  const longest = list.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a))
  const mid = round3((longest.start + longest.end) / 2)
  return {
    ...river,
    stretches: [...list.map(s => (s.id === longest.id ? { ...s, end: mid } : s)), { id, start: mid, end: longest.end, pace: longest.pace, ...(longest.speed != null ? { speed: longest.speed } : {}) }],
  }
}

export function editStretch(river: MapRiver, id: string, patch: Partial<Omit<MapRiverStretch, 'id'>>): MapRiver {
  return {
    ...river,
    stretches: stretchesOf(river).map(s => {
      if (s.id !== id) return s
      const next = { ...s, ...patch }
      const start = round3(Math.min(1, Math.max(0, next.start))), end = round3(Math.min(1, Math.max(0, next.end)))
      const speed = next.speed == null ? null : Math.min(RIVER_SPEED.max, Math.max(RIVER_SPEED.min, next.speed))
      const out: MapRiverStretch = { ...next, start: Math.min(start, end), end: Math.max(start, end) }
      if (speed === null) delete out.speed; else out.speed = speed
      return out
    }),
  }
}

export const removeStretch = (river: MapRiver, id: string): MapRiver => ({ ...river, stretches: stretchesOf(river).filter(s => s.id !== id) })

// A speed in km/h in the map's units (mph on an imperial map), and back.
export const speedShown = (kmh: number, imperial: boolean): number => Math.round((imperial ? kmh / KMH_PER_MPH : kmh) * 10) / 10
export const speedKept = (shown: number, imperial: boolean): number => Math.round((imperial ? shown * KMH_PER_MPH : shown) * 100) / 100

// ---- reversing, cutting, scaling ----

const reversePoints = (points: MapShapePoint[]): MapShapePoint[] =>
  [...points].reverse().map(p => (p.hx !== null && p.hx !== undefined && p.hy !== null && p.hy !== undefined ? { ...p, hx: -p.hx, hy: -p.hy } : p))

// The river flowing the other way: its points from the other end (each curve kept), its widths and stretches turned round with it.
export function reverseRiver(shape: MapShape): MapShape {
  const r = riverOf(shape)
  const river: MapRiver = {
    ...r, source: r.mouth, mouth: r.source,
    ...(r.stretches ? { stretches: stretchesOf(r).map(s => ({ ...s, start: round3(1 - s.end), end: round3(1 - s.start) })).sort((a, b) => a.start - b.start) } : {}),
  }
  return {
    ...shape, river, points: reversePoints(shape.points),
    ...(shape.history ? { history: shape.history.map(c => (c.points.length > 0 ? { ...c, points: reversePoints(c.points) } : c)) } : {}),
  }
}

// The piece of a river from fraction f0 to f1 of its length (a river refined on a place's map): its widths at those points, its stretches on that piece.
export function cutRiver(river: MapRiver, f0: number, f1: number): MapRiver {
  const span = Math.max(1e-6, f1 - f0)
  const w = (f: number) => river.source + (river.mouth - river.source) * f
  const stretches = stretchesOf(river)
    .filter(s => s.end >= f0 && s.start <= f1)
    .map(s => ({ ...s, start: round3(Math.max(0, (s.start - f0) / span)), end: round3(Math.min(1, (s.end - f0) / span)) }))
  return { ...river, source: round3(w(f0)), mouth: round3(w(f1)), ...(river.stretches ? { stretches } : {}) }
}

// A river's widths in another map's squares (`k` of the map above's squares to one of this map's).
export const scaleRiver = (river: MapRiver, k: number): MapRiver => ({ ...river, source: round3(river.source / k), mouth: round3(river.mouth / k) })

// ---- joins ----

const replace = (draft: MapDraft, shape: MapShape): MapDraft => ({ ...draft, shapes: draft.shapes.map(s => (s.id === shape.id ? shape : s)) })

// An end of a line drawn onto another line it can join (a river's mouth onto another river, a road's end onto another road): welded to that line there,
// at a point of it close by or a new one put in. None when the end is not on such a line (within half its width and `slack` cells).
export function joinEnd(draft: MapDraft, id: string, end: 'first' | 'last', canJoin: (s: MapShape) => boolean, slack = 0.6, makeId: () => string = randomWeldId): MapDraft | null {
  const shape = draft.shapes.find(s => s.id === id)
  if (!shape || shape.points.length < 2) return null
  const i = end === 'first' ? 0 : shape.points.length - 1
  const p = shape.points[i]
  if (p.weld) return null
  let best: { host: MapShape; seg: number; t: number; dist: number } | null = null
  for (const s of draft.shapes) {
    if (s.id === id || !canJoin(s) || s.points.length < 2) continue
    const n = nearestOnShape(s, p.x, p.y)
    if (n && n.dist <= s.width / 2 + slack && (!best || n.dist < best.dist)) best = { host: s, seg: n.seg, t: n.t, dist: n.dist }
  }
  if (!best) return null
  const host = best.host
  // A point of the host close by takes the join; else one is put in where the end met it.
  const near = host.points.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) <= Math.max(0.3, host.width / 2))
  let next = draft
  let at = near
  if (at < 0) {
    const put = insertPoint(host, best.seg, best.t)
    if (!put) return null
    at = best.seg + 1
    const r4 = (n: number) => Math.round(n * 1e4) / 1e4
    next = replace(next, { ...put, points: put.points.map((q, k) => (k === at ? { ...q, x: r4(q.x), y: r4(q.y) } : q)) })
  }
  return weldPoints(next, { id: host.id, i: at }, { id, i }, makeId)
}

// What a river joins: the river or the water it flows into at its mouth, the rivers that flow into it, and the water it flows out of at its source.
export interface RiverJoins { into: MapShape | null; fedBy: Inflow[]; outOf: MapShape | null }
export function joinsOf(shapes: MapShape[], river: MapShape, isWater: (s: MapShape) => boolean): RiverJoins {
  const r = riverOf(river)
  const mouth = river.points[river.points.length - 1], source = river.points[0]
  let into: MapShape | null = null
  if (mouth?.weld) into = shapes.find(s => s.id !== river.id && isRiver(s) && s.points.some((q, i) => q.weld === mouth.weld && i < s.points.length - 1)) ?? null
  if (!into && mouth) into = waterAt(shapes, mouth.x, mouth.y, r.mouth / 2 + 0.6, isWater)
  const outOf = source ? waterAt(shapes, source.x, source.y, r.source / 2 + 0.6, isWater) : null
  return { into, fedBy: inflowsOf(shapes, river), outOf }
}

// The water shape (a lake, the sea's shape) a point is in or at the edge of (within `reach` cells): the topmost.
export function waterAt(shapes: MapShape[], x: number, y: number, reach: number, isWater: (s: MapShape) => boolean): MapShape | null {
  for (let k = shapes.length - 1; k >= 0; k -= 1) {
    const s = shapes[k]
    if (!isWater(s) || s.points.length < 3) continue
    const n = nearestOnShape(s, x, y)
    if ((n && n.dist <= reach) || insidePolygon(flatten(s), x, y)) return s
  }
  return null
}
function insidePolygon(poly: Array<{ x: number; y: number }>, x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j]
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

// The rivers that feed a lake (their mouth at its edge) and those it drains into (their source at its edge).
export function lakeJoins(shapes: MapShape[], lake: MapShape): { fedBy: MapShape[]; drains: MapShape[] } {
  const fedBy: MapShape[] = [], drains: MapShape[] = []
  const at = (p: MapShapePoint | undefined, w: number) => {
    if (!p) return false
    const n = nearestOnShape(lake, p.x, p.y)
    return (!!n && n.dist <= w / 2 + 0.6) || insidePolygon(flatten(lake), p.x, p.y)
  }
  for (const s of shapes) {
    if (!isRiver(s) || s.points.length < 2) continue
    const r = riverOf(s)
    if (at(s.points[s.points.length - 1], r.mouth)) fedBy.push(s)
    else if (at(s.points[0], r.source)) drains.push(s)
  }
  return { fedBy, drains }
}
