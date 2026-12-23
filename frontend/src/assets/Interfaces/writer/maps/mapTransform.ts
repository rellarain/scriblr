import type { MapMirror, MapShape, MapShapePoint } from '../../../../api/types'
import { flatten, type Rect } from './mapShapes'

// Transforming a whole shape on a map (ST4b, restored from the old Designer's shape editor, S4): its box (the bounds of its outline as drawn, square to
// the map), eight handles round it to resize it and one above it to turn it, and flips. Every transform is a matrix applied to the points, their curve
// handles, the other rings and the line of symmetry, worked out from the shape as it was when a drag began, so a drag never drifts.

// An affine matrix [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f.
export type Mat = [number, number, number, number, number, number]
export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
const applyVec = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y, m[1] * x + m[3] * y]
// `a` after `b`.
export const mul = (a: Mat, b: Mat): Mat => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
]
export const translate = (dx: number, dy: number): Mat => [1, 0, 0, 1, dx, dy]
export const scaleAbout = (sx: number, sy: number, cx: number, cy: number): Mat => [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy]
// A turn of `deg` degrees about (cx, cy), clockwise on screen (y grows downward).
export function rotateAbout(deg: number, cx: number, cy: number): Mat {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return mul(translate(cx, cy), mul([c, s, -s, c, 0, 0], translate(-cx, -cy)))
}

// The smallest a side may be made by a resize, in cells.
export const MIN_SIDE = 0.25
const r3 = (n: number) => Math.round(n * 1000) / 1000

// The box of a shape: the bounds of its outline as drawn (its curves, not its rough edge). None for a shape with no points (an orbit).
export function boxOf(shape: Pick<MapShape, 'type' | 'points'>): Rect | null {
  if (shape.points.length < 2) return null
  const poly = flatten(shape)
  if (poly.length === 0) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of poly) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  return { x0, y0, x1, y1 }
}
export const middleOfBox = (b: Rect): [number, number] => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]

// On screen: how far outside the shape its box is drawn, and how far above the box its turn handle is (pixels).
export const BOX_PAD_PX = 10
export const TURN_PX = 26

export type BoxHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export const BOX_HANDLES: BoxHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
export const HANDLE_NAMES: Record<BoxHandle, string> = {
  nw: 'top left corner', n: 'top side', ne: 'top right corner', e: 'right side', se: 'bottom right corner', s: 'bottom side', sw: 'bottom left corner', w: 'left side',
}
// Where a handle sits on the box: -1, 0 or 1 across and down.
export const handleSide = (h: BoxHandle): [number, number] => [h.includes('w') ? -1 : h.includes('e') ? 1 : 0, h.includes('n') ? -1 : h.includes('s') ? 1 : 0]
// A handle's place, `pad` cells outside the box (so it does not sit on a corner point of the shape).
export function handleAt(b: Rect, h: BoxHandle, pad = 0): [number, number] {
  const [u, v] = handleSide(h)
  const [cx, cy] = middleOfBox(b)
  return [u === 0 ? cx : u < 0 ? b.x0 - pad : b.x1 + pad, v === 0 ? cy : v < 0 ? b.y0 - pad : b.y1 + pad]
}
// The turn handle: `off` cells above the middle of the top side.
export const turnHandleAt = (b: Rect, off: number): [number, number] => [(b.x0 + b.x1) / 2, b.y0 - off]

const movePoint = (m: Mat) => (p: MapShapePoint): MapShapePoint => {
  const [x, y] = apply(m, p.x, p.y)
  const out: MapShapePoint = { ...p, x: r3(x), y: r3(y) }
  if (p.hx !== null && p.hy !== null) {
    const [hx, hy] = applyVec(m, p.hx, p.hy)
    out.hx = r3(hx); out.hy = r3(hy)
  }
  return out
}

// A line of symmetry moved by a matrix: its point moved, its direction turned (and mirrored) with it.
export function moveMirror(mirror: MapMirror, m: Mat): MapMirror {
  const [x, y] = apply(m, mirror.x, mirror.y)
  const a = (mirror.angle * Math.PI) / 180
  const [dx, dy] = applyVec(m, Math.cos(a), Math.sin(a))
  const angle = ((((Math.atan2(dy, dx) * 180) / Math.PI) % 180) + 180) % 180
  return { x: r3(x), y: r3(y), angle: r3(angle) }
}

// The shape moved by a matrix: its points and their handles, its other rings and its line of symmetry. (An orbit has no points: it is left as it is.)
export function transformShape(shape: MapShape, m: Mat): MapShape {
  if (shape.type === 'orbit') return shape
  const next: MapShape = { ...shape, points: shape.points.map(movePoint(m)) }
  if (shape.holes?.length) next.holes = shape.holes.map(ring => ring.map(movePoint(m)))
  if (shape.mirror) next.mirror = moveMirror(shape.mirror, m)
  return next
}

// Every point held to the map (a shape turned or resized past the edge is squashed against it there, as the server keeps it).
export function heldToMap(shape: MapShape, width: number, height: number): MapShape {
  return heldToBox(shape, { x0: 0, y0: 0, x1: width, y1: height })
}
// Held to a box (ST5: a place's outline on its own map is held to the map above, not to its own map).
export function heldToBox(shape: MapShape, box: Rect): MapShape {
  const hold = (p: MapShapePoint): MapShapePoint => {
    const x = Math.min(box.x1, Math.max(box.x0, p.x)), y = Math.min(box.y1, Math.max(box.y0, p.y))
    return x === p.x && y === p.y ? p : { ...p, x, y }
  }
  return { ...shape, points: shape.points.map(hold), ...(shape.holes?.length ? { holes: shape.holes.map(r => r.map(hold)) } : {}) }
}

export interface ResizeOptions {
  // keep the proportions (Shift)
  keep?: boolean
  // resize about the middle, both sides moving (Ctrl)
  fromMiddle?: boolean
  // put the dragged sides on whole cells (Snap to grid)
  snap?: boolean
}

// A resize from a handle, worked out from the shape `s0` and its box `b0` as they were when the drag began: the opposite side or corner stays where it is
// and the dragged one follows the pointer (px, py, in cells). A side is never made smaller than MIN_SIDE, so the shape does not turn inside out (Flip
// does that).
export function resizeFrom(s0: MapShape, b0: Rect, h: BoxHandle, px: number, py: number, o: ResizeOptions = {}): MapShape {
  const [u, v] = handleSide(h)
  const w0 = b0.x1 - b0.x0, h0 = b0.y1 - b0.y0
  const [cx, cy] = middleOfBox(b0)
  const mid = o.fromMiddle === true
  // The fixed place: the opposite side (or the middle).
  const ax = mid ? cx : u < 0 ? b0.x1 : b0.x0, ay = mid ? cy : v < 0 ? b0.y1 : b0.y0
  const snap = (n: number) => (o.snap ? Math.round(n) : n)
  const k = mid ? 2 : 1
  let w = u ? Math.max(MIN_SIDE, Math.abs(snap(px) - ax) * k) : w0
  let ht = v ? Math.max(MIN_SIDE, Math.abs(snap(py) - ay) * k) : h0
  // The pointer past the fixed side does not flip the shape: it stays the smallest it can be.
  if (u && (snap(px) - ax) * u < 0) w = MIN_SIDE
  if (v && (snap(py) - ay) * v < 0) ht = MIN_SIDE
  let sx = w0 > 1e-6 ? w / w0 : 1, sy = h0 > 1e-6 ? ht / h0 : 1
  if (o.keep) {
    if (u && v) sx = sy = Math.max(sx, sy)
    else if (u) sy = sx
    else sx = sy
  }
  return transformShape(s0, scaleAbout(sx, sy, ax, ay))
}

// A turn about the middle of the box by the angle the pointer has swept about it since the drag began; `snap` (Shift) turns by steps of 15 degrees.
export function turnFrom(s0: MapShape, b0: Rect, start: [number, number], px: number, py: number, snap = false): { shape: MapShape; degrees: number } {
  const [cx, cy] = middleOfBox(b0)
  const a0 = Math.atan2(start[1] - cy, start[0] - cx), a1 = Math.atan2(py - cy, px - cx)
  let degrees = ((a1 - a0) * 180) / Math.PI
  if (snap) degrees = Math.round(degrees / 15) * 15
  degrees = Math.round(degrees * 10) / 10
  return { shape: degrees ? transformShape(s0, rotateAbout(degrees, cx, cy)) : s0, degrees }
}

// A turn by a number of degrees about the middle of the shape's box (the context bar's Turn buttons).
export function turnShape(shape: MapShape, degrees: number): MapShape {
  const b = boxOf(shape)
  if (!b || !degrees) return shape
  const [cx, cy] = middleOfBox(b)
  return transformShape(shape, rotateAbout(degrees, cx, cy))
}

// A mirror image of the shape across (left for right) or down (top for bottom) about the middle of its box. The points keep their order, so a weld or a
// door still finds its point.
export function flipShape(shape: MapShape, way: 'across' | 'down'): MapShape {
  const b = boxOf(shape)
  if (!b) return shape
  const [cx, cy] = middleOfBox(b)
  return transformShape(shape, scaleAbout(way === 'across' ? -1 : 1, way === 'down' ? -1 : 1, cx, cy))
}
