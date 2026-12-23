import type { MapCreate, MapLevel, MapShape, MapUnits } from '../../../../api/types'
import { FEET_PER_METRE, defaultsFor, heightRangeOf, levelDef } from './mapLevels'
import { MAP_TITLE_MAX } from './mapModel'

// Generated maps (M6): a starting map made from a seed, offline, as ordinary shapes on the Environment layer (the biomes layer) for the writer to change.
// Nothing goes on Built. The same settings and seed always make the same map.
//
// How it is made, on a grid of about 128 samples across: the land is a few smooth bumps (one for each land mass, with a channel of sea between them) and a
// few octaves of value noise, less near the edge of the map; the sea level is set so the chosen share of the samples is land. Lakes are filled, and only the
// largest land masses are kept (the number chosen; "Many" keeps every one of some size). The coast of each land mass is traced (marching squares) and
// simplified into a biome shape in the land's biome, over a base of saltwater. Inside the land a second noise field (how wet it is) and the height make the
// patches: desert where it is driest, forest where it is wetter, marsh where it is wet and low, hills (raised land in the biome under it) and mountains
// (rocky, raised to peaks) where it is highest; each patch keeps off the coast. A river runs from a high place down the land to the sea, and is a thin
// area of freshwater that widens to its mouth (lines cannot sit on the Environment layer).

export type GenBiome = 'grassland' | 'forest' | 'hills' | 'marsh' | 'mountains' | 'desert'
// The biomes a generated map can use, with what each is drawn as (a biome of the map's list, or a height).
export const GEN_BIOMES: Array<{ id: GenBiome; name: string; drawn: string }> = [
  { id: 'grassland', name: 'Grassland', drawn: 'Drawn as Plain' },
  { id: 'forest', name: 'Forest', drawn: 'Drawn as Forest' },
  { id: 'hills', name: 'Hills', drawn: 'Raised land in the biome under it' },
  { id: 'marsh', name: 'Marsh', drawn: 'Drawn as Swamp' },
  { id: 'mountains', name: 'Mountains', drawn: 'Drawn as Rocky, raised to peaks' },
  { id: 'desert', name: 'Desert', drawn: 'Drawn as Desert' },
]
const FLAT_BIOME: Record<'grassland' | 'forest' | 'marsh' | 'desert', string> = { grassland: 'plain', forest: 'forest', marsh: 'swamp', desert: 'desert' }
const SEA = 'saltwater', RIVER = 'freshwater', ROCK = 'rocky'

// The levels a map can be generated at (those drawn in biomes), and its sizes.
export const GEN_LEVELS: Array<{ id: MapLevel; name: string }> = [
  { id: 'planetary', name: 'Planetary: continents and oceans' },
  { id: 'continental', name: 'Continental: land masses and seas' },
  { id: 'national', name: 'National: a nation and its coast' },
  { id: 'regional', name: 'Regional: biomes, municipalities' },
  { id: 'local', name: 'Local: a stretch of land' },
]
export const GEN_SIZES = [
  { id: 'small', name: 'Small', width: 32, height: 24 },
  { id: 'medium', name: 'Medium', width: 64, height: 48 },
  { id: 'large', name: 'Large', width: 128, height: 96 },
] as const
export type GenSize = (typeof GEN_SIZES)[number]['id']
export type LandMasses = 1 | 2 | 3 | 'many'
export const LAND_RANGE = { min: 10, max: 90, step: 5 } as const
export const MAX_RIVERS = 8
export const SEED_MAX = 40

export interface GenerateSettings {
  level: MapLevel
  size: GenSize
  // How much of the map is land, in percent.
  land: number
  masses: LandMasses
  coast: 'smooth' | 'rough'
  biomes: GenBiome[]
  rivers: number
  seed: string
}

export function defaultSettings(level: MapLevel | undefined, seed: string): GenerateSettings {
  return {
    level: level && GEN_LEVELS.some(l => l.id === level) ? level : 'regional', size: 'medium', land: 70, masses: 1, coast: 'rough',
    biomes: ['grassland', 'forest', 'hills', 'marsh'], rivers: 2, seed,
  }
}

const SEED_WORDS = ['harbour', 'ember', 'willow', 'granite', 'tide', 'lark', 'fen', 'cinder', 'moss', 'frost', 'amber', 'raven', 'briar', 'dune', 'cove', 'thistle']
// A new seed: a word and four digits ("harbour-0412").
export function rollSeed(random: () => number = Math.random): string {
  const word = SEED_WORDS[Math.floor(random() * SEED_WORDS.length) % SEED_WORDS.length]
  return `${word}-${String(Math.floor(random() * 10000) % 10000).padStart(4, '0')}`
}

// A seed's number (FNV-1a of its text, trimmed).
export function seedNumber(seed: string): number {
  let h = 0x811c9dc5
  for (const ch of seed.trim()) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0 }
  return h >>> 0
}

// A small seeded random number generator (mulberry32): 0..1.
function randomFrom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function lattice(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = lattice(ix, iy, seed), b = lattice(ix + 1, iy, seed), c = lattice(ix, iy + 1, seed), d = lattice(ix + 1, iy + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
function fbm(x: number, y: number, seed: number, octaves: number, persistence: number): number {
  let sum = 0, amp = 1, norm = 0, f = 1
  for (let o = 0; o < octaves; o += 1) { sum += amp * valueNoise(x * f, y * f, (seed + o * 1013) | 0); norm += amp; amp *= persistence; f *= 2 }
  return sum / norm
}
const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

interface XY { x: number; y: number }

// ---- the grid of samples ----

export interface Grid {
  W: number; H: number
  // Samples a cell, and samples across and down; sample (i, j) is at ((i + 0.5) / k, (j + 0.5) / k) in cells.
  k: number; gw: number; gh: number
}
const gridOf = (W: number, H: number): Grid => {
  const k = Math.max(1, Math.round(128 / Math.max(W, H)))
  return { W, H, k, gw: W * k, gh: H * k }
}

// The pieces (4-connected) of the samples where `inside` holds: a label for each sample (-1 = not inside) and each piece's size.
function piecesOf(g: Grid, inside: (i: number) => boolean): { label: Int32Array; sizes: number[] } {
  const n = g.gw * g.gh
  const label = new Int32Array(n).fill(-1)
  const sizes: number[] = []
  const stack: number[] = []
  for (let s = 0; s < n; s += 1) {
    if (label[s] !== -1 || !inside(s)) continue
    const id = sizes.length
    let size = 0
    label[s] = id
    stack.push(s)
    while (stack.length > 0) {
      const at = stack.pop()!
      size += 1
      const i = at % g.gw, j = (at - i) / g.gw
      const next = [i > 0 ? at - 1 : -1, i < g.gw - 1 ? at + 1 : -1, j > 0 ? at - g.gw : -1, j < g.gh - 1 ? at + g.gw : -1]
      for (const q of next) if (q >= 0 && label[q] === -1 && inside(q)) { label[q] = id; stack.push(q) }
    }
    sizes.push(size)
  }
  return { label, sizes }
}

// The outlines where a field crosses 0 (inside is above 0), traced by marching squares over the samples in a box (anything outside the box is out; at the
// edge of the map the outline runs along the edge). Each ring is in cells; rings do not cross.
export function traceRings(g: Grid, value: (s: number) => number, box: { i0: number; j0: number; i1: number; j1: number }): XY[][] {
  const at = (i: number, j: number): number => {
    const ci = Math.min(g.gw - 1, Math.max(0, i)), cj = Math.min(g.gh - 1, Math.max(0, j))
    const inBox = ci >= box.i0 && ci <= box.i1 && cj >= box.j0 && cj <= box.j1
    const v = inBox ? value(cj * g.gw + ci) : -1
    // Past the edge of the map: the opposite of the sample at the edge, so the outline runs along the edge.
    return i === ci && j === cj ? v : -(Math.abs(v) + 1e-6)
  }
  const W2 = g.gw + 4
  const hKey = (i: number, j: number) => ((j + 2) * W2 + (i + 2)) * 2
  const vKey = (i: number, j: number) => ((j + 2) * W2 + (i + 2)) * 2 + 1
  const toCell = (i: number, j: number): XY => ({ x: (i + 0.5) / g.k, y: (j + 0.5) / g.k })
  const next = new Map<number, number>()
  const pos = new Map<number, XY>()
  for (let cj = box.j0 - 1; cj <= box.j1; cj += 1) {
    for (let ci = box.i0 - 1; ci <= box.i1; ci += 1) {
      const a = at(ci, cj), b = at(ci + 1, cj), c = at(ci + 1, cj + 1), d = at(ci, cj + 1)
      const ins = [a > 0, b > 0, c > 0, d > 0]
      if (ins[0] === ins[1] && ins[1] === ins[2] && ins[2] === ins[3]) continue
      // The edges clockwise (top, right, bottom, left), each from its first corner to its second.
      const corners: Array<[number, number, number]> = [[ci, cj, a], [ci + 1, cj, b], [ci + 1, cj + 1, c], [ci, cj + 1, d]]
      const keys = [hKey(ci, cj), vKey(ci + 1, cj), hKey(ci, cj + 1), vKey(ci, cj)]
      const kinds: Array<'in' | 'out' | null> = []
      for (let e = 0; e < 4; e += 1) {
        const p = corners[e], q = corners[(e + 1) % 4]
        const pin = p[2] > 0, qin = q[2] > 0
        if (pin === qin) { kinds.push(null); continue }
        kinds.push(qin ? 'in' : 'out')
        if (!pos.has(keys[e])) {
          const t = p[2] / (p[2] - q[2])
          const P = toCell(p[0], p[1]), Q = toCell(q[0], q[1])
          pos.set(keys[e], { x: Math.min(g.W, Math.max(0, P.x + t * (Q.x - P.x))), y: Math.min(g.H, Math.max(0, P.y + t * (Q.y - P.y))) })
        }
      }
      const entries = [0, 1, 2, 3].filter(e => kinds[e] === 'in'), exits = [0, 1, 2, 3].filter(e => kinds[e] === 'out')
      if (entries.length === 1) { next.set(keys[entries[0]], keys[exits[0]]); continue }
      // A saddle: the middle decides. Inside, each entry joins the exit before it (clockwise); outside, the exit after it.
      const middleIn = (a + b + c + d) / 4 > 0
      for (const e of entries) {
        const x = middleIn ? (e + 3) % 4 : (e + 1) % 4
        next.set(keys[e], keys[x])
      }
    }
  }
  const rings: XY[][] = []
  const seen = new Set<number>()
  for (const start of next.keys()) {
    if (seen.has(start)) continue
    const ring: XY[] = []
    let k: number | undefined = start
    while (k !== undefined && !seen.has(k)) { seen.add(k); ring.push(pos.get(k)!); k = next.get(k) }
    if (ring.length >= 3) rings.push(ring)
  }
  return rings
}

export const ringArea = (r: XY[]) => { let a = 0; for (let i = 0; i < r.length; i += 1) { const p = r[i], q = r[(i + 1) % r.length]; a += p.x * q.y - q.x * p.y } return a / 2 }

// Douglas-Peucker on an open polyline.
function simplifyOpen(pts: XY[], tol: number): XY[] {
  if (pts.length <= 2) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = 1; keep[pts.length - 1] = 1
  const stack: Array<[number, number]> = [[0, pts.length - 1]]
  while (stack.length > 0) {
    const [s, e] = stack.pop()!
    const A = pts[s], B = pts[e]
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy)
    let far = -1, fd = tol
    for (let i = s + 1; i < e; i += 1) {
      const P = pts[i]
      const d = len === 0 ? Math.hypot(P.x - A.x, P.y - A.y) : Math.abs(dx * (A.y - P.y) - dy * (A.x - P.x)) / len
      if (d > fd) { fd = d; far = i }
    }
    if (far >= 0) { keep[far] = 1; stack.push([s, far], [far, e]) }
  }
  return pts.filter((_, i) => keep[i])
}
function simplifyClosed(ring: XY[], tol: number): XY[] {
  if (ring.length <= 4) return ring
  let far = 0, fd = -1
  for (let i = 1; i < ring.length; i += 1) { const d = Math.hypot(ring[i].x - ring[0].x, ring[i].y - ring[0].y); if (d > fd) { fd = d; far = i } }
  const a = simplifyOpen(ring.slice(0, far + 1), tol), b = simplifyOpen([...ring.slice(far), ring[0]], tol)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}
// Simplified until it has at most `max` points (the tolerance grows as needed).
export function fitRing(ring: XY[], tol: number, max: number, closed = true): XY[] {
  let t = tol
  let out = closed ? simplifyClosed(ring, t) : simplifyOpen(ring, t)
  while (out.length > max) { t *= 1.5; out = closed ? simplifyClosed(ring, t) : simplifyOpen(ring, t) }
  return out
}

const RING_MAX = 480
const HOLES_MAX = 64
const round2 = (v: number) => Math.round(v * 100) / 100
const pointsOf = (ring: XY[], smooth: boolean) => ring.map(p => ({ x: round2(p.x), y: round2(p.y), smooth, hx: null, hy: null }))

// ---- the map ----

// A number to two significant figures (1875 is 1900, 56.25 is 56).
function twoFigures(n: number): number {
  if (!(n > 0)) return n
  const step = 10 ** (Math.floor(Math.log10(n)) - 1)
  return Number((Math.round(n / step) * step).toPrecision(2))
}

// What a generated map is made with: the request that makes it (its level, size, units and a base of saltwater) and its title.
export function generatedCreate(s: GenerateSettings, units: MapUnits): MapCreate {
  const size = GEN_SIZES.find(z => z.id === s.size) ?? GEN_SIZES[1]
  const d = defaultsFor(s.level, units === 'imperial' ? 'imperial' : 'metric')
  const def = levelDef(s.level)
  const depth = Math.min(def.baseHeight, -def.heightRange * 0.1)
  // A generated map keeps its own few squares: each square is made larger, so it covers the ground a new map of its level covers (ST4).
  const cell = twoFigures(d.cellSize * d.width / size.width)
  return {
    title: `Generated map (${s.seed.trim() || 'no seed'})`.slice(0, MAP_TITLE_MAX), level: s.level, units, width: size.width, height: size.height,
    cellSize: cell, unit: units === 'custom' ? 'paces' : d.unit, base: { biome: SEA, height: Math.round(depth * (units === 'imperial' ? FEET_PER_METRE : 1)) },
  }
}

// A generated map: its shapes, on the layer `layerId` (the map's biomes layer), drawn in order (the land masses, the patches, the hills and mountains,
// then the rivers), and how many land masses and rivers it has.
export interface Generated { shapes: MapShape[]; lands: number; rivers: number }
export const generateShapes = (s: GenerateSettings, layerId: string, units: MapUnits): MapShape[] => generateMap(s, layerId, units).shapes

export function generateMap(s: GenerateSettings, layerId: string, units: MapUnits): Generated {
  const size = GEN_SIZES.find(z => z.id === s.size) ?? GEN_SIZES[1]
  const W = size.width, H = size.height
  const g = gridOf(W, H)
  const n = g.gw * g.gh
  const seed = seedNumber(s.seed)
  const rand = randomFrom(seed)
  const side = Math.max(W, H)
  const scale = side / 64
  const rough = s.coast === 'rough'
  const land = Math.min(LAND_RANGE.max, Math.max(LAND_RANGE.min, s.land)) / 100
  const chosen = new Set(s.biomes)

  // The centres of the land masses (in units of the long side), apart from each other.
  const count = s.masses === 'many' ? 6 + Math.floor(rand() * 5) : s.masses
  const sigma = count === 1 ? 0.32 : count === 2 ? 0.2 : count === 3 ? 0.17 : 0.085
  const spread = count === 1 ? 0.3 : count <= 3 ? 0.18 : 0.08
  const apart = count === 1 ? 0 : count <= 3 ? 0.3 : 0.12
  const wN = W / side, hN = H / side
  const centres: Array<{ x: number; y: number; w: number }> = []
  for (let c = 0; c < count; c += 1) {
    let best: { x: number; y: number } | null = null, bestD = -1
    for (let t = 0; t < 60; t += 1) {
      const x = wN * (spread + (1 - 2 * spread) * rand()), y = hN * (spread + (1 - 2 * spread) * rand())
      const d = centres.length === 0 ? Infinity : Math.min(...centres.map(o => Math.hypot(o.x - x, o.y - y)))
      if (d > bestD) { bestD = d; best = { x, y } }
      if (d >= apart * Math.min(wN, hN)) break
    }
    centres.push({ ...best!, w: 0.75 + 0.25 * rand() })
  }
  const channel = count === 1 ? 0 : count <= 3 ? 0.35 : 0.18
  // A strip of sea between the land masses, however much land there is (wobbled by noise), in units of the long side.
  const strait = count === 1 ? 0 : count <= 3 ? 0.04 : 0.025
  const straitSeed = (seed ^ 0x2545f491) | 0
  const forced = new Uint8Array(n)

  // The height of the land (no unit yet), then the sea level for the share of land chosen.
  const e = new Float32Array(n)
  const noiseSeed = (seed ^ 0x5bd1e995) | 0
  const octaves = rough ? 5 : 3, persistence = rough ? 0.55 : 0.45
  for (let j = 0; j < g.gh; j += 1) {
    for (let i = 0; i < g.gw; i += 1) {
      const x = (i + 0.5) / g.k, y = (j + 0.5) / g.k
      const X = x / side, Y = y / side
      let bump = 0, d1 = Infinity, d2 = Infinity
      for (const c of centres) {
        const d = Math.hypot(X - c.x, Y - c.y)
        bump = Math.max(bump, c.w * Math.exp(-(d * d) / (2 * sigma * sigma)))
        if (d < d1) { d2 = d1; d1 = d } else if (d < d2) d2 = d
      }
      let v = 0.62 * bump + 0.38 * fbm(X * 3, Y * 3, noiseSeed, octaves, persistence)
      if (channel > 0) v -= channel * (1 - smoothstep(0, sigma * 0.6, d2 - d1))
      const edge = Math.min(x / W, 1 - x / W, y / H, 1 - y / H)
      v -= 0.4 * (1 - smoothstep(0, 0.12, edge))
      e[j * g.gw + i] = v
      if (strait > 0 && d2 - d1 + 0.04 * (fbm(X * 4, Y * 4, straitSeed, 2, 0.5) - 0.5) < strait) forced[j * g.gw + i] = 1
    }
  }
  // The strips are sea: lower than any land (when they leave less room than the land asked for, the rest is land).
  if (strait > 0) {
    let low = Infinity
    for (let q = 0; q < n; q += 1) if (!forced[q]) low = Math.min(low, e[q])
    for (let q = 0; q < n; q += 1) if (forced[q]) e[q] = low - 0.05
  }
  const sorted = Float32Array.from(e).sort()
  const sea = sorted[Math.min(n - 1, Math.max(0, Math.floor((1 - land) * n)))]
  const EPS = 1e-4
  const isLand = new Uint8Array(n)
  for (let s2 = 0; s2 < n; s2 += 1) isLand[s2] = e[s2] > sea ? 1 : 0
  // Lakes (water that does not reach the edge of the map) are filled.
  const water = piecesOf(g, q => !isLand[q])
  const open = new Set<number>()
  for (let i = 0; i < g.gw; i += 1) for (const q of [i, (g.gh - 1) * g.gw + i]) if (water.label[q] >= 0) open.add(water.label[q])
  for (let j = 0; j < g.gh; j += 1) for (const q of [j * g.gw, j * g.gw + g.gw - 1]) if (water.label[q] >= 0) open.add(water.label[q])
  for (let q = 0; q < n; q += 1) if (!isLand[q] && !open.has(water.label[q])) { isLand[q] = 1; e[q] = Math.max(e[q], sea + EPS) }
  // Only the largest land masses are kept.
  const masses = piecesOf(g, q => isLand[q] === 1)
  const order = masses.sizes.map((size, id) => ({ size, id })).sort((a, b) => b.size - a.size || a.id - b.id)
  const minMass = Math.max(4, Math.round(n * 0.003))
  const kept = new Set((s.masses === 'many' ? order.filter(o => o.size >= minMass).slice(0, 16) : order.slice(0, s.masses)).map(o => o.id))
  for (let q = 0; q < n; q += 1) if (isLand[q] && !kept.has(masses.label[q])) { isLand[q] = 0; e[q] = Math.min(e[q], sea - EPS) }

  // How high each sample of land is, from its lowest (0) to its highest (1).
  let top = -Infinity, bottom = Infinity
  for (let q = 0; q < n; q += 1) if (isLand[q]) { top = Math.max(top, e[q]); bottom = Math.min(bottom, e[q]) }
  const h = (q: number) => (isLand[q] ? (e[q] - bottom) / Math.max(1e-6, top - bottom) : 0)

  // How far each sample is from the sea, in samples (the edge of the map is not sea).
  const dist = new Int32Array(n).fill(-1)
  const queue: number[] = []
  for (let q = 0; q < n; q += 1) if (!isLand[q]) { dist[q] = 0; queue.push(q) }
  for (let head = 0; head < queue.length; head += 1) {
    const q = queue[head], i = q % g.gw, j = (q - i) / g.gw
    for (const r of [i > 0 ? q - 1 : -1, i < g.gw - 1 ? q + 1 : -1, j > 0 ? q - g.gw : -1, j < g.gh - 1 ? q + g.gw : -1]) {
      if (r >= 0 && dist[r] === -1) { dist[r] = dist[q] + 1; queue.push(r) }
    }
  }
  if (queue.length === 0) dist.fill(n)

  const shapes: MapShape[] = []
  let made = 0
  const roughSeed = () => Math.floor(rand() * 2 ** 31)
  const area = (ring: XY[], extra: Partial<MapShape>, holes: XY[][] = [], smooth = true): MapShape => ({
    id: `bio_gen${++made}`, layerId, type: 'biome', style: 'solid', color: null, width: 0.25, fill: null, opacity: 1, pattern: 'solid',
    biome: null, heightMode: 'none', height: 0, name: '', mapIds: [], points: pointsOf(ring, smooth), ...(holes.length > 0 ? { holes: holes.map(r => pointsOf(r, smooth)) } : {}), ...extra,
  })
  const minArea = Math.max(0.5, W * H * 0.002)
  const all = { i0: 0, j0: 0, i1: g.gw - 1, j1: g.gh - 1 }

  // The land: one shape for each land mass, in the land's biome.
  const flats = (['grassland', 'forest', 'desert', 'marsh'] as const).filter(b => chosen.has(b))
  const ground = flats[0] ?? 'grassland'
  const coastTol = (rough ? 0.3 : 0.5) * scale
  for (const ring of traceRings(g, q => e[q] - sea, all)) {
    if (Math.abs(ringArea(ring)) < minArea) continue
    const pts = fitRing(ring, coastTol, RING_MAX)
    if (pts.length < 3) continue
    shapes.push(area(pts, { biome: FLAT_BIOME[ground], ...(rough ? { rough: 25, seed: roughSeed() } : {}) }, [], true))
  }
  const lands = shapes.length

  // The patches inside the land: each piece of a field above 0 (kept off the coast), the largest first.
  const margin = (rough ? 1.4 : 0.8) * g.k
  const off = (q: number, m = margin) => (dist[q] - m) / g.k
  const moist = new Float32Array(n)
  const moistSeed = (seed ^ 0x68e31da4) | 0
  for (let j = 0; j < g.gh; j += 1) for (let i = 0; i < g.gw; i += 1) moist[j * g.gw + i] = fbm(((i + 0.5) / g.k / side) * 2.2, ((j + 0.5) / g.k / side) * 2.2, moistSeed, 3, 0.5)
  const landMoist = Array.from(moist.filter((_, q) => isLand[q] === 1)).sort((a, b) => a - b)
  const quantile = (p: number) => (landMoist.length === 0 ? 0.5 : landMoist[Math.min(landMoist.length - 1, Math.floor(p * landMoist.length))])
  const dry = quantile(0.25), wet = quantile(0.6), damp = quantile(0.45)
  const patchTol = 0.6 * scale
  const minPatch = Math.max(4, Math.round(n * 0.0015))
  const patches = (field: (q: number) => number, extra: Partial<MapShape>, limit = 24) => {
    const value = (q: number) => (isLand[q] ? field(q) : -1)
    const pieces = piecesOf(g, q => value(q) > 0)
    const boxes = pieces.sizes.map(() => ({ i0: Infinity, j0: Infinity, i1: -Infinity, j1: -Infinity }))
    for (let q = 0; q < n; q += 1) {
      const id = pieces.label[q]
      if (id < 0) continue
      const i = q % g.gw, j = (q - i) / g.gw, b = boxes[id]
      b.i0 = Math.min(b.i0, i); b.j0 = Math.min(b.j0, j); b.i1 = Math.max(b.i1, i); b.j1 = Math.max(b.j1, j)
    }
    const biggest = pieces.sizes.map((size, id) => ({ size, id })).filter(p => p.size >= minPatch).sort((a, b) => b.size - a.size || a.id - b.id).slice(0, limit)
    for (const { id } of biggest) {
      const b = boxes[id]
      const rings = traceRings(g, q => (pieces.label[q] === id ? value(q) : -1), { i0: b.i0 - 1, j0: b.j0 - 1, i1: b.i1 + 1, j1: b.j1 + 1 })
        .filter(r => Math.abs(ringArea(r)) >= minArea * 0.5)
        .sort((x, y) => Math.abs(ringArea(y)) - Math.abs(ringArea(x)))
      if (rings.length === 0) continue
      const outer = fitRing(rings[0], patchTol, RING_MAX)
      if (outer.length < 3) continue
      const holes = rings.slice(1, 1 + HOLES_MAX).map(r => fitRing(r, patchTol, RING_MAX)).filter(r => r.length >= 3)
      shapes.push(area(outer, extra, holes))
    }
  }
  const K = 8
  if (chosen.has('desert') && ground !== 'desert') patches(q => Math.min((dry - moist[q]) * K, off(q)), { biome: FLAT_BIOME.desert })
  if (chosen.has('forest') && ground !== 'forest') patches(q => Math.min((moist[q] - wet) * K, off(q)), { biome: FLAT_BIOME.forest })
  if (chosen.has('marsh') && ground !== 'marsh') patches(q => Math.min((moist[q] - damp) * K, (0.22 - h(q)) * 5, off(q, margin * 0.8)), { biome: FLAT_BIOME.marsh })
  const range = heightRangeOf(s.level, units === 'imperial' ? 'imperial' : 'metric')
  if (chosen.has('hills')) patches(q => Math.min((h(q) - 0.45) * 5, off(q)), { heightMode: 'raise', height: Math.round(range * 0.15), profile: 'hill', slope: 0 })
  if (chosen.has('mountains')) patches(q => Math.min((h(q) - 0.72) * 5, off(q)), { biome: ROCK, heightMode: 'raise', height: Math.round(range * 0.35), profile: 'peak', slope: 0 })

  // The rivers: from a high place, down the land (to the lowest neighbour not yet passed) to the sea or into another river.
  const wanted = Math.min(MAX_RIVERS, Math.max(0, Math.floor(s.rivers)))
  const riverAt = new Uint8Array(n)
  let rivers = 0
  const sources: number[] = []
  const sep = 0.18 * Math.max(g.gw, g.gh)
  const candidates = Array.from({ length: n }, (_, q) => q)
    .filter(q => isLand[q] && h(q) > 0.35 && dist[q] >= 3 * g.k)
    .map(q => ({ q, rank: h(q) + 0.15 * lattice(q, 7, seed) }))
    .sort((a, b) => b.rank - a.rank || a.q - b.q)
    .slice(0, 400)
  const jitter = (q: number) => 0.002 * lattice(q, 11, seed)
  for (const { q: start } of candidates) {
    if (sources.length >= wanted) break
    const si = start % g.gw, sj = (start - si) / g.gw
    if (sources.some(o => { const oi = o % g.gw, oj = (o - oi) / g.gw; return Math.hypot(oi - si, oj - sj) < sep })) continue
    const path = [start]
    const passed = new Set([start])
    let cur = start, reached = false
    for (let step = 0; step < 4 * (g.gw + g.gh); step += 1) {
      const i = cur % g.gw, j = (cur - i) / g.gw
      let best = -1, bestE = Infinity
      for (let dj = -1; dj <= 1; dj += 1) {
        for (let di = -1; di <= 1; di += 1) {
          if (di === 0 && dj === 0) continue
          const ni = i + di, nj = j + dj
          if (ni < 0 || nj < 0 || ni >= g.gw || nj >= g.gh) continue
          const q = nj * g.gw + ni
          if (passed.has(q)) continue
          const v = e[q] + jitter(q)
          if (v < bestE) { bestE = v; best = q }
        }
      }
      if (best < 0) break
      cur = best
      path.push(cur)
      passed.add(cur)
      if (!isLand[cur] || riverAt[cur]) { reached = true; break }
    }
    if (!reached || path.length < 4 * g.k) continue
    sources.push(start)
    for (const q of path) riverAt[q] = 1
    const line = straighten(fitRing(path.map(q => { const i = q % g.gw, j = (q - i) / g.gw; return { x: (i + 0.5) / g.k, y: (j + 0.5) / g.k } }), 0.7 * scale, 150, false))
    if (line.length < 2) continue
    const outline = riverOutline(line, scale, W, H)
    if (outline.length >= 3) { shapes.push(area(outline, { biome: RIVER })); rivers += 1 }
  }
  return { shapes, lands, rivers }
}

// A river's line without its sharp turns: a point where it turns back more than about a right angle is dropped (the ends stay).
function straighten(line: XY[]): XY[] {
  let out = line
  for (let changed = true; changed && out.length > 2;) {
    changed = false
    for (let i = 1; i < out.length - 1; i += 1) {
      const a = out[i - 1], b = out[i], c = out[i + 1]
      const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y
      const len = Math.hypot(ux, uy) * Math.hypot(vx, vy)
      if (len > 0 && (ux * vx + uy * vy) / len < -0.2) { out = [...out.slice(0, i), ...out.slice(i + 1)]; changed = true; break }
    }
  }
  return out
}

// A river's outline: the line widened on both sides, from a point at its source to its widest at its mouth.
function riverOutline(line: XY[], scale: number, W: number, H: number): XY[] {
  const along = [0]
  for (let i = 1; i < line.length; i += 1) along.push(along[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y))
  const total = along[along.length - 1] || 1
  const left: XY[] = [], right: XY[] = []
  for (let i = 1; i < line.length; i += 1) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
    let tx = b.x - a.x, ty = b.y - a.y
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl; ty /= tl
    const half = (scale * (0.12 + 0.33 * (along[i] / total))) / 2
    const p = line[i]
    left.push({ x: p.x - ty * half, y: p.y + tx * half })
    right.push({ x: p.x + ty * half, y: p.y - tx * half })
  }
  const clampXY = (p: XY): XY => ({ x: Math.min(W, Math.max(0, p.x)), y: Math.min(H, Math.max(0, p.y)) })
  return [line[0], ...left, ...right.reverse()].map(clampXY)
}

// A short description of a generated map, for the preview's alternative text ("one land mass, two rivers, forest, hills and marsh").
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
export function describeGenerated(map: Generated): string {
  const num = (k: number) => NUMBERS[k] ?? String(k)
  const has = (pred: (sh: MapShape) => boolean) => map.shapes.some(pred)
  const parts = [`${num(map.lands)} ${map.lands === 1 ? 'land mass' : 'land masses'}`]
  if (map.rivers > 0) parts.push(`${num(map.rivers)} ${map.rivers === 1 ? 'river' : 'rivers'}`)
  const kinds = [
    has(sh => sh.biome === FLAT_BIOME.grassland) && 'grassland', has(sh => sh.biome === FLAT_BIOME.forest) && 'forest', has(sh => sh.biome === FLAT_BIOME.desert) && 'desert',
    has(sh => sh.biome === FLAT_BIOME.marsh) && 'marsh', has(sh => sh.heightMode === 'raise' && sh.biome == null) && 'hills', has(sh => sh.biome === ROCK) && 'mountains',
  ].filter((k): k is string => typeof k === 'string')
  const all = [...parts, ...kinds]
  return all.length === 1 ? all[0] : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`
}
