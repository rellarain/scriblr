import type { MapBase, MapDoc, MapShape, MapShapePoint } from '../../../../api/types'
import { FEET_PER_METRE, levelDef } from './mapLevels'
import { cutRiver, isRiver, riverPath, scaleRiver } from './mapRivers'
import type { AboveLand } from './mapHeights'
import { apply, transformShape, type Mat } from './mapTransform'

// What a place's map takes from the map it is inside (ST5; setting-timeline-v1.md, Links and outlines, and Before ST5). Live: worked out again from
// the map above whenever it changes, never saved on the place's map.
//  - The outline: the place's shape on the map above, which is the edge of this map (stored there; locked here until unlocked).
//  - The ground: the map above's base and biome areas under everything here (with their heights), the place's own biome areas on top ("the ground
//    from above wins" over its own Base).
//  - Lines: the rivers, roads and trails, borders, canyons and bridges of the map above, unless a line drawn here refines one (`refines`).
//  - Neighbours: the regions round it on the map above (the places beside it among them), drawn faded outside the outline.
// Only between maps drawn alike: land from land, space from space, and a building's grounds from the land round it. A planet's surface takes nothing
// from its star system.

export interface Inherited {
  parentId: string
  // The shared outline in this map's squares (its id on the map above is `outlineId`), or none when the map above has none for it.
  outline: MapShape | null
  outlineId: string | null
  base: MapBase
  ground: MapShape[]
  lines: MapShape[]
  // The lines it has refined (drawn again as its own): the ones from above are still drawn round the map, past its own squares.
  refined: MapShape[]
  neighbours: MapShape[]
  // The places beside it: their outlines here, and the maps they open.
  siblings: Array<{ mapId: string; shape: MapShape }>
  // ST8: the land of the map above, sampled under this map for its heights (its contours and spot heights too).
  above: AboveLand
}

// Ids of what is taken are marked, so they never meet the map's own.
export const UP = 'up:'
export const isUp = (id: string): boolean => id.startsWith(UP)
export const upId = (id: string): string => id.slice(UP.length)

// Whether a map drawn one way takes from a map drawn another.
export function drawnAlike(parent: MapDoc['level'], child: MapDoc['level']): boolean {
  const a = levelDef(parent).drawn, b = levelDef(child).drawn
  return a === b || (b === 'materials' && a === 'biomes')
}

// The lines a place's map takes: rivers (ST7: a river line, or a solid line of a blue drawn before), roads and trails, borders (not routes), canyons
// and bridges.
export function takesLine(s: Pick<MapShape, 'type' | 'style' | 'color' | 'route' | 'river' | 'road'>): boolean {
  if (s.type !== 'line' || s.route) return false
  if (s.road || s.style === 'road' || s.style === 'dotted' || s.style === 'dashed' || s.style === 'canyon' || s.style === 'bridge') return true
  return isRiver(s)
}

// From the map above's squares into this map's.
export function toChild(frame: NonNullable<MapDoc['frame']>): Mat {
  const k = 1 / frame.scale
  return [k, 0, 0, k, -frame.x * k, -frame.y * k]
}
// From this map's squares onto the map above.
export function toParent(frame: NonNullable<MapDoc['frame']>): Mat {
  return [frame.scale, 0, 0, frame.scale, frame.x, frame.y]
}

// A shape of the map above in this map's squares: its points, line width, slope and height (in this map's height unit), on one of this map's layers.
function brought(s: MapShape, m: Mat, k: number, layerId: string, heightK: number): MapShape {
  const t = transformShape(s, m)
  return {
    ...t, id: `${UP}${s.id}`, layerId, width: Math.round((s.width / k) * 1e4) / 1e4,
    ...(s.type === 'biome' ? { slope: (s.slope ?? 0) / k, height: (s.height ?? 0) * heightK } : {}),
    // ST7: a river's widths in this map's squares; a lake's level in this map's height unit, and the point it was filled from here.
    ...(s.river ? { river: scaleRiver(s.river, k) } : {}),
    ...(s.lake ? { lake: { level: s.lake.level * heightK, x: apply(m, s.lake.x, s.lake.y)[0], y: apply(m, s.lake.x, s.lake.y)[1] } } : {}),
    // ST8: a contour or spot height from above at its height in this map's unit (drawn in the Heights view; the land itself is sampled from above).
    ...(s.contour ? { contour: { ...s.contour, height: s.contour.height * heightK } } : {}),
    // What is taken is not welded, symmetric nor anyone's outline here.
    points: t.points.map(p => (p.weld ? { ...p, weld: null } : p)), mirror: null, outlineOf: null,
  }
}

// What `child` takes from `parent` (the map it is inside): none when it is not pinned on it, or when the two are drawn differently. ST8: `parentAbove`
// is what the parent itself takes from the map above it, so the land goes down every map of the chain.
export function inheritFrom(parent: MapDoc, child: MapDoc, parentAbove: AboveLand | null = null): Inherited | null {
  const frame = child.frame
  if (!frame || frame.parent !== parent.id || child.parentId !== parent.id || !drawnAlike(parent.level, child.level)) return null
  const m = toChild(frame), k = frame.scale
  const terrain = child.layers.find(l => l.kind === 'terrain')?.id ?? 'terrain'
  const shapesLayer = child.layers.find(l => l.kind === 'shapes')?.id ?? child.layers.find(l => l.kind !== 'terrain')?.id ?? 'shapes'
  const heightK = parent.units === 'imperial' && child.units !== 'imperial' ? 1 / FEET_PER_METRE : parent.units !== 'imperial' && child.units === 'imperial' ? FEET_PER_METRE : 1
  const shown = new Set(parent.layers.filter(l => l.visible).map(l => l.id))
  const land = new Set(parent.layers.filter(l => l.kind === 'terrain').map(l => l.id))
  const refined = new Set(child.shapes.flatMap(s => (s.refines ? [s.refines] : [])))
  const own = parent.shapes.find(s => s.outlineOf === child.id && s.points.length > 0) ?? null
  const ground: MapShape[] = [], lines: MapShape[] = [], refinedLines: MapShape[] = [], neighbours: MapShape[] = [], siblings: Inherited['siblings'] = []
  for (const s of parent.shapes) {
    if (s.type === 'orbit' || !shown.has(s.layerId) || s === own) continue
    if (s.type === 'biome' && land.has(s.layerId)) { ground.push(brought(s, m, k, terrain, heightK)); continue }
    if (s.type === 'line') { if (takesLine(s)) (refined.has(s.id) ? refinedLines : lines).push(brought(s, m, k, shapesLayer, 1)); continue }
    // Markers are not taken (they would be drawn many times their size), but a place's outline is, whatever it is drawn as.
    if (s.style === 'halo' && !s.outlineOf) continue
    const n = brought(s, m, k, shapesLayer, 1)
    neighbours.push(n)
    if (s.outlineOf) siblings.push({ mapId: s.outlineOf, shape: n })
  }
  const base = { biome: parent.base.biome, height: Math.round(parent.base.height * heightK) }
  return {
    parentId: parent.id, outline: own ? { ...brought(own, m, k, shapesLayer, 1), id: `${UP}outline` } : null, outlineId: own?.id ?? null,
    base, ground, lines, refined: refinedLines, neighbours, siblings,
    above: { land: { width: parent.width, height: parent.height, base: parent.base, shapes: parent.shapes, layers: parent.layers, level: parent.level, units: parent.units, heightRange: parent.heightRange, above: parentAbove }, frame, heightK },
  }
}

// The map as its ground is drawn: the base and biome areas from above under its own biome areas (its heights worked out from them all).
export function withGround<T extends Pick<MapDoc, 'base' | 'shapes'>>(draft: T, inh: Inherited | null | undefined): T & { above?: AboveLand | null } {
  if (!inh) return draft
  return { ...draft, base: inh.base, shapes: [...inh.ground, ...draft.shapes], above: inh.above }
}

// An outline edited on the place's map (unlocked there) as it is kept on the map above.
export function outlineOnParent(edited: MapShape, original: MapShape, frame: NonNullable<MapDoc['frame']>): MapShape {
  const t = transformShape({ ...edited, mirror: edited.mirror ?? null }, toParent(frame))
  return { ...original, points: t.points, holes: t.holes ?? original.holes, mirror: t.mirror ?? original.mirror ?? null }
}

// A line taken from above, drawn again here as the place's own (its piece inside this map, cut where it crosses the edge), refining it: the one from above
// is no longer drawn here. None when it does not cross the map.
export function refineLine(taken: MapShape, id: string, width: number, height: number): MapShape | null {
  const pts = taken.points
  let first = -1, last = -1, t0 = 0, t1 = 1
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const c = clipSegment(pts[i], pts[i + 1], width, height)
    if (!c) continue
    if (first < 0) { first = i; t0 = c[0] }
    last = i; t1 = c[1]
  }
  if (first < 0) return null
  const r4 = (n: number) => Math.round(n * 1e4) / 1e4
  const hold = (x: number, y: number) => ({ x: r4(Math.min(width, Math.max(0, x))), y: r4(Math.min(height, Math.max(0, y))) })
  const along = (i: number, t: number) => hold(pts[i].x + (pts[i + 1].x - pts[i].x) * t, pts[i].y + (pts[i + 1].y - pts[i].y) * t)
  // An end cut at the edge is a corner there; an end inside keeps its curve.
  const cutEnd = (p: MapShapePoint, at: { x: number; y: number }, cut: boolean): MapShapePoint => ({ ...p, ...at, weld: null, ...(cut ? { smooth: false, hx: null, hy: null } : {}) })
  const piece = [
    cutEnd(pts[first], along(first, t0), t0 > 0),
    ...pts.slice(first + 1, last + 1).map(p => ({ ...p, ...hold(p.x, p.y), weld: null })),
    cutEnd(pts[last + 1], along(last, t1), t1 < 1),
  ]
  const line: MapShape = { ...taken, id, refines: upId(taken.id), points: piece, width: Math.min(4, Math.max(0.05, Math.round(taken.width * 100) / 100)) }
  // ST7: a river keeps its widths and stretches on the piece drawn here (where the piece begins and ends along the river from above).
  if (!taken.river) return line
  const path = riverPath(taken), L = path.length || 1
  const fractionAt = (k: number, t: number) => {
    const a = pts[k], b = pts[k + 1]
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t
    let best = 0, bd = Infinity
    for (const q of path.pts) { const dd = Math.hypot(q.x - x, q.y - y); if (dd < bd) { bd = dd; best = q.d } }
    return best / L
  }
  const river = cutRiver(taken.river, fractionAt(first, t0), fractionAt(last, t1))
  const held = (n: number) => Math.min(60, Math.max(0.01, Math.round(n * 1000) / 1000))
  return { ...line, river: { ...river, source: held(river.source), mouth: held(river.mouth) }, width: held(Math.max(river.source, river.mouth)) }
}
// The part of a segment inside the map (Liang-Barsky): from and to, as fractions along it; none when it misses the map.
function clipSegment(a: { x: number; y: number }, b: { x: number; y: number }, width: number, height: number): [number, number] | null {
  const dx = b.x - a.x, dy = b.y - a.y
  let lo = 0, hi = 1
  for (const [p, q] of [[-dx, a.x], [dx, width - a.x], [-dy, a.y], [dy, height - a.y]] as const) {
    if (p === 0) { if (q < 0) return null; continue }
    const t = q / p
    if (p < 0) { if (t > hi) return null; lo = Math.max(lo, t) } else { if (t < lo) return null; hi = Math.min(hi, t) }
  }
  return lo <= hi ? [lo, hi] : null
}

// Where a point of the map above is here (for a place's popup or a pin).
export const pointHere = (frame: NonNullable<MapDoc['frame']>, x: number, y: number): [number, number] => apply(toChild(frame), x, y)
