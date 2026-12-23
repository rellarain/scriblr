import type { MapShape, MapShapePoint } from '../../../../api/types'
import type { MapDraft } from './mapModel'
import { keptSymmetric } from './mapSymmetry'

// Welds on a map (ST4b, after the old Designer's welded points and shared segments): points of any shapes that share a weld id are one point, moved
// together. A run of welded points, next to each other on both shapes, is a piece the shapes share (a border two nations share): moving or curving it on
// one moves or curves it on the other. A weld two points do not hold any more is let go (the server does the same).

export interface PointRef { id: string; i: number }
export const randomWeldId = (): string => `w${Math.random().toString(36).slice(2, 9)}`

const replaceShape = (draft: MapDraft, shape: MapShape): MapDraft => ({ ...draft, shapes: draft.shapes.map(s => (s.id === shape.id ? shape : s)) })

// The other points (in any shape, this one too) that share a weld.
export function partnersOf(draft: Pick<MapDraft, 'shapes'>, weld: string, not?: PointRef): PointRef[] {
  const out: PointRef[] = []
  for (const s of draft.shapes) s.points.forEach((p, i) => { if (p.weld === weld && !(not && s.id === not.id && i === not.i)) out.push({ id: s.id, i }) })
  return out
}

// Two points welded: the second goes to the first, and both take one weld id (two welds that meet become one).
export function weldPoints(draft: MapDraft, a: PointRef, b: PointRef, makeId: () => string = randomWeldId): MapDraft {
  if (a.id === b.id && a.i === b.i) return draft
  const sa = draft.shapes.find(s => s.id === a.id), sb = draft.shapes.find(s => s.id === b.id)
  const pa = sa?.points[a.i], pb = sb?.points[b.i]
  if (!pa || !pb) return draft
  const weld = pa.weld ?? pb.weld ?? makeId()
  const old = pa.weld && pb.weld && pa.weld !== pb.weld ? pb.weld : null
  let next: MapDraft = {
    ...draft,
    shapes: draft.shapes.map(s => {
      let changed = false
      const points = s.points.map((p, i) => {
        if ((s.id === a.id && i === a.i) || (s.id === b.id && i === b.i) || (old && p.weld === old)) { changed = true; return { ...p, weld } }
        return p
      })
      return changed ? { ...s, points } : s
    }),
  }
  next = followWelds(next, a.id, [a.i])
  return next
}

// A point let go of its weld (the others keep theirs; a weld left with one point is let go too).
export function unweldPoint(draft: MapDraft, at: PointRef): MapDraft {
  const shape = draft.shapes.find(s => s.id === at.id)
  const weld = shape?.points[at.i]?.weld
  if (!shape || !weld) return draft
  const rest = partnersOf(draft, weld, at)
  return {
    ...draft,
    shapes: draft.shapes.map(s => {
      const lone = rest.length === 1 && rest[0].id === s.id
      if (s.id !== at.id && !lone) return s
      return { ...s, points: s.points.map((p, i) => ((s.id === at.id && i === at.i) || (lone && i === rest[0].i) ? { ...p, weld: null } : p)) }
    }),
  }
}

// Whether the neighbours of point i of a shape are welded to the neighbours of point j of another the same way round (1), the other way round (-1), or
// neither (0): a piece the two shapes share runs one way or the other.
function runWay(a: MapShape, i: number, b: MapShape, j: number): 0 | 1 | -1 {
  const na = a.points.length, nb = b.points.length
  const closedA = a.type !== 'line', closedB = b.type !== 'line'
  const at = (s: MapShape, k: number, n: number, closed: boolean): MapShapePoint | undefined => (closed ? s.points[(k + n) % n] : s.points[k])
  const prevA = at(a, i - 1, na, closedA)?.weld, nextA = at(a, i + 1, na, closedA)?.weld
  const prevB = at(b, j - 1, nb, closedB)?.weld, nextB = at(b, j + 1, nb, closedB)?.weld
  if ((nextA && nextA === nextB) || (prevA && prevA === prevB)) return 1
  if ((nextA && nextA === prevB) || (prevA && prevA === nextB)) return -1
  return 0
}

// After a shape changed: every other point welded to one of its points goes where that point is. Inside a piece two shapes share, the point is curved
// the same way too (its handle turned about where the piece runs the other way round). A partner shape that is symmetric stays so. `only`: the points
// of the shape that changed (none: all of them).
export function followWelds(draft: MapDraft, shapeId: string, only?: number[]): MapDraft {
  const shape = draft.shapes.find(s => s.id === shapeId)
  if (!shape) return draft
  const moved = new Map<string, Map<number, MapShapePoint>>()
  shape.points.forEach((p, i) => {
    if (!p.weld || (only && !only.includes(i))) return
    for (const ref of partnersOf(draft, p.weld, { id: shapeId, i })) {
      const other = ref.id === shapeId ? shape : draft.shapes.find(s => s.id === ref.id)!
      const q = other.points[ref.i]
      const way = ref.id === shapeId ? 0 : runWay(shape, i, other, ref.i)
      let next: MapShapePoint = { ...q, x: p.x, y: p.y }
      if (way !== 0) {
        next = { ...next, smooth: p.smooth, hx: p.hx === null ? null : way * p.hx, hy: p.hy === null ? null : way * (p.hy ?? 0) }
        if (p.hx === null || p.hy === null) next.hx = next.hy = null
      }
      if (next.x === q.x && next.y === q.y && next.smooth === q.smooth && next.hx === q.hx && next.hy === q.hy) continue
      const list = moved.get(ref.id) ?? new Map<number, MapShapePoint>()
      list.set(ref.i, next)
      moved.set(ref.id, list)
    }
  })
  if (moved.size === 0) return draft
  let next = draft
  for (const [id, points] of moved) {
    const s = next.shapes.find(x => x.id === id)!
    let changed: MapShape = { ...s, points: s.points.map((p, i) => points.get(i) ?? p) }
    if (changed.mirror && id !== shapeId) changed = keptSymmetric(changed, [...points.keys()][0]).shape
    next = replaceShape(next, changed)
  }
  return next
}

// The welded points of a shape, by index (drawn ringed while it is chosen).
export const weldedIndexes = (shape: MapShape): number[] => shape.points.flatMap((p, i) => (p.weld ? [i] : []))
