import type { MapShape } from '../../../../api/types'
import type { BiomeIndex } from './mapBiomes'
import { heightStepOf, spotPoints } from './mapContours'
import { fitRing, ringArea, traceRings, type Grid } from './mapGenerate'
import { buildHeights, mapHeightRange, type AboveLand, type HeightGrid, type LandDraft } from './mapHeights'
import type { MapDraft } from './mapModel'
import type { XY } from './mapOutline'
import { makeBiomeShape } from './mapShapes'

// Old heights made contours (Setting and Timeline ST8, "Turn all into contours"): a map whose biome areas raise, lower or set the land is given contour
// shapes and spot heights for what those areas did, and the areas keep the height of the land under them. The heights are worked out twice, with the
// areas' heights and without them; where they differ (the relief) the land is traced at each step of the map (more steps apart when there would be too
// many contours), and each hill or hollow gets a spot height at its top or bottom. Areas that only changed the height (no biome, no name, no lake) go.
// Done when the map is opened in the editor; the file as it was is kept as a backup by the server (format 15).

export const MAX_CONVERTED = 120
const MAX_SPOTS = 40
const RING_POINTS = 160

// (`above`: on a place's map, the land of the map above, so the contours are at the heights the land is drawn at there.)
type Draft = Pick<MapDraft, 'width' | 'height' | 'base' | 'shapes' | 'layers' | 'level' | 'units' | 'heightRange' | 'heightStep'> & { above?: AboveLand | null }

// The areas of a map that change the height (its own, not taken from above, not contours).
export const heightedAreas = (draft: Pick<MapDraft, 'shapes'>): MapShape[] =>
  draft.shapes.filter(s => s.type === 'biome' && !s.contour && !s.id.startsWith('up:') && (s.heightMode ?? 'none') !== 'none')

export function needsContours(draft: Draft): boolean {
  return mapHeightRange(draft) > 0 && heightedAreas(draft).length > 0
}

const keep = (s: MapShape): MapShape => ({ ...s, heightMode: 'none', height: 0, profile: undefined, slope: 0 })
const r2 = (n: number) => Math.round(n * 100) / 100

function inside(ring: XY[], x: number, y: number): boolean {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i], b = ring[j]
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}

// The pieces (4-connected) of the samples where `on` holds.
function pieces(w: number, h: number, on: (q: number) => boolean): number[][] {
  const seen = new Uint8Array(w * h)
  const out: number[][] = []
  for (let s = 0; s < w * h; s += 1) {
    if (seen[s] || !on(s)) continue
    const piece: number[] = []
    const stack = [s]
    seen[s] = 1
    while (stack.length) {
      const q = stack.pop()!
      piece.push(q)
      const i = q % w, j = (q - i) / w
      for (const n of [i > 0 ? q - 1 : -1, i < w - 1 ? q + 1 : -1, j > 0 ? q - w : -1, j < h - 1 ? q + w : -1]) if (n >= 0 && !seen[n] && on(n)) { seen[n] = 1; stack.push(n) }
    }
    out.push(piece)
  }
  return out
}

// The land traced at each level (`step` apart) where the relief is: rings in cells, each with its height. None past `max` rings.
function traceLevels(A: HeightGrid, B: HeightGrid, step: number, max: number, width: number, height: number): Array<{ ring: XY[]; height: number }> | null {
  const { w, h, s } = A
  const eps = Math.max(0.5, step * 0.1)
  let lo = Infinity, hi = -Infinity, i0 = w, j0 = h, i1 = -1, j1 = -1
  for (let q = 0; q < w * h; q += 1) {
    if (Math.abs(A.data[q] - B.data[q]) <= eps) continue
    lo = Math.min(lo, A.data[q]); hi = Math.max(hi, A.data[q])
    const i = q % w, j = (q - i) / w
    i0 = Math.min(i0, i); j0 = Math.min(j0, j); i1 = Math.max(i1, i); j1 = Math.max(j1, j)
  }
  if (i1 < 0) return []
  const g: Grid = { W: width, H: height, k: s, gw: w, gh: h }
  const box = { i0: Math.max(0, i0 - 2), j0: Math.max(0, j0 - 2), i1: Math.min(w - 1, i1 + 2), j1: Math.min(h - 1, j1 + 2) }
  const reliefAt = (p: XY) => {
    const i = Math.max(0, Math.min(w - 1, Math.floor(p.x * s))), j = Math.max(0, Math.min(h - 1, Math.floor(p.y * s)))
    return Math.abs(A.data[j * w + i] - B.data[j * w + i])
  }
  const minArea = Math.max(1, 2 / (s * s))
  const out: Array<{ ring: XY[]; height: number }> = []
  for (let L = Math.ceil(lo / step) * step; L <= hi + 1e-9; L += step) {
    for (const raw of traceRings(g, q => A.data[q] - L, box)) {
      if (Math.abs(ringArea(raw)) < minArea) continue
      // A ring of the relief, not of the land under it (the land taken from above, the base): most of its points are where the heights differ.
      if (raw.filter(p => reliefAt(p) > eps).length < raw.length * 0.5) continue
      const ring = fitRing(raw, Math.max(0.15, 0.6 / s), RING_POINTS)
      if (ring.length < 3) continue
      out.push({ ring, height: r2(L) })
      if (out.length > max) return null
    }
  }
  return out
}

// Rings that lie on one another (a cliff, where many levels meet): only the highest is kept.
function dropStacked(rings: Array<{ ring: XY[]; height: number }>): Array<{ ring: XY[]; height: number }> {
  const boxOf = (r: XY[]) => ({ x0: Math.min(...r.map(p => p.x)), y0: Math.min(...r.map(p => p.y)), x1: Math.max(...r.map(p => p.x)), y1: Math.max(...r.map(p => p.y)) })
  const info = rings.map(r => ({ ...r, area: Math.abs(ringArea(r.ring)), box: boxOf(r.ring) }))
  return info.filter(a => !info.some(b => b !== a && b.height > a.height && Math.abs(b.area - a.area) <= a.area * 0.04
    && Math.abs(b.box.x0 - a.box.x0) < 0.6 && Math.abs(b.box.x1 - a.box.x1) < 0.6 && Math.abs(b.box.y0 - a.box.y0) < 0.6 && Math.abs(b.box.y1 - a.box.y1) < 0.6))
    .map(({ ring, height }) => ({ ring, height }))
}

// The map with its old heights as contours and spot heights: the shapes it then has, how many contours and spot heights were made, and the step used.
// None when it has no heights to turn (no areas that change the height, or a map with no heights).
export function contoursFromHeights(draft: Draft, biomes: BiomeIndex, makeId: (prefix: string) => string): { shapes: MapShape[]; contours: number; spots: number; step: number } | null {
  // (The shapes kept are the map's own: none of what it takes from above.)
  if (!needsContours(draft)) return null
  const heighted = new Set(heightedAreas(draft).map(s => s.id))
  const land: LandDraft = { ...draft, shapes: draft.shapes.filter(s => !s.id.startsWith('up:')) }
  const A = buildHeights(land, biomes)
  const B = buildHeights({ ...land, shapes: land.shapes.map(s => (heighted.has(s.id) ? keep(s) : s)) }, biomes)
  const layerId = draft.layers.find(l => l.kind === 'terrain')?.id ?? 'terrain'
  // A height-only area (no biome, no name, no lake, no place it opens) has nothing left once its height is gone.
  const left = draft.shapes.flatMap(s => {
    if (!heighted.has(s.id)) return [s]
    if (!s.biome && !s.name && !s.lake && !(s.mapIds?.length) && !s.outlineOf) return []
    return [keep(s)]
  })
  if (!A || !B) return { shapes: left, contours: 0, spots: 0, step: heightStepOf(draft) }
  let step = heightStepOf(draft)
  let rings: Array<{ ring: XY[]; height: number }> | null = null
  for (let tries = 0; tries < 8 && !rings; tries += 1) {
    rings = traceLevels(A, B, step, MAX_CONVERTED, draft.width, draft.height)
    if (!rings) step *= 2
  }
  const kept = dropStacked(rings ?? [])
  const shapes: MapShape[] = kept.map(r => ({
    ...makeBiomeShape(makeId('cnt'), layerId, r.ring.map(p => [r2(p.x), r2(p.y)] as [number, number]), null, false), contour: { height: r.height },
  }))
  // A spot height at the top of each hill and the bottom of each hollow (where the heights differ most), at the height there.
  const eps = Math.max(1, step * 0.2)
  const tops = pieces(A.w, A.h, q => Math.abs(A.data[q] - B.data[q]) > eps)
    .filter(p => p.length >= 3)
    .map(p => p.reduce((best, q) => (Math.abs(A.data[q] - B.data[q]) > Math.abs(A.data[best] - B.data[best]) ? q : best), p[0]))
    .sort((a, b) => Math.abs(A.data[b] - B.data[b]) - Math.abs(A.data[a] - B.data[a]))
    .slice(0, MAX_SPOTS)
  for (const q of tops) {
    const i = q % A.w, j = (q - i) / A.w
    const x = r2(Math.min(draft.width, Math.max(0, (i + 0.5) / A.s))), y = r2(Math.min(draft.height, Math.max(0, (j + 0.5) / A.s)))
    // (Not where a contour already holds that height round it closely: the top of a plateau is its contour.)
    const top = Math.round(A.data[q])
    if (kept.some(r => Math.abs(r.height - top) < step * 0.3 && inside(r.ring, x, y))) continue
    shapes.push({ ...makeBiomeShape(makeId('spt'), layerId, spotPoints(x, y), null, false), contour: { height: top, spot: true } })
  }
  const spots = shapes.length - kept.length
  return { shapes: [...left, ...shapes], contours: kept.length, spots, step }
}
