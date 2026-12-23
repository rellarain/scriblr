import type { MapCrossingKind, MapRoad, MapRoadSurface, MapShape } from '../../../../api/types'
import { inflowsOf, isRiver, riverOf, riverPath, widthAt } from './mapRivers'

// Roads (Setting and Timeline ST7): a line with a surface (paved, cobbled, gravel, dirt, or a trail), joined to the roads it is drawn onto at welded
// junctions (moving a junction moves every road there). Where a road crosses a river a bridge is drawn (the user's answer: "Always a bridge"), and each
// crossing can be made a ford, a ferry or nothing instead. A road or a trail drawn before ST7 (a line in the road style, or dotted) is read as one.

export const SURFACES: Array<{ id: MapRoadSurface; name: string; title: string }> = [
  { id: 'paved', name: 'Paved', title: 'Laid with stone or tar: a highway, a king\u2019s road' },
  { id: 'cobbled', name: 'Cobbled', title: 'Cobbles: a town street' },
  { id: 'gravel', name: 'Gravel', title: 'Gravel or crushed stone' },
  { id: 'dirt', name: 'Dirt', title: 'Beaten earth: a cart track' },
  { id: 'trail', name: 'Trail', title: 'A footpath, drawn dotted' },
]
export const SURFACE_NAMES: Record<MapRoadSurface, string> = { paved: 'Paved', cobbled: 'Cobbled', gravel: 'Gravel', dirt: 'Dirt', trail: 'Trail' }
// How a road's surface is drawn between its edges: its colour (none: the plate of the map's look), and the dash over it.
export const SURFACE_LOOK: Record<Exclude<MapRoadSurface, 'trail'>, { fill: string | null; dash: number[] | null; mark: string | null }> = {
  paved: { fill: null, dash: null, mark: null },
  cobbled: { fill: '#cbbfae', dash: [2, 2], mark: '#8f8270' },
  gravel: { fill: '#d9d1bd', dash: [1, 3], mark: '#9c927c' },
  dirt: { fill: '#c49a62', dash: null, mark: null },
}

export const CROSSINGS: Array<{ id: MapCrossingKind; name: string; title: string }> = [
  { id: 'bridge', name: 'Bridge', title: 'The road crosses on a bridge' },
  { id: 'ford', name: 'Ford', title: 'The road goes through the water, where it is shallow' },
  { id: 'ferry', name: 'Ferry', title: 'A boat takes travellers across' },
  { id: 'none', name: 'Nothing', title: 'The road stops at the water on each side' },
]
export const CROSSING_NAMES: Record<MapCrossingKind, string> = { bridge: 'Bridge', ford: 'Ford', ferry: 'Ferry', none: 'Nothing' }

// ---- what is a road ----

export function isRoad(s: Pick<MapShape, 'type' | 'style' | 'route' | 'road' | 'river' | 'color'>): boolean {
  if (s.type !== 'line' || s.route || s.river) return false
  return !!s.road || s.style === 'road' || s.style === 'dotted'
}

export function roadOf(s: Pick<MapShape, 'road' | 'style'>): MapRoad {
  return s.road ?? { surface: s.style === 'dotted' ? 'trail' : 'paved' }
}

// A road laid with another surface: a trail is drawn dotted, the others as a road between two edges.
export function withSurface(shape: MapShape, surface: MapRoadSurface): MapShape {
  const road = roadOf(shape)
  return { ...shape, road: { ...road, surface }, style: surface === 'trail' ? 'dotted' : 'road' }
}

// ---- crossings ----

export interface Crossing {
  road: MapShape
  river: MapShape
  // Which crossing of this river this is along the road (from its first point), where (cells), the way the road runs there and the way the river does
  // (unit vectors), how wide the river is there (cells), and what is there.
  n: number
  x: number
  y: number
  ux: number
  uy: number
  rx: number
  ry: number
  width: number
  kind: MapCrossingKind
}

const boxOf = (pts: Array<{ x: number; y: number }>) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  return { x0, y0, x1, y1 }
}

// Where two pieces meet: the fraction along each (none when they do not).
function meet(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): [number, number] | null {
  const r1 = bx - ax, r2 = by - ay, s1 = dx - cx, s2 = dy - cy
  const den = r1 * s2 - r2 * s1
  if (Math.abs(den) < 1e-12) return null
  const t = ((cx - ax) * s2 - (cy - ay) * s1) / den
  const u = ((cx - ax) * r2 - (cy - ay) * r1) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null
}

// Every crossing of the roads with the rivers, in order along each road. `all`: the map's shapes, for the rivers that join each river (it is wider below).
export function crossingsOf(roads: MapShape[], rivers: MapShape[], all: MapShape[] = rivers): Crossing[] {
  const out: Crossing[] = []
  const riverInfo = rivers.filter(r => r.points.length >= 2).map(r => ({ r, path: riverPath(r), box: boxOf(riverPath(r).pts), inflows: inflowsOf(all, r) }))
  for (const road of roads) {
    if (road.points.length < 2) continue
    const rp = riverPath(road)
    const rb = boxOf(rp.pts)
    const kinds = new Map((roadOf(road).crossings ?? []).map(c => [`${c.river}|${c.n}`, c.kind]))
    for (const { r, path, box, inflows } of riverInfo) {
      if (box.x1 < rb.x0 || box.x0 > rb.x1 || box.y1 < rb.y0 || box.y0 > rb.y1) continue
      const found: Array<Omit<Crossing, 'n' | 'kind'> & { along: number }> = []
      for (let i = 0; i + 1 < rp.pts.length; i += 1) {
        const a = rp.pts[i], b = rp.pts[i + 1]
        for (let k = 0; k + 1 < path.pts.length; k += 1) {
          const c = path.pts[k], d = path.pts[k + 1]
          const m = meet(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y)
          // (Each piece holds its start and not its end, but the last; so a crossing on a point the pieces share is found once.)
          if (!m || (m[0] > 1 - 1e-9 && i + 2 < rp.pts.length) || (m[1] > 1 - 1e-9 && k + 2 < path.pts.length)) continue
          const la = Math.hypot(b.x - a.x, b.y - a.y) || 1, lr = Math.hypot(d.x - c.x, d.y - c.y) || 1
          const f = path.length > 0 ? (c.d + (d.d - c.d) * m[1]) / path.length : 0
          found.push({
            road, river: r, along: a.d + (b.d - a.d) * m[0], x: a.x + (b.x - a.x) * m[0], y: a.y + (b.y - a.y) * m[0],
            ux: (b.x - a.x) / la, uy: (b.y - a.y) / la, rx: (d.x - c.x) / lr, ry: (d.y - c.y) / lr, width: widthAt(riverOf(r), f, inflows, path.length),
          })
        }
      }
      found.sort((p, q) => p.along - q.along)
      found.forEach((c, n) => {
        out.push({ road: c.road, river: c.river, x: c.x, y: c.y, ux: c.ux, uy: c.uy, rx: c.rx, ry: c.ry, width: c.width, n, kind: kinds.get(`${r.id}|${n}`) ?? 'bridge' })
      })
    }
  }
  return out
}

// A road with one of its crossings made something else (a bridge is not kept: it is what a crossing is when nothing is said of it).
export function setCrossing(road: MapShape, river: string, n: number, kind: MapCrossingKind): MapShape {
  const r = roadOf(road)
  const rest = (r.crossings ?? []).filter(c => !(c.river === river && c.n === n))
  return { ...road, road: { ...r, crossings: kind === 'bridge' ? rest : [...rest, { river, n, kind }] } }
}

// The roads a road meets at its junctions (welded points they share).
export function roadsMet(shapes: MapShape[], road: MapShape): MapShape[] {
  const welds = new Set(road.points.flatMap(p => (p.weld ? [p.weld] : [])))
  if (welds.size === 0) return []
  return shapes.filter(s => s.id !== road.id && isRoad(s) && s.points.some(p => p.weld && welds.has(p.weld)))
}

// The rivers and roads of a set of shapes (the crossings are between them).
export const riversAndRoads = (shapes: MapShape[]) => ({ rivers: shapes.filter(s => isRiver(s)), roads: shapes.filter(s => isRoad(s)) })
