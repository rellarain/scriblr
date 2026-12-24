import type { MapDoc, MapShape } from '../../../../api/types'
import { mapHeightRange } from './mapHeights'
import { insideShape } from './mapOutline'
import { flatten } from './mapShapes'

// Contours and spot heights (Setting and Timeline ST8): the land's heights are drawn as closed contour shapes, each at one height, and spot heights, each
// a point at a height; the land between them is smoothed (mapRelief.ts). A contour is drawn a step above the one round it (or a step below: a hollow),
// the step set for each map; its height can be typed over. Both are shapes of the land (biome shapes with no biome), kept with `contour`.

export const isElevation = (s: Pick<MapShape, 'contour'>): boolean => !!s.contour
export const isContour = (s: Pick<MapShape, 'contour'>): boolean => !!s.contour && !s.contour.spot
export const isSpot = (s: Pick<MapShape, 'contour'>): boolean => !!s.contour?.spot

// A round number near `raw`: 1, 2 or 5 times a power of ten.
export function niceStep(raw: number): number {
  if (!(raw > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = raw / p
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
}

// The step between one contour and the next on a map: its own, or a round number about a twentieth of its range of heights (100 m on a regional map).
export function heightStepOf(draft: Pick<MapDoc, 'heightStep' | 'level' | 'units' | 'heightRange'>): number {
  if (draft.heightStep && draft.heightStep > 0) return draft.heightStep
  return niceStep(mapHeightRange(draft) / 20)
}

// The middle of a shape's points (a spot height's point).
export function spotAt(s: Pick<MapShape, 'points'>): { x: number; y: number } {
  let x = 0, y = 0
  for (const p of s.points) { x += p.x; y += p.y }
  const n = Math.max(1, s.points.length)
  return { x: x / n, y: y / n }
}

const areaOf = (s: MapShape) => {
  const r = flatten(s, 4)
  let a = 0
  for (let i = 0; i < r.length; i += 1) { const p = r[i], q = r[(i + 1) % r.length]; a += p.x * q.y - q.x * p.y }
  return Math.abs(a / 2)
}

// The contour round some points: the smallest of the map's contours (and those taken from above) holding them all. None when no contour holds them.
export function contourAround(shapes: MapShape[], points: Array<{ x: number; y: number }>, without?: string): MapShape | null {
  let best: MapShape | null = null, bestArea = Infinity
  for (const s of shapes) {
    if (!isContour(s) || s.id === without || points.length === 0) continue
    if (!points.every(p => insideShape(s, p.x, p.y))) continue
    const a = areaOf(s)
    if (a < bestArea) { bestArea = a; best = s }
  }
  return best
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step
const tidy = (n: number) => Math.round(n * 100) / 100

// The height a contour drawn round some points takes: a step above the one round it (a step below, `hollow`); with none round it, a step above (below)
// the land there, at a whole number of steps.
export function contourHeight(shapes: MapShape[], points: Array<{ x: number; y: number }>, step: number, groundAt: (x: number, y: number) => number, hollow = false, without?: string): number {
  const outer = contourAround(shapes, points, without)
  const sign = hollow ? -1 : 1
  if (outer?.contour) return tidy(outer.contour.height + sign * step)
  const m = spotAt({ points: points.map(p => ({ ...p, smooth: false, hx: null, hy: null })) })
  return tidy(roundTo(groundAt(m.x, m.y), step) + sign * step)
}

// Whether a contour is a hollow: lower than the one round it (or, with none round it, than the land there without it).
export function isHollow(shape: MapShape, shapes: MapShape[], groundAt: (x: number, y: number) => number): boolean {
  if (!shape.contour) return false
  const outer = contourAround(shapes, shape.points, shape.id)
  if (outer?.contour) return shape.contour.height < outer.contour.height
  const m = spotAt(shape)
  return shape.contour.height < groundAt(m.x, m.y)
}

// The little diamond a spot height is kept as (its middle is the point), half a cell round.
export const SPOT_RADIUS = 0.4
export function spotPoints(x: number, y: number, r = SPOT_RADIUS): Array<[number, number]> {
  return [[x, y - r], [x + r, y], [x, y + r], [x - r, y]]
}
