import type { MapDoc, MapShape } from '../../../../api/types'
import { resolveBiome, type BiomeIndex } from './mapBiomes'
import { fitRing, ringArea, traceRings, type Grid } from './mapGenerate'
import { maskOf, type HeightGrid } from './mapHeights'
import { allRings, type XY } from './mapOutline'
import { riverOf, riverPath } from './mapRivers'

// Water on the land (Setting and Timeline ST7), worked out on the samples of a map's heights:
//  - A river drawn from its source runs downhill by itself, the steepest way, until it reaches water (the sea, a lake), another river or the edge of
//    the map. Where it runs into a hollow it cannot flow out of, the hollow fills as a lake up to its lowest rim and the river spills out over the rim
//    and runs on (the user's answer: "Fill it as a lake"). Across flat land it takes the way the water would find out.
//  - A lake fills a hollow up to a level: to the brim (its lowest rim) when it is made, or to a level the writer sets.

// The samples that are water: the base when it is water, then each biome area of the land in order (one of water makes water, one of land makes land).
export function waterMask(draft: Pick<MapDoc, 'base' | 'shapes' | 'layers'>, biomes: BiomeIndex, grid: HeightGrid): Uint8Array {
  const out = new Uint8Array(grid.w * grid.h)
  if (resolveBiome(biomes, draft.base.biome).group === 'water') out.fill(1)
  const land = new Set(draft.layers.filter(l => l.kind === 'terrain').map(l => l.id))
  for (const s of draft.shapes) {
    if (s.type !== 'biome' || !land.has(s.layerId) || !s.biome) continue
    const m = maskOf(allRings(s), grid.s, grid.w, grid.h)
    if (!m) continue
    const v = resolveBiome(biomes, s.biome).group === 'water' ? 1 : 0
    for (let j = 0; j < m.h; j += 1) for (let i = 0; i < m.w; i += 1) if (m.inside[j * m.w + i]) out[(m.y0 + j) * grid.w + m.x0 + i] = v
  }
  return out
}

// The samples a river covers (its line and half its width round it), each the number of the river in `rivers` and one (0: none).
export function riverMask(rivers: MapShape[], grid: HeightGrid): Int32Array {
  const out = new Int32Array(grid.w * grid.h)
  rivers.forEach((s, n) => {
    const path = riverPath(s)
    const r = riverOf(s)
    const reach = Math.max(0, Math.ceil((Math.max(r.source, r.mouth) / 2) * grid.s))
    const step = 0.5 / Math.max(grid.s, 1e-6)
    for (let k = 0; k + 1 < path.pts.length; k += 1) {
      const a = path.pts[k], b = path.pts[k + 1]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      const steps = Math.max(1, Math.ceil(len / step))
      for (let q = 0; q <= steps; q += 1) {
        const x = a.x + ((b.x - a.x) * q) / steps, y = a.y + ((b.y - a.y) * q) / steps
        const ci = Math.floor(x * grid.s), cj = Math.floor(y * grid.s)
        for (let dj = -reach; dj <= reach; dj += 1) {
          for (let di = -reach; di <= reach; di += 1) {
            const i = ci + di, j = cj + dj
            if (i >= 0 && j >= 0 && i < grid.w && j < grid.h) out[j * grid.w + i] = n + 1
          }
        }
      }
    }
  })
  return out
}

// ---- a heap of samples by height, lowest first ----

class Heap {
  private h = new Float64Array(64)
  private k = new Int32Array(64)
  size = 0
  push(height: number, key: number) {
    if (this.size === this.h.length) {
      const h = new Float64Array(this.size * 2), k = new Int32Array(this.size * 2)
      h.set(this.h); k.set(this.k); this.h = h; this.k = k
    }
    let i = this.size++
    while (i > 0) {
      const up = (i - 1) >> 1
      if (this.h[up] <= height) break
      this.h[i] = this.h[up]; this.k[i] = this.k[up]; i = up
    }
    this.h[i] = height; this.k[i] = key
  }
  pop(): [number, number] {
    const top: [number, number] = [this.h[0], this.k[0]]
    const lastH = this.h[--this.size], lastK = this.k[this.size]
    let i = 0
    for (;;) {
      const l = 2 * i + 1
      if (l >= this.size) break
      const c = l + 1 < this.size && this.h[l + 1] < this.h[l] ? l + 1 : l
      if (this.h[c] >= lastH) break
      this.h[i] = this.h[c]; this.k[i] = this.k[c]; i = c
    }
    this.h[i] = lastH; this.k[i] = lastK
    return top
  }
}

const NEIGHBOURS: Array<[number, number, number]> = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]]
// The most samples a river runs over, and a hollow fills, before it is given up (a map of a million samples could otherwise take a long while).
export const MAX_COURSE = 20000
export const MAX_FILL = 250000

export interface Basin {
  // Its water level, the point it was filled from (cells), and its outline (the first ring; the others are islands in it or pieces of it apart).
  level: number
  x: number
  y: number
  rings: XY[][]
}
export type CourseEnd = 'edge' | 'water' | 'river' | 'lake' | 'stop'
export interface Course { points: XY[]; end: CourseEnd; river?: number }
export interface Downhill {
  // Each piece of the river (a new one after each lake), and the lakes it filled.
  courses: Course[]
  lakes: Basin[]
  // Why nothing could be run: the source is in water, or the land falls nowhere from it.
  problem?: 'in-water' | 'flat'
}

interface Fill { cells: number[]; level: number; outlet: number; rim: number }

// Water filling up from a sample until it finds a way out (the lowest rim): the samples it covers, its level, where it spills (`outlet`, a sample lower
// than the level, or water, a river, the edge of the map) and the sample it spills from (`rim`). None when it would cover too much. One filler is kept
// for a whole river, its marks told apart by a stamp, so crossing flat land does not make new arrays at every step.
class Filler {
  private seen: Int32Array
  readonly parent: Int32Array
  private stamp = 0
  // ST8: how much lower than the water a sample has to be to be a rim it spills over (the land smoothed between contours is level only to a hair).
  constructor(private grid: HeightGrid, private hair = 0) {
    this.seen = new Int32Array(grid.w * grid.h)
    this.parent = new Int32Array(grid.w * grid.h)
  }
  fill(start: number, stopsAt: (k: number) => boolean): Fill | null {
    const { w, h, data } = this.grid
    const stamp = ++this.stamp
    const { seen, parent } = this
    const heap = new Heap()
    const cells: number[] = []
    let level = data[start]
    // The edge of the map where the water would leave it at its level: taken only when nothing lower is found at that level.
    let edgeAt = -1
    seen[start] = stamp
    parent[start] = -1
    heap.push(data[start], start)
    while (heap.size > 0) {
      const [hc, c] = heap.pop()
      if (c !== start) {
        // Lower than the water: it spills over the rim there. Water or a river: it spills into it, risen to it if it is higher.
        if (hc < level - this.hair) return { cells, level, outlet: c, rim: parent[c] }
        if (stopsAt(c)) return { cells, level: Math.max(level, hc), outlet: c, rim: parent[c] }
        // The water would have to rise: it leaves the map at the edge it reached instead.
        if (hc > level + this.hair && edgeAt >= 0) return { cells, level, outlet: edgeAt, rim: parent[edgeAt] }
      }
      level = Math.max(level, hc)
      if (c !== start) {
        const i = c % w, j = (c - i) / w
        if (i === 0 || j === 0 || i === w - 1 || j === h - 1) { if (edgeAt < 0) edgeAt = c; continue }
      }
      cells.push(c)
      if (cells.length > MAX_FILL) return null
      const i = c % w, j = (c - i) / w
      for (const [di, dj] of NEIGHBOURS) {
        const ni = i + di, nj = j + dj
        if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue
        const n = nj * w + ni
        if (seen[n] === stamp) continue
        seen[n] = stamp
        parent[n] = c
        heap.push(data[n], n)
      }
    }
    return edgeAt >= 0 ? { cells, level, outlet: edgeAt, rim: parent[edgeAt] } : null
  }
}

const centre = (grid: HeightGrid, k: number): XY => {
  const i = k % grid.w, j = (k - i) / grid.w
  return { x: (i + 0.5) / grid.s, y: (j + 0.5) / grid.s }
}

// The outline of a set of samples (a lake), traced and simplified: the largest ring first; tiny islands left out.
export function outlineOf(grid: HeightGrid, cells: Uint8Array, box: { i0: number; j0: number; i1: number; j1: number }, width: number, height: number): XY[][] {
  const g: Grid = { W: width, H: height, k: grid.s, gw: grid.w, gh: grid.h }
  const rings = traceRings(g, k => (cells[k] ? 1 : -1), box)
  const sample = 1 / Math.max(grid.s, 1e-6)
  const kept = rings
    .map(r => ({ r, a: Math.abs(ringArea(r)) }))
    .filter(x => x.a >= sample * sample * 2)
    .sort((a, b) => b.a - a.a)
    .slice(0, 65)
  return kept.map((x, n) => fitRing(x.r, sample * 0.6, n === 0 ? 480 : 120))
}

function basinOf(grid: HeightGrid, cells: number[], level: number, seed: XY, width: number, height: number): Basin | null {
  const inside = new Uint8Array(grid.w * grid.h)
  let i0 = Infinity, j0 = Infinity, i1 = -Infinity, j1 = -Infinity
  for (const c of cells) {
    inside[c] = 1
    const i = c % grid.w, j = (c - i) / grid.w
    i0 = Math.min(i0, i); j0 = Math.min(j0, j); i1 = Math.max(i1, i); j1 = Math.max(j1, j)
  }
  if (cells.length === 0) return null
  const rings = outlineOf(grid, inside, { i0, j0, i1, j1 }, width, height)
  return rings.length > 0 && rings[0].length >= 3 ? { level, x: seed.x, y: seed.y, rings } : null
}

// How deep a hollow has to be to hold a lake (a little of the map's height range), and how many samples (a smaller one is crossed as flat land).
const lakeDepth = (range: number) => Math.max(0.01, range * 0.002)
// ST8: a hair of the height range (0.4 m on a planetary map, 0.1 m on a regional one).
const hairOf = (range: number) => Math.max(0, range * 5e-5)
const LAKE_SAMPLES = 4

// A river run downhill from (x, y) (cells), over a map's heights. `water` and `rivers` are the samples that are water and that rivers cover.
export function runDownhill(grid: HeightGrid, water: Uint8Array, rivers: Int32Array, x: number, y: number, range: number, width: number, height: number): Downhill {
  const { w, h, data } = grid
  const at = (px: number, py: number) => Math.max(0, Math.min(h - 1, Math.floor(py * grid.s))) * w + Math.max(0, Math.min(w - 1, Math.floor(px * grid.s)))
  const start = at(x, y)
  if (water[start]) return { courses: [], lakes: [], problem: 'in-water' }
  const used = new Uint8Array(w * h)
  const lakeAt = new Uint8Array(w * h)
  const courses: Course[] = []
  const lakes: Basin[] = []
  let path: number[] = [start]
  used[start] = 1
  let first: XY = { x, y }
  let cur = start
  const finish = (end: CourseEnd, river?: number) => {
    const pts = path.map((k, n) => (n === 0 ? first : centre(grid, k)))
    if (pts.length >= 2) courses.push({ points: pts, end, ...(river !== undefined ? { river } : {}) })
  }
  const stops = (k: number) => water[k] === 1 || lakeAt[k] === 1 || (rivers[k] > 0 && !used[k])
  const filler = new Filler(grid, hairOf(range))
  let lowest = data[start]
  // A run that never goes below its source and filled no lake falls nowhere (flat land to the edge, a map with no heights).
  const done = (): Downhill => (lakes.length === 0 && lowest >= data[start] ? { courses: [], lakes: [], problem: 'flat' } : { courses, lakes })
  for (let steps = 0; steps < MAX_COURSE; steps += 1) {
    const i = cur % w, j = (cur - i) / w
    if (path.length > 1) {
      if (water[cur] || lakeAt[cur]) { finish('water'); return done() }
      if (rivers[cur] > 0) { finish('river', rivers[cur] - 1); return done() }
      if (i === 0 || j === 0 || i === w - 1 || j === h - 1) { finish('edge'); return done() }
    }
    // The steepest way down to a sample it has not been over.
    let best = -1, bestSlope = 0
    for (const [di, dj, dist] of NEIGHBOURS) {
      const ni = i + di, nj = j + dj
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue
      const n = nj * w + ni
      if (used[n] && !stops(n)) continue
      const slope = (data[cur] - data[n]) / dist
      if (slope > bestSlope) { bestSlope = slope; best = n }
    }
    if (best >= 0) {
      cur = best
      path.push(cur)
      used[cur] = 1
      lowest = Math.min(lowest, data[cur])
      continue
    }
    // A hollow, or flat land: the water fills up from here until it finds a way out.
    const fill = filler.fill(cur, stops)
    if (!fill) { finish('stop'); return done() }
    const depth = fill.level - data[cur]
    // The way the water finds out, from here to where it spills.
    const way: number[] = []
    for (let k = fill.outlet; k !== -1 && k !== cur; k = filler.parent[k]) way.push(k)
    way.reverse()
    if (depth < lakeDepth(range) || fill.cells.length < LAKE_SAMPLES) {
      // Flat land: the river crosses it that way.
      for (const k of way) { path.push(k); used[k] = 1; lowest = Math.min(lowest, data[k]) }
      // (The flat it crossed is not run into again.)
      for (const k of fill.cells) used[k] = 1
      cur = fill.outlet
      continue
    }
    // A lake: the river ends at its shore, and a new piece begins where it spills over the rim.
    const inLake = new Set(fill.cells.filter(k => data[k] < fill.level))
    const shore = path.findIndex(k => inLake.has(k))
    path = shore >= 0 ? path.slice(0, shore + 1) : path
    finish('lake')
    const basin = basinOf(grid, [...inLake], fill.level, centre(grid, cur), width, height)
    if (basin) lakes.push(basin)
    for (const k of inLake) { lakeAt[k] = 1; used[k] = 1 }
    if (lakes.length > 40) return done()
    const rim = fill.rim >= 0 ? fill.rim : cur
    first = centre(grid, rim)
    path = [rim, fill.outlet]
    used[rim] = 1
    used[fill.outlet] = 1
    cur = fill.outlet
  }
  finish('stop')
  return done()
}

// A lake filling the hollow at (x, y): to `level` when given (every sample below it that the water reaches from there), else to the brim (from the lowest
// point it runs down to, up to its lowest rim). None when there is no water there at that level, or the hollow is too big to fill.
export function fillBasin(grid: HeightGrid, water: Uint8Array, x: number, y: number, range: number, width: number, height: number, level?: number): Basin | null {
  const { w, h, data } = grid
  const at = (px: number, py: number) => Math.max(0, Math.min(h - 1, Math.floor(py * grid.s))) * w + Math.max(0, Math.min(w - 1, Math.floor(px * grid.s)))
  let seed = at(x, y)
  if (level === undefined) {
    // Down to the lowest point of the hollow first.
    for (let steps = 0; steps < MAX_COURSE; steps += 1) {
      const i = seed % w, j = (seed - i) / w
      let best = -1, bestH = data[seed]
      for (const [di, dj] of NEIGHBOURS) {
        const ni = i + di, nj = j + dj
        if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue
        const n = nj * w + ni
        if (data[n] < bestH && !water[n]) { bestH = data[n]; best = n }
      }
      if (best < 0) break
      seed = best
    }
    const fill = new Filler(grid, hairOf(range)).fill(seed, k => water[k] === 1)
    if (!fill || fill.level - data[seed] < lakeDepth(range)) return null
    const cells = fill.cells.filter(k => data[k] < fill.level)
    if (cells.length < LAKE_SAMPLES) return null
    return basinOf(grid, cells, fill.level, centre(grid, seed), width, height)
  }
  if (data[seed] >= level || water[seed]) return null
  // Every sample below the level that the water reaches from the seed.
  const seen = new Uint8Array(w * h)
  const cells: number[] = []
  const stack = [seed]
  seen[seed] = 1
  while (stack.length > 0) {
    const c = stack.pop()!
    cells.push(c)
    if (cells.length > MAX_FILL) return null
    const i = c % w, j = (c - i) / w
    for (const [di, dj] of NEIGHBOURS) {
      const ni = i + di, nj = j + dj
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue
      const n = nj * w + ni
      if (seen[n] || water[n] || data[n] >= level) continue
      seen[n] = 1
      stack.push(n)
    }
  }
  return basinOf(grid, cells, level, { x, y }, width, height)
}

// The level a lake fills its hollow to the brim at (its lowest rim), from the point it was filled from; none when there is no hollow there.
export function brimLevel(grid: HeightGrid, water: Uint8Array, x: number, y: number, range: number, width: number, height: number): number | null {
  return fillBasin(grid, water, x, y, range, width, height)?.level ?? null
}
