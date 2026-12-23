import type { MapOpening, MapOpeningState, MapShape, MapUnits, MapWall, MapWallMaterial } from '../../../../api/types'
import type { StoryPoint } from '../characters/story'
import { insideShape } from './mapOutline'
import { holdsOpenings, isRoom, pieceLengths } from './mapOpenings'
import { bezierAt, isClosed, segmentsOf, type Segment } from './mapShapes'

// Walls (ST6; setting-timeline-v1.md, The shape builder: Walls, Doors and windows), pure. A room is a closed shape whose edges are its walls (`wall`: what
// they are built of, how high and how thick); a wall line is a line drawn in the wall style (its thickness is its width); a thick wall shape is a closed
// shape drawn in the wall style, filled with its material (curved castle walls, ruins). Two rooms sharing an edge share one wall: each draws it, and a door
// in either cuts it in both. A door names the rooms on its two sides.

export const WALL_MATERIALS: Array<{ id: MapWallMaterial; name: string; color: string }> = [
  { id: 'stone', name: 'Stone', color: '#8c867d' },
  { id: 'brick', name: 'Brick', color: '#9a4b35' },
  { id: 'timber', name: 'Timber', color: '#7a5634' },
  { id: 'plaster', name: 'Plaster', color: '#d6cdbb' },
  { id: 'iron', name: 'Iron', color: '#4f555c' },
]
export const WALL_HEIGHT = { min: 0, max: 1000 } as const
export const WALL_THICKNESS = { min: 0.05, max: 4 } as const
// Floors that are grounds, not rooms: a floor area of one of these is not walled when it is made.
export const OUTDOOR_FLOORS = new Set(['grass', 'dirt', 'paving', 'outside'])

export const OPENING_STATES: Array<{ id: MapOpeningState; name: string; title: string }> = [
  { id: 'closed', name: 'Closed', title: 'Closed: its leaf across the gap' },
  { id: 'open', name: 'Open', title: 'Open: its leaf swung back' },
  { id: 'locked', name: 'Locked', title: 'Locked: closed, with a lock' },
  { id: 'bricked', name: 'Bricked up', title: 'Bricked up: the wall goes on over it' },
]

// A new room's walls: stone, a storey high (3 m or 10 ft), a quarter of a cell thick.
export const defaultWall = (units: MapUnits | undefined): MapWall => ({ material: 'stone', height: units === 'imperial' ? 10 : 3, thickness: 0.25 })
export const wallColour = (wall: Pick<MapWall, 'material'> | null | undefined): string => WALL_MATERIALS.find(m => m.id === wall?.material)?.color ?? WALL_MATERIALS[0].color
export const materialName = (id: string | undefined): string => WALL_MATERIALS.find(m => m.id === id)?.name ?? 'Stone'

export { holdsOpenings, isRoom }
// A thick wall shape: a closed shape drawn in the wall style, filled with its material.
export const isThickWall = (s: Pick<MapShape, 'type' | 'style'>): boolean => isClosed(s) && s.type !== 'orbit' && s.style === 'wall'
// How thick a wall is drawn, in cells: a room's own thickness; a wall line's bar is half as wide again as its width (as M5 drew it).
export const wallThickness = (s: Pick<MapShape, 'type' | 'width'> & Partial<Pick<MapShape, 'wall'>>): number => (s.type === 'line' ? s.width * 1.6 : s.wall?.thickness ?? 0.25)

// The ends of an opening's stretch are a gap in the wall unless the wall goes on over it: bricked up, or a secret door that is not open.
export const isGap = (o: Pick<MapOpening, 'kind'>, state: MapOpeningState): boolean => state !== 'bricked' && (o.kind !== 'secret' || state === 'open')

// ---- openings over the story ----

// An opening's state at a point of the story ('' = from the start): its own, then each change at or before the point, in the order of the story (a change
// at a point the outline no longer has is left out).
export function openingStateAt(o: Pick<MapOpening, 'state' | 'changes'>, points: StoryPoint[], at: string): MapOpeningState {
  const start = o.state ?? 'closed'
  if (!at || !o.changes?.length) return start
  const order = new Map(points.map(p => [p.id, p.index]))
  const here = order.get(at)
  if (here === undefined) return start
  let state = start
  for (const c of [...o.changes].filter(c => order.has(c.at)).sort((a, b) => order.get(a.at)! - order.get(b.at)!)) {
    if (order.get(c.at)! > here) break
    state = c.state
  }
  return state
}

// An opening's state set from a point on ('' = from the start): a change there replaced, or a new one; the same state as before the point takes the change away.
export function setStateFrom(o: MapOpening, points: StoryPoint[], at: string, state: MapOpeningState, makeId: () => string): MapOpening {
  if (!at) return { ...o, state }
  const others = (o.changes ?? []).filter(c => c.at !== at)
  const before = openingStateAt({ state: o.state, changes: others }, points, previousPoint(points, at))
  const changes = before === state ? others : [...others, { id: o.changes?.find(c => c.at === at)?.id ?? makeId(), at, state }]
  return { ...o, changes }
}
const previousPoint = (points: StoryPoint[], at: string): string => {
  const i = points.findIndex(p => p.id === at)
  return i > 0 ? points[i - 1].id : ''
}

// ---- where openings are ----

// An opening as it lies on the map: its middle, the way its wall runs there, and the wall's thickness.
export interface PlacedOpening { shapeId: string; opening: MapOpening; x: number; y: number; ux: number; uy: number; thickness: number }

export function placedOpenings(shapes: MapShape[]): PlacedOpening[] {
  const out: PlacedOpening[] = []
  for (const s of shapes) {
    if (!s.openings?.length || !holdsOpenings(s)) continue
    const segs = segmentsOf(s)
    for (const o of s.openings) {
      const seg = segs[o.seg]
      if (!seg) continue
      const [x, y] = bezierAt(seg, o.t)
      const [ux, uy] = tangent(seg, o.t)
      out.push({ shapeId: s.id, opening: o, x, y, ux, uy, thickness: wallThickness(s) })
    }
  }
  return out
}
function tangent(seg: Segment, t: number): [number, number] {
  const [x0, y0] = bezierAt(seg, Math.max(0, t - 0.01)), [x1, y1] = bezierAt(seg, Math.min(1, t + 0.01))
  const len = Math.hypot(x1 - x0, y1 - y0) || 1
  return [(x1 - x0) / len, (y1 - y0) / len]
}

// The nearest point of one piece to (x, y): how far along it (0-1) and how far away.
function nearestOnPiece(seg: Segment, x: number, y: number): { t: number; dist: number } {
  if (seg.straight) {
    const dx = seg.b[0] - seg.a[0], dy = seg.b[1] - seg.a[1]
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - seg.a[0]) * dx + (y - seg.a[1]) * dy) / len2))
    return { t, dist: Math.hypot(x - (seg.a[0] + dx * t), y - (seg.a[1] + dy * t)) }
  }
  let best = { t: 0, dist: Infinity }
  for (let k = 0; k <= 32; k += 1) {
    const [px, py] = bezierAt(seg, k / 32)
    const d = Math.hypot(x - px, y - py)
    if (d < best.dist) best = { t: k / 32, dist: d }
  }
  return best
}

export interface Gap { from: number; to: number; opening: MapOpening; own: boolean }

// The stretches of a wall (a wall line or a room) that its own openings and those of the walls lying along it take (a door in the room beside it), per
// piece, in order along it. An opening that does not make a gap (bricked up, a closed secret door) is kept with `from` = `to` = its middle.
export function wallGaps(shape: MapShape, placed: PlacedOpening[], stateOf: (o: MapOpening) => MapOpeningState): Map<number, Gap[]> {
  const out = new Map<number, Gap[]>()
  const segs = segmentsOf(shape)
  const lengths = pieceLengths(shape)
  const add = (seg: number, t: number, o: MapOpening, own: boolean) => {
    const len = lengths[seg]
    if (!len) return
    const half = isGap(o, stateOf(o)) ? o.width / 2 / len : 0
    out.set(seg, [...(out.get(seg) ?? []), { from: Math.max(0, t - half), to: Math.min(1, t + half), opening: o, own }])
  }
  for (const o of shape.openings ?? []) if (segs[o.seg]) add(o.seg, o.t, o, true)
  const th = wallThickness(shape)
  for (const p of placed) {
    if (p.shapeId === shape.id) continue
    segs.forEach((seg, i) => {
      const near = nearestOnPiece(seg, p.x, p.y)
      if (near.dist > Math.max(th, p.thickness) / 2 + 0.05) return
      const [ux, uy] = tangent(seg, near.t)
      if (Math.abs(ux * p.ux + uy * p.uy) < 0.9) return
      add(i, near.t, p.opening, false)
    })
  }
  for (const list of out.values()) list.sort((a, b) => a.from - b.from)
  return out
}

// The rooms on the two sides of an opening (by their names, '' for one without, null outside any room): the topmost room, else a named closed floor
// area, a little way off the wall each side. The side a door swings to first.
export function roomsBeside(shapes: MapShape[], p: PlacedOpening): [string | null, string | null] {
  const side = p.opening.flip ? -1 : 1
  const nx = -p.uy * side, ny = p.ux * side
  const d = p.thickness / 2 + 0.15
  const at = (x: number, y: number): string | null => {
    let room: MapShape | null = null, area: MapShape | null = null
    for (const s of shapes) {
      if (s.type === 'line' || s.type === 'orbit' || isThickWall(s) || !insideShape(s, x, y)) continue
      if (isRoom(s)) room = s
      else if (s.name) area = s
    }
    const found = room ?? area
    return found ? found.name ?? '' : null
  }
  return [at(p.x + nx * d, p.y + ny * d), at(p.x - nx * d, p.y - ny * d)]
}

// What an opening joins, in words: "Kitchen and Common room", "Hall and the outside".
export function joinsWords([a, b]: [string | null, string | null]): string {
  const name = (n: string | null) => (n === null ? 'the outside' : n || 'a room')
  return `${name(a)} and ${name(b)}`
}
