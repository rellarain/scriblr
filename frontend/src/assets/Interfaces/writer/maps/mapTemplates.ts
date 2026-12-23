import type { MapShapePoint } from '../../../../api/types'
import type { Rect } from './mapShapes'

// Template shapes: a circle, an ellipse, a rectangle, a polygon of 3 to 12 sides, a blob (seeded: the same seed, the same blob) and a ridge (a long, narrow
// outline with a jagged crest, for a mountain range), each made to fill a box on the map, then edited point by point like any shape.

// ST4b brought back the old Designer's other templates that a map's points can make (a point is a corner or a curve): a diamond, a triangle, a trapezoid,
// a star, a heart, a teardrop, a leaf, a crescent and an arc.
export type MapTemplate = 'circle' | 'ellipse' | 'rectangle' | 'polygon' | 'blob' | 'ridge' | 'diamond' | 'triangle' | 'trapezoid' | 'star' | 'heart' | 'teardrop' | 'leaf' | 'crescent' | 'arc'
export const TEMPLATES: Array<{ id: MapTemplate; name: string; title: string }> = [
  { id: 'circle', name: 'Circle', title: 'A circle in the box (as wide as its shorter side)' },
  { id: 'ellipse', name: 'Ellipse', title: 'An ellipse that fills the box' },
  { id: 'rectangle', name: 'Rectangle', title: 'A rectangle: the box itself' },
  { id: 'polygon', name: 'Polygon', title: 'A polygon with as many sides as chosen, in the box' },
  { id: 'blob', name: 'Blob', title: 'A rounded blob, a little different each time' },
  { id: 'ridge', name: 'Ridge', title: 'A long, narrow shape with a jagged crest, along the longer side of the box' },
  { id: 'diamond', name: 'Diamond', title: 'A diamond: a corner at the middle of each side of the box' },
  { id: 'triangle', name: 'Triangle', title: 'A triangle: its top at the middle of the box\u2019s top, its base along the bottom' },
  { id: 'trapezoid', name: 'Trapezoid', title: 'A trapezoid: a narrower top over the box\u2019s bottom' },
  { id: 'star', name: 'Star', title: 'A star with as many points as chosen, in the box' },
  { id: 'heart', name: 'Heart', title: 'A heart that fills the box' },
  { id: 'teardrop', name: 'Teardrop', title: 'A teardrop, its point at the top' },
  { id: 'leaf', name: 'Leaf', title: 'A leaf, pointed at the top and the bottom' },
  { id: 'crescent', name: 'Crescent', title: 'A crescent, open to the right' },
  { id: 'arc', name: 'Arc', title: 'An arch-shaped band' },
]
// The templates whose number of sides (or points) is chosen.
export const COUNTED: MapTemplate[] = ['polygon', 'star']
// The restored templates as points in a -1..1 square (a corner where `true`, else a curve), stretched to the box.
const RAW: Partial<Record<MapTemplate, Array<[number, number, boolean?]>>> = {
  diamond: [[0, -1, true], [1, 0, true], [0, 1, true], [-1, 0, true]],
  triangle: [[0, -1, true], [1, 1, true], [-1, 1, true]],
  trapezoid: [[-0.55, -1, true], [0.55, -1, true], [1, 1, true], [-1, 1, true]],
  heart: [[0, -0.45, true], [0.5, -0.95], [1, -0.4], [0, 1, true], [-1, -0.4], [-0.5, -0.95]],
  teardrop: [[0, -1, true], [0.8, 0.3], [0, 1], [-0.8, 0.3]],
  leaf: [[0, -1, true], [0.7, 0], [0, 1, true], [-0.7, 0]],
  crescent: [[0.3, -1, true], [-0.9, 0], [0.3, 1, true], [-0.2, 0]],
  arc: [[-1, 0.6, true], [-0.7, -0.5], [0, -0.95], [0.7, -0.5], [1, 0.6, true], [0.6, 0.55], [0, 0.1], [-0.6, 0.55]],
}
export const POLYGON_SIDES = { min: 3, max: 12 } as const

const corner = (x: number, y: number): MapShapePoint => ({ x, y, smooth: false, hx: null, hy: null })
const curve = (x: number, y: number): MapShapePoint => ({ x, y, smooth: true, hx: null, hy: null })

// A small seeded random number source (0..1).
export function seededRandom(seed: number): () => number {
  let s = (seed >>> 0) || 1
  return () => {
    s ^= s << 13; s >>>= 0
    s ^= s >>> 17
    s ^= s << 5; s >>>= 0
    return s / 4294967296
  }
}

// The points of a template that fills a box (in cells), clockwise from the top.
export function templatePoints(template: MapTemplate, box: Rect, opts: { sides?: number; seed?: number } = {}): MapShapePoint[] {
  const w = Math.max(0.01, box.x1 - box.x0), h = Math.max(0.01, box.y1 - box.y0)
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2
  const round = (n: number) => Math.round(n * 1000) / 1000
  const at = (rx: number, ry: number, a: number, make: typeof curve) => make(round(cx + rx * Math.sin(a)), round(cy - ry * Math.cos(a)))
  const raw = RAW[template]
  if (raw) return raw.map(([u, v, sharp]) => (sharp ? corner : curve)(round(cx + (u * w) / 2), round(cy + (v * h) / 2)))
  switch (template) {
    case 'star': {
      const n = Math.round(Math.min(POLYGON_SIDES.max, Math.max(POLYGON_SIDES.min, opts.sides ?? 5)))
      return Array.from({ length: n * 2 }, (_, i) => { const k = i % 2 === 0 ? 1 : 0.45; return at((w / 2) * k, (h / 2) * k, (i / (n * 2)) * Math.PI * 2, corner) })
    }
    case 'rectangle':
      return [corner(box.x0, box.y0), corner(box.x1, box.y0), corner(box.x1, box.y1), corner(box.x0, box.y1)]
    case 'circle': {
      const r = Math.min(w, h) / 2
      return Array.from({ length: 8 }, (_, i) => at(r, r, (i / 8) * Math.PI * 2, curve))
    }
    case 'ellipse':
      return Array.from({ length: 8 }, (_, i) => at(w / 2, h / 2, (i / 8) * Math.PI * 2, curve))
    case 'polygon': {
      const n = Math.round(Math.min(POLYGON_SIDES.max, Math.max(POLYGON_SIDES.min, opts.sides ?? 6)))
      return Array.from({ length: n }, (_, i) => at(w / 2, h / 2, (i / n) * Math.PI * 2, corner))
    }
    case 'blob': {
      const rand = seededRandom(opts.seed ?? 1)
      const n = 9
      return Array.from({ length: n }, (_, i) => {
        const k = 0.72 + rand() * 0.28
        return at((w / 2) * k, (h / 2) * k, ((i + (rand() - 0.5) * 0.4) / n) * Math.PI * 2, curve)
      })
    }
    case 'ridge': {
      // Along the longer side: a crest of peaks on one side and a smoother foot on the other, coming to points at both ends.
      const rand = seededRandom(opts.seed ?? 7)
      const along = w >= h
      const len = along ? w : h, depth = along ? h : w
      const n = Math.max(4, Math.min(14, Math.round(len / Math.max(0.5, depth * 0.6))))
      const top: MapShapePoint[] = [], foot: MapShapePoint[] = []
      for (let i = 0; i <= n; i += 1) {
        const t = i / n
        const swell = Math.sin(t * Math.PI)
        const crest = (0.5 - swell * (i % 2 === 0 ? 0.5 : 0.28 + rand() * 0.12)) * depth
        const base = (0.5 + swell * 0.42) * depth
        const pt = (u: number, v: number, make: typeof curve) => (along ? make(round(box.x0 + u), round(box.y0 + v)) : make(round(box.x0 + depth - v), round(box.y0 + u)))
        if (i > 0 && i < n) { top.push(pt(t * len, crest, corner)); foot.push(pt(t * len, base, curve)) }
        else top.push(pt(t * len, depth / 2, corner))
      }
      return [...top, ...foot.reverse()]
    }
    default:
      return []
  }
}

// A box from two points (in either order); with `square` it is as wide as it is tall, growing from the first point.
export function boxFrom(a: [number, number], b: [number, number], square = false): Rect {
  let [x1, y1] = b
  if (square) {
    const d = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))
    x1 = a[0] + Math.sign(b[0] - a[0] || 1) * d
    y1 = a[1] + Math.sign(b[1] - a[1] || 1) * d
  }
  return { x0: Math.min(a[0], x1), y0: Math.min(a[1], y1), x1: Math.max(a[0], x1), y1: Math.max(a[1], y1) }
}
