import type { MapMirror, MapShape, MapShapePoint } from '../../../../api/types'
import { boxOf, middleOfBox } from './mapTransform'

// Symmetry on a map (ST4b, after the old Designer's shape editor, S6, with one line): a symmetric shape keeps its line (`mirror`: a point and an angle).
// One side of the outline is the source; the other side is made from it by reflecting it across the line, so drawing it needs nothing new. An edit on
// either side is taken as the source and the other side is made again; turning symmetry off keeps every point where it is. A point on the line is shared
// by both sides; without one, the outline crosses the line straight from a point to its mirror image.

// How near (cells) a point has to be to the line to count as on it.
export const ON_LINE = 0.02
const r3 = (n: number) => Math.round(n * 1000) / 1000

const dirOf = (m: MapMirror): [number, number] => { const a = (m.angle * Math.PI) / 180; return [Math.cos(a), Math.sin(a)] }

// A place reflected across the line, and a direction (a curve handle) reflected.
export function reflectPoint(m: MapMirror, x: number, y: number): [number, number] {
  const [dx, dy] = dirOf(m)
  const px = x - m.x, py = y - m.y
  const t = px * dx + py * dy
  return [m.x + 2 * t * dx - px, m.y + 2 * t * dy - py]
}
export function reflectVec(m: MapMirror, vx: number, vy: number): [number, number] {
  const [dx, dy] = dirOf(m)
  const t = vx * dx + vy * dy
  return [2 * t * dx - vx, 2 * t * dy - vy]
}
// Which side of the line a place is on: 1, -1, or 0 on it.
export function sideOf(m: MapMirror, x: number, y: number): -1 | 0 | 1 {
  const [dx, dy] = dirOf(m)
  const c = dx * (y - m.y) - dy * (x - m.x)
  return Math.abs(c) <= ON_LINE ? 0 : c > 0 ? 1 : -1
}

// The line through the middle of a shape's box: `across` makes its left and right mirror images (the line runs down), `down` its top and bottom.
export function lineThrough(shape: Pick<MapShape, 'type' | 'points'>, way: 'across' | 'down'): MapMirror | null {
  const b = boxOf(shape)
  if (!b) return null
  const [cx, cy] = middleOfBox(b)
  return { x: r3(cx), y: r3(cy), angle: way === 'across' ? 90 : 0 }
}
// Which way a line runs, in the words of the buttons (null: at another angle, after a turn).
export function wayOf(m: MapMirror | null | undefined): 'across' | 'down' | null {
  if (!m) return null
  return Math.abs(m.angle - 90) < 0.01 ? 'across' : Math.abs(m.angle) < 0.01 || Math.abs(m.angle - 180) < 0.01 ? 'down' : null
}

// A point's mirror image, as it comes in the made side (which runs the other way round): its handle reflected and turned about.
function mirrored(m: MapMirror, p: MapShapePoint): MapShapePoint {
  const [x, y] = reflectPoint(m, p.x, p.y)
  const out: MapShapePoint = { x: r3(x), y: r3(y), smooth: p.smooth, hx: null, hy: null }
  if (p.hx !== null && p.hy !== null) {
    const [hx, hy] = reflectVec(m, -p.hx, -p.hy)
    out.hx = r3(hx); out.hy = r3(hy)
  }
  return out
}
// A point on the line: put exactly on it, and a handle it has made to cross the line square (so both sides meet smoothly).
function onLine(m: MapMirror, p: MapShapePoint): MapShapePoint {
  const [dx, dy] = dirOf(m)
  const t = (p.x - m.x) * dx + (p.y - m.y) * dy
  const out: MapShapePoint = { ...p, x: r3(m.x + t * dx), y: r3(m.y + t * dy) }
  if (p.hx !== null && p.hy !== null) {
    const along = p.hx * dx + p.hy * dy
    out.hx = r3(p.hx - along * dx); out.hy = r3(p.hy - along * dy)
  }
  return out
}

// The longest run of points on one side of the line (with the points on the line at its ends), going round a closed outline or along a line.
function runOn(points: MapShapePoint[], sides: number[], side: number, closed: boolean): number[] {
  const n = points.length
  const ok = (i: number) => sides[i] === side
  let best: number[] = []
  const starts = closed ? Array.from({ length: n }, (_, i) => i).filter(i => ok(i) && !ok((i - 1 + n) % n)) : Array.from({ length: n }, (_, i) => i).filter(i => ok(i) && (i === 0 || !ok(i - 1)))
  if (closed && starts.length === 0 && points.every((_, i) => ok(i))) return points.map((_, i) => i)
  for (const s of starts) {
    const run: number[] = []
    for (let k = 0, i = s; k < n && ok(i); k += 1, i = closed ? (i + 1) % n : i + 1) { run.push(i); if (!closed && i === n - 1) break }
    if (run.length > best.length) best = run
  }
  if (best.length === 0) return best
  // The points on the line next to its ends belong to it too.
  const before = closed ? (best[0] - 1 + n) % n : best[0] - 1
  const after = closed ? (best[best.length - 1] + 1) % n : best[best.length - 1] + 1
  const out = [...best]
  if (before >= 0 && before < n && sides[before] === 0 && !out.includes(before)) out.unshift(before)
  if (after >= 0 && after < n && sides[after] === 0 && !out.includes(after)) out.push(after)
  return out
}

// The shape made symmetric about its line from one side (`side`; none: the side with more points), the other side made again by reflecting it. A shape
// with no line, or with nothing on that side, is left as it is. `keep` is a point (an index) whose new index is wanted back.
export function symmetricFrom(shape: MapShape, side?: -1 | 1, keep?: number): { shape: MapShape; index: number | null } {
  const m = shape.mirror
  if (!m || shape.points.length < 2) return { shape, index: keep ?? null }
  const closed = shape.type !== 'line'
  const sides = shape.points.map(p => sideOf(m, p.x, p.y))
  const count = (s: number) => sides.filter(x => x === s).length
  const chosen = side ?? (count(1) >= count(-1) ? 1 : -1)
  const run = runOn(shape.points, sides, chosen, closed)
  if (run.filter(i => sides[i] !== 0).length === 0) return { shape, index: keep ?? null }
  const source = run.map(i => (sides[i] === 0 ? onLine(m, shape.points[i]) : shape.points[i]))
  const startOn = sides[run[0]] === 0, endOn = sides[run[run.length - 1]] === 0
  let copy = [...source].reverse().map(p => mirrored(m, p))
  let points: MapShapePoint[]
  if (closed) {
    if (endOn) copy = copy.slice(1)
    if (startOn) copy = copy.slice(0, -1)
    points = [...source, ...copy]
  } else if (run[0] === 0) {
    // The run starts the line: the made side follows it.
    if (endOn) copy = copy.slice(1)
    points = [...source, ...copy]
  } else {
    // The run ends the line: the made side comes before it.
    if (startOn) copy = copy.slice(0, -1)
    points = [...copy, ...source]
  }
  const next: MapShape = { ...shape, points }
  let index: number | null = null
  if (keep !== undefined && shape.points[keep]) {
    const at = shape.points[keep]
    let best = Infinity
    points.forEach((p, i) => { const d = Math.hypot(p.x - at.x, p.y - at.y); if (d < best) { best = d; index = i } })
  }
  return { shape: next, index }
}

// A symmetric shape after one of its points was edited: the side that point is on is the source (a point on the line: the side of its neighbour before it).
export function keptSymmetric(shape: MapShape, edited: number | null): { shape: MapShape; index: number | null } {
  const m = shape.mirror
  if (!m || edited === null || !shape.points[edited]) return { shape, index: edited }
  const p = shape.points[edited]
  let side = sideOf(m, p.x, p.y)
  if (side === 0) {
    const n = shape.points.length
    for (let k = 1; k < n && side === 0; k += 1) { const q = shape.points[(edited - k + n) % n]; side = sideOf(m, q.x, q.y) }
  }
  return symmetricFrom(shape, side === 0 ? undefined : side, edited)
}

// Symmetry switched on (about the middle of the box, across or down: the side with more points is kept) or off (every point stays where it is).
export function setSymmetry(shape: MapShape, way: 'across' | 'down' | null): MapShape {
  if (!way) return shape.mirror ? { ...shape, mirror: null } : shape
  const line = lineThrough(shape, way)
  if (!line) return shape
  return symmetricFrom({ ...shape, mirror: line }).shape
}
