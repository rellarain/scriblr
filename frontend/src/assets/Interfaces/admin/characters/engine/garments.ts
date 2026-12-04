import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping'
import type { GarmentFit, GarmentLayer, ModelContent, ModelGarment, ModelGarmentEase, ModelLayer, ModelObject, ModelPoint, ModelShape, ModelSkin } from '../../../../../api/types'
import { addGroup, addObject, freshId, groupOfObject, objectById, randomId, shapeById, type MakeId } from '../modelContent'
import { FIGURE_ANGLES } from '../designerFeatures'
import { viewFor } from './angles'
import { bodyRange } from './bodySliders'
import { WEIGHT_STEPS } from './fall'
import {
  ACCENT_SLOT, CLOTH_SLOT, GARMENT_LAYER_ORDER, SHOE_SLOT, TRIMS, drapeFor, easeFor, fabricById, fabricOf, fitOf, garmentKindById, thicknessCm,
  type DetailKind, type GarmentKind, type Level, type Neckline,
} from './garmentKinds'
import { apply, build, flatten, inverse, r2, type Mat } from './geometry'
import { LIMITS } from './limits'
import { ringPoints } from './outlineOps'
import { twinShape } from './pairEdit'
import { defaultValues, solve, valueOf, type Solved } from './rig'
import { done, fail, type Edit } from './rigEdit'

// Garments (slice 9f-5): a garment is drafted on the body it is worn on. Each piece (the body of a top, a sleeve, the seat and the legs of a bottom, a skirt...) is the
// body's own outline in that region at rest, cut at the levels the template names (the guide's and the joints'), and let out by the ease the fit gives plus the cloth's
// thickness and the clearance of what is worn under it. The same is done from the side view for the outline at 90° (and mirrored at 270°), so the garment turns with
// the figure. Each point follows the bones the nearest body point follows (fitted follows), and the parts that stand off the body (a hem, a skirt) hang (the object's
// drape and the points' weights). A garment is one object on the Clothing layer in the Clothes group; its pieces share one join set. Pure.

type V = [number, number]
type Poly = V[]
type Region = 'upper' | 'lower' | 'feet' | 'head' | 'neck' | 'waist'

// the body groups a garment is drafted on (a model made from a body template has them)
const BODY_GROUPS = ['pelvis', 'chest', 'neck', 'head', 'upperarmL', 'forearmL', 'thighL', 'shinL', 'footL'] as const
export const NOT_A_BODY = 'Garments are drafted on a body: start the model from a body template.'
export const CLOTHES_GROUP = 'Clothes'

// how far each layer is drawn in front of the one under it, and of the bare body
const LAYER_Z: Record<GarmentLayer, number> = { underwear: 0, base: 0.1, mid: 0.2, outer: 0.3, accessory: 0.4 }
// a gap between the body and a garment, in cm, for each cm of girth ease (a girth is a little over three widths of the gap all round)
const GAP_PER_EASE = 0.13
const MIN_GAP_CM = 0.15
// the most points a drafted outline is fitted to
const PIECE_POINTS = 44

// ---- polygons ----

const signedArea = (r: Poly): number => r.reduce((a, p, i) => { const n = r[(i + 1) % r.length]; return a + p[0] * n[1] - n[0] * p[1] }, 0) / 2
function openRing(r: Array<[number, number]>): Poly {
  const out = r.map(p => [p[0], p[1]] as V)
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop() }
  return out
}
function largest(mp: MultiPolygon | null): Poly | null {
  let best: Poly | null = null, ba = 0
  for (const poly of mp ?? []) {
    const ring = openRing(poly[0] ?? [])
    const a = Math.abs(signedArea(ring))
    if (ring.length >= 3 && a > ba) { ba = a; best = ring }
  }
  return best
}
const asPoly = (r: Poly): Polygon => [r.map(p => [p[0], p[1]] as [number, number])]
function safely(f: () => MultiPolygon): MultiPolygon | null {
  try { return f() } catch { return null }
}
export function unionOf(polys: Poly[]): Poly | null {
  const ok = polys.filter(p => p.length >= 3)
  if (!ok.length) return null
  return largest(safely(() => polygonClipping.union(asPoly(ok[0]), ...ok.slice(1).map(asPoly))))
}
const intersect = (a: Poly | null, b: Poly): Poly | null => (a ? largest(safely(() => polygonClipping.intersection(asPoly(a), asPoly(b)))) : null)
const subtract = (a: Poly | null, b: Poly): Poly | null => (a ? largest(safely(() => polygonClipping.difference(asPoly(a), asPoly(b)))) ?? a : null)
const BIG = 3000
// everything between two levels
const band = (y0: number, y1: number): Poly => [[-BIG, y0], [BIG, y0], [BIG, y1], [-BIG, y1]]
// everything on the near side of a line through `at` across `dir` (what lies before it, going along dir)
function before(at: V, dir: V): Poly {
  const l = Math.hypot(dir[0], dir[1]) || 1, d: V = [dir[0] / l, dir[1] / l], n: V = [-d[1], d[0]]
  const p = (s: number, t: number): V => [at[0] + n[0] * s + d[0] * t, at[1] + n[1] * s + d[1] * t]
  return [p(BIG, 0), p(BIG, -BIG), p(-BIG, -BIG), p(-BIG, 0)]
}
export function ellipse(cx: number, cy: number, rx: number, ry: number, n = 28): Poly {
  return Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as V })
}
// Where a level crosses the outline: the spans inside it.
function spans(r: Poly, y: number): Array<[number, number]> {
  const xs: number[] = []
  for (let k = 0; k < r.length; k++) {
    const a = r[k], b = r[(k + 1) % r.length]
    if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
  }
  xs.sort((p, q) => p - q)
  const out: Array<[number, number]> = []
  for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], xs[k + 1]])
  return out
}
// The span at a level that holds x (or the nearest), or the widest.
function spanAt(r: Poly | null, y: number, x: number | null): [number, number] | null {
  const s = r ? spans(r, y) : []
  if (!s.length) return null
  if (x === null) return s.reduce((b, q) => (q[1] - q[0] > b[1] - b[0] ? q : b))
  return s.find(q => q[0] <= x && x <= q[1]) ?? s.reduce((b, q) => (Math.abs((q[0] + q[1]) / 2 - x) < Math.abs((b[0] + b[1]) / 2 - x) ? q : b))
}
// The highest point of the outline on a vertical line (null when the line misses it).
function topAt(r: Poly | null, x: number): number | null {
  if (!r) return null
  const ys: number[] = []
  for (let k = 0; k < r.length; k++) {
    const a = r[k], b = r[(k + 1) % r.length]
    if ((a[0] <= x && b[0] > x) || (b[0] <= x && a[0] > x)) ys.push(a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]))
  }
  return ys.length ? Math.min(...ys) : null
}
const boxOfPoly = (r: Poly) => {
  const xs = r.map(p => p[0]), ys = r.map(p => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

// The outline let out by `d` (a function of the point: the ease changes down the body), its corners mitred and any loop it makes taken away.
export function offsetRing(r0: Poly, d: (p: V) => number): Poly | null {
  // points nearer than a tenth of a unit to the one before are one point
  const r: Poly = []
  for (const p of r0) { const q = r[r.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.1) r.push(p) }
  if (r.length > 1 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) <= 0.1) r.pop()
  if (r.length < 3) return null
  // each point moved out along the mean of its edges' normals, mitred; a sharp corner is bevelled instead (two points), so it cannot throw out a spike
  const once = (sign: number): Poly => r.flatMap((p, i): V[] => {
    const a = r[(i - 1 + r.length) % r.length], b = r[(i + 1) % r.length]
    const e1: V = [p[0] - a[0], p[1] - a[1]], e2: V = [b[0] - p[0], b[1] - p[1]]
    const l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1
    const n1: V = [(sign * e1[1]) / l1, (-sign * e1[0]) / l1], n2: V = [(sign * e2[1]) / l2, (-sign * e2[0]) / l2]
    const dd = d(p)
    if (n1[0] * n2[0] + n1[1] * n2[1] < 0.3) return [[p[0] + n1[0] * dd, p[1] + n1[1] * dd], [p[0] + n2[0] * dd, p[1] + n2[1] * dd]]
    let m: V = [n1[0] + n2[0], n1[1] + n2[1]]
    const ml = Math.hypot(m[0], m[1])
    m = ml > 1e-6 ? [m[0] / ml, m[1] / ml] : n1
    const k = 1 / Math.max(0.5, m[0] * n1[0] + m[1] * n1[1])
    return [[p[0] + m[0] * dd * k, p[1] + m[1] * dd * k]]
  })
  let out = once(1)
  const grows = (q: Poly) => Math.abs(signedArea(q)) >= Math.abs(signedArea(r))
  const wantGrow = d(r[0]) >= 0
  if (grows(out) !== wantGrow) out = once(-1)
  return unionOf([out]) ?? out
}

// A drafted outline as curve points: fitted to a tolerance that keeps it within the point limit.
export function piecePoints(r: Poly): ModelPoint[] {
  // a small round outline (a button) as a few curve points round it
  const b = boxOfPoly(r)
  if (Math.max(b.x1 - b.x0, b.y1 - b.y0) < 8) {
    const n = Math.min(8, r.length)
    return Array.from({ length: n }, (_, k) => { const p = r[Math.floor((k * r.length) / n)]; return { x: r2(p[0]), y: r2(p[1]), m: 'c' as const } })
  }
  for (const tol of [0.35, 0.6, 1, 1.6, 2.6, 4]) {
    const pts = ringPoints(r, tol)
    if (pts.length >= 3 && pts.length <= PIECE_POINTS) return pts.map(p => ({ ...p, x: r2(p.x), y: r2(p.y) }))
  }
  const pts = ringPoints(r, 6)
  return pts.slice(0, LIMITS.pointsMax).map(p => ({ ...p, x: r2(p.x), y: r2(p.y) }))
}

// The side outline at a key: the front outline's points put along the side outline at the same share of the way round from the top, moved by the front's middle (a key is
// drawn where the front puts the shape, moved with its turned middle), as the body templates' keys are made (scripts/body-templates/build.ts keyFrom).
export function keyFrom(front: ModelPoint[], side: Poly, mirror: boolean, axis: number): ModelPoint[] {
  const S0: Poly = mirror ? side.map(([x, y]) => [2 * axis - x, y]) : side
  const F: Poly = front.map(p => [p.x, p.y])
  const S = Math.sign(signedArea(S0)) === Math.sign(signedArea(F)) ? S0 : [...S0].reverse()
  // the way round is measured from the top of the outline in its middle (a garment's flat hem or cut has no one topmost point): that point put into the outline
  const fromTop = (q: Poly): { ring: Poly; at: number[] } => {
    const b = boxOfPoly(q), mid = (b.x0 + b.x1) / 2
    let best = -1, by = Infinity, bp: V = q[0]
    for (let k = 0; k < q.length; k++) {
      const a = q[k], c = q[(k + 1) % q.length]
      if ((a[0] <= mid && c[0] > mid) || (c[0] <= mid && a[0] > mid)) {
        const y = a[1] + ((mid - a[0]) / (c[0] - a[0])) * (c[1] - a[1])
        if (y < by) { by = y; best = k; bp = [mid, y] }
      }
    }
    if (best < 0) { const top = q.reduce((t, p, i) => (p[1] < q[t][1] ? i : t), 0); return { ring: [...q.slice(top), ...q.slice(0, top)], at: q.map((_, i) => (i - top + q.length) % q.length) } }
    const ring: Poly = [bp, ...q.slice(best + 1), ...q.slice(0, best + 1)]
    return { ring, at: q.map((_, i) => (i - best - 1 + q.length) % q.length + 1) }
  }
  const shares = (q: Poly) => {
    const n = q.length, acc = [0]
    for (let k = 1; k <= n; k++) { const a = q[k - 1], b = q[k % n]; acc.push(acc[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])) }
    return acc.map(v => v / (acc[n] || 1))
  }
  const fT = fromTop(F), sT = fromTop(S), fF = shares(fT.ring), fS = shares(sT.ring), m = sT.ring.length
  const on = (f: number): V => {
    let k = 0
    while (k < m - 1 && fS[k + 1] < f) k++
    const a = sT.ring[k], b = sT.ring[(k + 1) % m], t = (f - fS[k]) / ((fS[k + 1] - fS[k]) || 1)
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
  const drawn = flatten(build(front, true), true), xs = drawn.map(q => q[0]), mx = (Math.min(...xs) + Math.max(...xs)) / 2
  return front.map((_, i) => { const [x, y] = on(fF[fT.at[i]]); return { x: r2(x + mx - axis), y: r2(y), m: 'c' as const } })
}

// ---- the body, read at rest ----

interface BodyPoint { x: number; y: number; inf: Array<[string, number]> }
export interface BodyFrame {
  axis: number
  // the head unit, and cm per unit of the drawing
  U: number
  cm: number
  levels: Record<Level, number>
  joints: { shoulder: V; elbow: V; wrist: V; hip: V; knee: V; ankle: V }
  // the outlines of the shapes of these groups and their twins (the Body layer unless told; `left`: the groups alone), from the front and from the side (90°), in the
  // model's space
  front: (groups: readonly string[], layers?: readonly ModelLayer[], left?: boolean) => Poly[]
  side: (groups: readonly string[], layers?: readonly ModelLayer[], left?: boolean) => Poly[]
  // the depth (z) the shapes of these groups are drawn at, the most in front, and from behind
  zOf: (groups: readonly string[], layers?: readonly ModelLayer[]) => { z: number; zBack: number }
  // the left side's groups and their twins
  twin: (g: string) => string
  // the points of the body (its originals: the middle and the left side) and the groups each follows, for these groups
  points: (groups: readonly string[]) => BodyPoint[]
  // the outline width of the body's shapes
  outline: number | null
}

const isBodyKind = (s: ModelShape) => !s.helper && s.closed && (!s.kind || s.kind === 'base' || s.kind === 'stretch') && s.view !== 'back'

export function readBody(c: ModelContent): BodyFrame | null {
  const g = c.guide
  if (!g || BODY_GROUPS.some(id => !c.groups.some(x => x.id === id))) return null
  const level = (name: string) => g.lines.find(l => l.name === name)?.y
  const chin = level('Chin'), chest = level('Chest'), waist = level('Waist'), crotch = level('Crotch'), knees = level('Knees'), soles = level('Soles')
  if (chin === undefined || chest === undefined || waist === undefined || crotch === undefined || knees === undefined || soles === undefined) return null
  const values = defaultValues(c)
  const height = bodyRange(c, 'body-height')
  const U = g.head, axis = c.axis ?? 100
  const cm = (height ? valueOf(height, values) : 170) / Math.max(1, soles - g.top)
  const front = solve(c, values, 'front'), side = solve(c, values, viewFor(90))
  const groupById = new Map(c.groups.map(x => [x.id, x]))
  const objects = new Map(c.objects.map(o => [o.id, o]))
  const shapes = new Map(c.shapes.map(s => [s.id, s]))
  const shapesOf = (groups: readonly string[], layers: readonly ModelLayer[]) => groups.flatMap(gid => (groupById.get(gid)?.objects ?? []).flatMap(oid => {
    const o = objects.get(oid)
    return o && layers.includes(o.layer) && !o.garment ? o.shapes.map(sid => shapes.get(sid)).filter((s): s is ModelShape => !!s && isBodyKind(s)) : []
  }))
  const toModel = (s: Solved) => { const inv: Mat = inverse(s.global); return (p: [number, number]): V => apply(inv, p[0], p[1]) }
  const polysOf = (s: Solved) => {
    const back = toModel(s)
    return (groups: readonly string[], layers: readonly ModelLayer[] = ['body']) => shapesOf(groups, layers).map(sh => s.shapes[sh.id]).filter(r => r?.visible && r.poly.length > 2).map(r => r.poly.map(back))
  }
  const twins = new Map<string, string>()
  for (const x of c.groups) if (x.mirrorOf && x.mirrorOf !== x.id) { twins.set(x.mirrorOf, x.id); twins.set(x.id, x.mirrorOf) }
  const withTwins = (groups: readonly string[]) => [...new Set(groups.flatMap(id => (twins.has(id) ? [id, twins.get(id)!] : [id])))]
  const pivot = (id: string, fallback: V): V => { const p = front.pivots[id]; return p ? [p[0], p[1]] : fallback }
  const shoulder = pivot('upperarmL', [axis + U * 0.7, chin + U * 0.6]), elbow = pivot('forearmL', [shoulder[0] + U * 0.1, waist]), wrist = pivot('handL', [elbow[0] + U * 0.1, crotch])
  const hip = pivot('thighL', [axis + U * 0.35, crotch - U * 0.3]), knee = pivot('shinL', [hip[0], knees]), ankle = pivot('footL', [knee[0], soles - U * 0.4])
  const torsoFront = unionOf(polysOf(front)(['chest', 'pelvis']))
  // the neck's base: where the chest's top crosses the middle
  const neck = topAt(torsoFront, axis) ?? chin + U * 0.42
  const hipY = waist + 0.6 * (crotch - waist)
  const levels: Record<Level, number> = {
    neck, bust: chest, underbust: chest + 0.25 * U, waist, highHip: (waist + hipY) / 2, hip: hipY, lowHip: hipY + 0.6 * (crotch - hipY), crotch,
    midThigh: crotch + 0.5 * (knees - crotch), knee: knees, calf: knees + 0.4 * (soles - knees), ankle: soles - 0.42 * U, floor: soles - 0.28 * U,
  }
  const zOf = (groups: readonly string[], layers: readonly ModelLayer[] = ['body']) => {
    let z = 0, zBack = 0
    // every shape counts, even one seen only from the front or the back (a pectoral is drawn over the chest's side as the figure turns, a shoulder blade over the back)
    for (const gid of groups) for (const oid of groupById.get(gid)?.objects ?? []) {
      const o = objects.get(oid)
      if (!o || !layers.includes(o.layer) || o.garment) continue
      for (const sid of o.shapes) { const s = shapes.get(sid); if (s && !s.helper) { z = Math.max(z, s.z); zBack = Math.max(zBack, s.zBack ?? s.z) } }
    }
    return { z, zBack }
  }
  // each original body point and the groups it follows: its skin weights, and the rest to its own group
  const groupOfShape = new Map<string, string>()
  for (const x of c.groups) for (const oid of x.objects) for (const sid of objects.get(oid)?.shapes ?? []) groupOfShape.set(sid, x.id)
  const points = (groups: readonly string[]): BodyPoint[] => shapesOf(groups, ['body']).filter(s => !s.mirrorOf && !s.cloneOf).flatMap(s => {
    const r = front.shapes[s.id], own = groupOfShape.get(s.id)
    if (!r || !own) return []
    const back = toModel(front)
    return r.rig.map((p, i): BodyPoint => {
      const inf: Array<[string, number]> = (s.skin ?? []).flatMap(k => ((k.w[i] ?? 0) > 0 ? [[k.g, k.w[i]] as [string, number]] : []))
      const total = inf.reduce((n, [, w]) => n + w, 0)
      if (total < 1) inf.push([own, 1 - total])
      const [x, y] = back(apply(r.frame, p.x, p.y) as [number, number])
      return { x, y, inf }
    })
  })
  const widths = shapesOf(['chest'], ['body']).map(s => s.outline).filter((w): w is number => typeof w === 'number')
  return {
    axis, U, cm, levels, joints: { shoulder, elbow, wrist, hip, knee, ankle },
    front: (gs, layers, left) => polysOf(front)(left ? gs : withTwins(gs), layers), side: (gs, layers, left) => polysOf(side)(left ? gs : withTwins(gs), layers),
    zOf: (gs, layers) => zOf(withTwins(gs), layers), twin: id => twins.get(id) ?? id, points, outline: widths.length ? Math.max(...widths) : null,
  }
}

// ---- pieces ----

interface Piece {
  role: string
  front: Poly
  side: Poly | null
  // the outline the back view shows, when it is not the front's (a jacket's high back neck)
  back?: Poly | null
  // a left piece, with a twin on the right
  twin: boolean
  // the groups its points follow, and how
  follow: readonly string[]
  blend?: 'shoulder' | 'skirt' | 'none'
  // the points that stand off the body hang: from 0 at `from` to the full weight at `to` (levels down the body)
  hang?: { from: number; to: number; max: number }
  z: number
  zBack: number
  slot: string
  join: boolean
  // a detail: seen from the front (or the back), at the depth the body's surface is there
  detail?: { view: 'front' | 'back'; depth: number }
}

const TORSO = ['chest', 'pelvis'], ARM = ['upperarmL', 'forearmL'], SEAT = ['pelvis', 'thighL'], LEG = ['thighL', 'shinL'], LOWER = ['pelvis', 'thighL', 'shinL', 'footL']
const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t))

// What a garment covers.
export function regionsOf(kind: GarmentKind): Region[] {
  const out: Region[] = []
  if (kind.torso || kind.bra || kind.cloak) out.push('upper')
  if (kind.seat || kind.skirt) out.push('lower')
  if (kind.shoe) out.push('feet')
  if (kind.hat) out.push('head')
  if (kind.scarf) out.push('neck')
  if (kind.belt) out.push('waist')
  return out
}

// The gap a garment keeps from the body at each girth, in cm: its ease, at least the clearance of what is under it, and its own thickness.
interface Gaps { chest: number; waist: number; hip: number; arm: number; sleeve: number; thick: number }
function gapsOf(g: Pick<ModelGarment, 'ease' | 'weight'>, kind: GarmentKind, clearance: number): Gaps {
  // the cloth's thickness (what a garment over it keeps clear by); its own outline is let out by at most half a centimetre of it
  const thick = kind.part === 'feet' || kind.part === 'head' || kind.part === 'waist' ? Math.min(0.5, thicknessCm(g.weight)) : Math.min(1.5, thicknessCm(g.weight))
  const gap = (e: number) => Math.max(MIN_GAP_CM, GAP_PER_EASE * e, clearance) + Math.min(0.5, thick)
  return { chest: gap(g.ease.chest), waist: gap(g.ease.waist), hip: gap(g.ease.hip), arm: gap(g.ease.arm), sleeve: g.ease.sleeve, thick }
}

// Where a garment is in the stack of layers: a belt is drawn under the outer layer, so it counts as under it.
const rankOf = (g: ModelGarment): number => (g.part === 'waist' && g.layer === 'accessory' ? 2.5 : GARMENT_LAYER_ORDER.indexOf(g.layer))

// How far out the garments already worn under one reach in a region, in cm.
function clearanceOf(c: ModelContent, region: Region, layer: GarmentLayer, except: string | null, part?: string): number {
  const rank = part === 'waist' && layer === 'accessory' ? 2.5 : GARMENT_LAYER_ORDER.indexOf(layer)
  let best = 0
  for (const o of c.objects) {
    const g = o.garment, kind = g ? garmentKindById(g.kind) : undefined
    // a belt is round the top and the bottom at the waist
    const covers = kind ? regionsOf(kind) : [], inRegion = covers.includes(region) || (covers.includes('waist') && (region === 'upper' || region === 'lower'))
    if (!g || !kind || o.id === except || rankOf(g) >= rank || !inRegion) continue
    // its outline's reach and the rest of its thickness: what is over it keeps clear of the whole cloth
    const gaps = gapsOf(g, kind, clearanceOf(c, region, g.layer, o.id, g.part))
    best = Math.max(best, (region === 'lower' ? gaps.hip : gaps.chest) - Math.min(0.5, gaps.thick) + gaps.thick)
  }
  return best
}

// The neckline taken out of a body piece (from the front), at the top of the piece in the middle.
function necklineOf(neck: Neckline, B: BodyFrame, top: number, half: number): Poly | null {
  const { axis, U, levels } = B
  if (neck === 'none') return null
  if (neck === 'crew') return ellipse(axis, top, half + 0.03 * U, 0.1 * U)
  if (neck === 'collar') return ellipse(axis, top, half + 0.05 * U, 0.08 * U)
  if (neck === 'scoop') return ellipse(axis, top, half * 1.7, 0.32 * U)
  const bottom = neck === 'v' ? levels.bust - 0.05 * U : levels.waist - 0.1 * U
  return [[axis - half - 0.04 * U, top - 2 * U], [axis + half + 0.04 * U, top - 2 * U], [axis + half + 0.04 * U, top + 0.02 * U], [axis, bottom], [axis - half - 0.04 * U, top + 0.02 * U]]
}

// A skirt from one level to another: the body's outline down to the hip, then straight out to a hem `flare` times as wide as the hip, the hem curving a little down
// in the middle. In the view the outlines are from; `mid` is its middle line (the axis from the front, the middle of the hip from the side).
function skirtRing(polys: Poly[], from: number, hipY: number, hem: number, flare: number, d: number, U: number, mid: number | null): Poly | null {
  const body = unionOf(polys)
  if (!body) return null
  const top = Math.min(from, hipY - 0.05 * U)
  const upper = offsetRing(intersect(body, band(top, hipY + 0.02 * U)) ?? [], () => d)
  const hipSpan = spanAt(body, hipY, mid)
  if (!hipSpan) return upper
  const cx = mid ?? (hipSpan[0] + hipSpan[1]) / 2, half = (hipSpan[1] - hipSpan[0]) / 2 + d, hemHalf = half * flare
  // the hem curves down a little in the middle from the front (seen from the side it is straight)
  const sag = mid === null ? 0 : 0.05 * U * Math.min(1, flare - 0.95)
  const hemPts: Poly = Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [cx + hemHalf - 2 * hemHalf * t, hem + sag * Math.sin(Math.PI * t)] as V })
  const lower: Poly = [[cx - half, hipY - 0.02 * U], [cx + half, hipY - 0.02 * U], ...hemPts]
  return unionOf(upper ? [upper, lower] : [lower])
}

// The pieces of a garment of this kind on this body.
function draft(B: BodyFrame, kind: GarmentKind, g: ModelGarment, clearance: Partial<Record<Region, number>>): Piece[] | string {
  const { axis, U, levels: L, joints: J } = B
  const u = (cm: number) => cm / B.cm
  const lay = LAYER_Z[g.layer]
  const lowerZ = B.zOf(LOWER), torsoZ = B.zOf(TORSO), armZ = B.zOf([...ARM, 'handL'])
  // the bottoms well over the bare legs and feet (shoes go between), the tops well over the bottoms
  const Zl = lowerZ.z + 1.2, ZlB = lowerZ.zBack + 1.2
  const Zt = Math.max(torsoZ.z, Zl + 1) + 0.1, ZtB = Math.max(torsoZ.zBack, ZlB + 1) + 0.1
  const pieces: Piece[] = []
  const cloth = CLOTH_SLOT
  const up = gapsOf(g, kind, clearance.upper ?? 0), low = gapsOf(g, kind, clearance.lower ?? 0)
  // the gap down a body piece: the chest's to the bust, the waist's at the waist, the hip's below the hip
  const torsoGap = (p: V) => u(p[1] <= L.bust ? up.chest : p[1] <= L.waist ? lerp(up.chest, up.waist, (p[1] - L.bust) / (L.waist - L.bust)) : lerp(up.waist, up.hip, (p[1] - L.waist) / (L.hip - L.waist)))
  const seatGap = (p: V) => u(lerp(low.waist, low.hip, (p[1] - L.waist) / (L.hip - L.waist)))
  const loose = g.fit === 'loose' || g.fit === 'oversized'
  const torsoFront = unionOf(B.front(TORSO)), torsoSide = unionOf(B.side(TORSO))
  // the depth of the body's front (and back) surface at a level, from the side view
  const depthAt = (y: number, back = false) => {
    const s = spanAt(torsoSide, y, null)
    return s ? (back ? s[0] - axis : s[1] - axis) : back ? -0.4 * U : 0.4 * U
  }
  const neckSpan = spanAt(unionOf(B.front(['neck'])), L.neck - 0.1 * U, axis)
  const neckHalf = neckSpan ? (neckSpan[1] - neckSpan[0]) / 2 : 0.22 * U
  // a detail on a piece, drawn just in front of it (`bump`) from the front and from behind
  const detail = (role: DetailKind | string, front: Poly | null, on: { z: number; zBack: number }, bump: number, opts: { twin?: boolean; view?: 'front' | 'back'; slot?: string; y?: number; follow?: readonly string[] } = {}): void => {
    if (!front || front.length < 3) return
    const view = opts.view ?? 'front', y = opts.y ?? boxOfPoly(front).y0
    pieces.push({ role, front, side: null, twin: !!opts.twin, follow: opts.follow ?? TORSO, z: on.z + bump, zBack: on.zBack + bump, slot: opts.slot ?? (TRIMS.has(role as DetailKind) ? ACCENT_SLOT : cloth), join: false, detail: { view, depth: depthAt(y, view === 'back') } })
  }
  const rect = (x0: number, y0: number, x1: number, y1: number): Poly => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

  // the body of a top, a dress or a coat
  let torsoPiece: Piece | null = null
  if (kind.torso) {
    const hem = kind.torso.to === 'waist' && kind.skirt ? L.waist + 0.06 * U : L[kind.torso.to]
    const cut = band(-BIG, hem)
    const f = offsetRing(intersect(torsoFront, cut) ?? [], torsoGap), s = offsetRing(intersect(torsoSide, cut) ?? [], torsoGap)
    if (!f) return 'The body has no chest to draft on.'
    const topMid = topAt(f, axis) ?? boxOfPoly(f).y0
    const hole = necklineOf(kind.torso.neck, B, topMid, neckHalf)
    const shown = hole ? subtract(f, hole) : f
    // from behind, a high round neck
    const backHole = kind.torso.neck === 'none' ? null : ellipse(axis, topMid, neckHalf + 0.03 * U, 0.07 * U)
    torsoPiece = {
      role: 'body', front: shown ?? f, side: s, back: hole && kind.torso.neck !== 'crew' && kind.torso.neck !== 'collar' ? (backHole ? subtract(f, backHole) : f) : null,
      twin: false, follow: TORSO, blend: 'shoulder', z: Zt + lay, zBack: ZtB + lay, slot: cloth, join: true,
      ...(loose ? { hang: { from: L.waist, to: hem, max: 0.25 } } : {}),
    }
    pieces.push(torsoPiece)
  }
  // sleeves
  if (kind.sleeve) {
    const sl = kind.sleeve, upper = Math.hypot(J.elbow[0] - J.shoulder[0], J.elbow[1] - J.shoulder[1]) || U
    const dirU: V = [J.elbow[0] - J.shoulder[0], J.elbow[1] - J.shoulder[1]], dirF: V = [J.wrist[0] - J.elbow[0], J.wrist[1] - J.elbow[1]]
    const along = (from: V, dir: V, t: number): V => { const l = Math.hypot(dir[0], dir[1]) || 1; return [from[0] + (dir[0] / l) * t, from[1] + (dir[1] / l) * t] }
    const extra = u(up.sleeve)
    const [end, dir] = sl === 'cap' ? [along(J.shoulder, dirU, 0.22 * upper + extra), dirU] : sl === 'short' ? [along(J.shoulder, dirU, 0.5 * upper + extra), dirU]
      : sl === 'elbow' ? [along(J.elbow, dirF, 0.08 * U + extra), dirF] : [along(J.wrist, dirF, -0.06 * U + extra), dirF]
    const armF = unionOf(B.front(ARM, undefined, true)), armS = unionOf(B.side(ARM, undefined, true))
    const gap = () => u(up.arm)
    const f = offsetRing(intersect(armF, before(end, dir)) ?? [], gap), s = offsetRing(intersect(armS, band(-BIG, end[1])) ?? [], gap)
    if (f) {
      pieces.push({ role: 'sleeve', front: f, side: s, twin: true, follow: ARM, blend: 'none', z: Zt + lay + 0.05, zBack: Math.max(armZ.zBack + 0.1, ZtB) + lay + 0.05, slot: cloth, join: true, ...(loose ? { hang: { from: end[1] - 0.4 * U, to: end[1], max: 0.25 } } : {}) })
      if (kind.details.includes('cuffs') && sl === 'long') {
        const cuff = intersect(f, before(along(end, dir, -0.16 * U), [-dir[0], -dir[1]])), cuffS = s ? intersect(s, band(along(end, dir, -0.16 * U)[1], BIG)) : null
        if (cuff) pieces.push({ role: 'cuffs', front: cuff, side: cuffS, twin: true, follow: ARM, blend: 'none', z: Zt + lay + 0.06, zBack: Math.max(armZ.zBack + 0.1, ZtB) + lay + 0.06, slot: ACCENT_SLOT, join: false })
      }
    }
  }
  // a bottom's seat and legs
  if (kind.seat) {
    const from = L[kind.seat.from], to = kind.legs === 'brief' ? L.crotch + 0.12 * U : L.crotch + 0.3 * U
    const f = offsetRing(intersect(unionOf(B.front(SEAT)), band(from, to)) ?? [], seatGap), s = offsetRing(intersect(unionOf(B.side(SEAT)), band(from, to)) ?? [], seatGap)
    if (!f) return 'The body has no hips to draft on.'
    const seat = { z: Zl + lay, zBack: ZlB + lay }
    pieces.push({ role: 'seat', front: f, side: s, twin: false, follow: SEAT, ...seat, slot: cloth, join: true })
    if (kind.details.includes('loops')) detail('waistband', intersect(f, band(-BIG, from + 0.08 * U)), seat, 0.01, { slot: cloth, y: from, follow: SEAT })
    if (kind.details.includes('pockets')) {
      const x0 = axis + 0.28 * U, y0 = from + 0.02 * U
      detail('pockets', intersect(f, [[x0, y0 - 1], [x0 + 0.45 * U, y0 - 1], [x0 + 0.45 * U, y0 + 0.32 * U], [x0 + 0.3 * U, y0 + 0.3 * U], [x0 + 0.08 * U, y0 + 0.12 * U]]), seat, 0.02, { twin: true, slot: cloth, follow: SEAT })
    }
    if (kind.details.includes('backPockets')) detail('backPockets', [[axis + 0.12 * U, L.hip - 0.12 * U], [axis + 0.45 * U, L.hip - 0.12 * U], [axis + 0.43 * U, L.hip + 0.2 * U], [axis + 0.29 * U, L.hip + 0.27 * U], [axis + 0.14 * U, L.hip + 0.2 * U]], seat, 0.02, { twin: true, view: 'back', slot: cloth, follow: SEAT, y: L.hip })
  }
  if (kind.legs && kind.legs !== 'brief') {
    const hem = (kind.legs === 'short' ? L.midThigh : kind.legs === 'knee' ? L.knee + 0.1 * U : L.floor) + u(low.sleeve)
    const legF = unionOf(B.front(LEG, undefined, true)), legS = unionOf(B.side(LEG, undefined, true))
    const gap = () => u(low.arm)
    const straight = (r: Poly | null, x: number | null): Poly | null => {
      // below the knee a leg that is not tight hangs straight down from the knee to the hem
      if (!r || g.fit === 'tight' || hem <= L.knee) return r
      const k = spanAt(r, L.knee, x)
      if (!k) return r
      const cx = (k[0] + k[1]) / 2, half = (k[1] - k[0]) / 2, hh = half * (loose ? 1.05 : 0.9)
      return unionOf([r, [[cx - half, L.knee], [cx + half, L.knee], [cx + hh, hem], [cx - hh, hem]]])
    }
    const f = offsetRing(straight(intersect(legF, band(L.crotch - 0.2 * U, hem)), J.knee[0]) ?? [], gap), s = offsetRing(straight(intersect(legS, band(L.crotch - 0.2 * U, hem)), null) ?? [], gap)
    // from the front each leg keeps to its own side, so the two show apart however close the legs are
    if (f) pieces.push({ role: 'leg', front: intersect(f, [[axis + 0.5, -BIG], [BIG, -BIG], [BIG, hem], [axis + 0.5, hem]]) ?? f, side: s ? intersect(s, band(-BIG, hem)) ?? s : null, twin: true, follow: LEG, z: Zl + lay, zBack: ZlB + lay, slot: cloth, join: true })
  }
  // a skirt (on its own, or a dress's or a coat's)
  if (kind.skirt) {
    const sk = kind.skirt, from = L[sk.from], hem = L[sk.to] + u(kind.part === 'top' ? 0 : low.sleeve)
    const d = u(sk.from === 'waist' ? low.waist : up.hip)
    const f = skirtRing(B.front(SEAT), from, L.hip, hem, sk.flare, d, U, axis), s = skirtRing(B.side(SEAT), from, L.hip, hem, 1 + (sk.flare - 1) * 0.5, d, U, null)
    if (!f) return 'The body has no hips to draft on.'
    // a dress's or a coat's skirt goes with its body; a skirt on its own with the bottoms
    const own = kind.part !== 'bottom'
    const at = { z: own ? Zt + lay - 0.01 : Zl + lay, zBack: own ? ZtB + lay - 0.01 : ZlB + lay }
    pieces.push({ role: 'skirt', front: f, side: s, twin: false, follow: SEAT, blend: 'skirt', hang: { from: L.hip, to: hem, max: 1 }, ...at, slot: cloth, join: true })
    if (kind.details.includes('vent')) detail('vent', [[axis - 0.012 * U, hem - 0.55 * U], [axis + 0.012 * U, hem - 0.55 * U], [axis + 0.012 * U, hem], [axis - 0.012 * U, hem]], at, 0.02, { view: 'back', slot: cloth, y: hem - 0.3 * U, follow: SEAT })
  }
  // a cloak: a back panel hung from the shoulders behind the body, and a cape over them
  if (kind.cloak) {
    const top = J.shoulder[1] - 0.15 * U, hem = L[kind.cloak.to], w = J.shoulder[0] - axis + 0.25 * U
    const back: Poly = [[axis - w, top], [axis + w, top], [axis + w * 1.5, hem], [axis, hem + 0.06 * U], [axis - w * 1.5, hem]]
    const ts = spanAt(torsoSide, top + 0.4 * U, null), bx = ts ? ts[0] : axis - 0.4 * U
    const backSide: Poly = [[bx + 0.15 * U, top], [bx - u(up.chest), top], [bx - u(up.chest) - 0.5 * U, hem], [bx + 0.1 * U, hem]]
    const behind = B.zOf([...TORSO, ...ARM, ...LOWER])
    pieces.push({ role: 'back', front: back, side: backSide, twin: false, follow: ['chest'], blend: 'none', hang: { from: L.bust, to: hem, max: 1 }, z: 0.5, zBack: Math.min(99, behind.zBack + 0.6), slot: cloth, join: true })
    const capeCut = band(-BIG, L.bust - 0.05 * U)
    const capeF = offsetRing(unionOf([intersect(torsoFront, capeCut), intersect(unionOf(B.front(ARM)), capeCut)].filter((p): p is Poly => !!p)) ?? [], torsoGap)
    const capeS = offsetRing(intersect(torsoSide, capeCut) ?? [], torsoGap)
    const hole = ellipse(axis, (capeF ? boxOfPoly(capeF).y0 : top), neckHalf + 0.03 * U, 0.1 * U)
    // the cape lies over the shoulders and the arms as the figure turns (well over the near arm), under the head and the hands
    if (capeF) pieces.push({ role: 'cape', front: subtract(capeF, hole) ?? capeF, side: capeS, twin: false, follow: TORSO, blend: 'shoulder', z: Zt + lay + 8, zBack: Math.min(99.5, Math.max(70, behind.zBack + 10)), slot: cloth, join: false })
  }
  // shoes and boots
  if (kind.shoe) {
    const top = kind.shoe === 'boot' ? L.calf + 0.1 * U : L.ankle - 0.05 * U
    const groups = kind.shoe === 'boot' ? ['footL', 'shinL'] : ['footL']
    const gap = () => u(up.chest)
    const f = offsetRing(intersect(unionOf(B.front(groups, undefined, true)), band(top, BIG)) ?? [], gap), s = offsetRing(intersect(unionOf(B.side(groups, undefined, true)), band(top, BIG)) ?? [], gap)
    if (!f) return 'The body has no feet to draft on.'
    const footZ = B.zOf(['footL'])
    const z = kind.shoe === 'boot' ? Zl + 0.35 : footZ.z + 0.05, zBack = kind.shoe === 'boot' ? ZlB + 0.35 : footZ.zBack + 0.05
    pieces.push({ role: 'foot', front: f, side: s, twin: true, follow: groups, z, zBack, slot: SHOE_SLOT, join: true })
    const soles = boxOfPoly(f).y1
    const sole = intersect(f, band(soles - 0.09 * U, BIG)), soleS = s ? intersect(s, band(soles - 0.09 * U, BIG)) : null
    if (sole) pieces.push({ role: 'sole', front: sole, side: soleS, twin: true, follow: ['footL'], z: z + 0.01, zBack: zBack + 0.01, slot: ACCENT_SLOT, join: false })
  }
  // a belt round the waist
  if (kind.belt) {
    const d = u(Math.max(clearance.lower ?? 0, clearance.upper ?? 0, MIN_GAP_CM) + up.thick)
    const all = unionOf(B.front([...TORSO, 'thighL']))
    const f = offsetRing(intersect(all, band(L.waist - 0.07 * U, L.waist + 0.07 * U)) ?? [], () => d), s = offsetRing(intersect(unionOf(B.side([...TORSO, 'thighL'])), band(L.waist - 0.07 * U, L.waist + 0.07 * U)) ?? [], () => d)
    if (!f) return 'The body has no waist to draft on.'
    const belt = { z: Zt + 0.25, zBack: ZtB + 0.25 }
    pieces.push({ role: 'band', front: f, side: s, twin: false, follow: ['pelvis'], ...belt, slot: SHOE_SLOT, join: false })
    detail('buckle', rect(axis - 0.09 * U, L.waist - 0.09 * U, axis + 0.09 * U, L.waist + 0.09 * U), belt, 0.01, { y: L.waist, follow: ['pelvis'] })
  }
  // a hat: a crown on the top of the head and a brim
  if (kind.hat) {
    const top = boxOfPoly(unionOf(B.front(['head'], ['body', 'hair'])) ?? [[axis, 0], [axis, 1], [axis + 1, 1]]).y0
    const level = top + 0.34 * U
    const headZ = B.zOf(['head'], ['body', 'hair'])
    const d = u(up.chest)
    const f = offsetRing(intersect(unionOf(B.front(['head'], ['body', 'hair'])), band(-BIG, level)) ?? [], () => d), s = offsetRing(intersect(unionOf(B.side(['head'], ['body', 'hair'])), band(-BIG, level)) ?? [], () => d)
    if (!f) return 'The body has no head to draft on.'
    const z = Math.min(99.4, headZ.z + 0.5), zBack = Math.min(99.4, headZ.zBack + 0.5)
    pieces.push({ role: 'crown', front: f, side: s, twin: false, follow: ['head'], z, zBack, slot: cloth, join: true })
    const fb = boxOfPoly(f), half = ((fb.x1 - fb.x0) / 2) * 1.5
    const sb = s ? boxOfPoly(s) : null, sHalf = sb ? ((sb.x1 - sb.x0) / 2) * 1.5 : half
    pieces.push({ role: 'brim', front: ellipse(axis, level, half, 0.07 * U), side: sb ? ellipse((sb.x0 + sb.x1) / 2, level, sHalf, 0.07 * U) : null, twin: false, follow: ['head'], z: z + 0.05, zBack: zBack + 0.05, slot: cloth, join: true })
  }
  // a scarf round the neck, one end hanging
  if (kind.scarf) {
    const d = u(Math.max(clearance.upper ?? 0, 1) + up.thick)
    const ring = unionOf([intersect(unionOf(B.front(['neck'])), band(L.neck - 0.2 * U, L.neck + 0.05 * U)), intersect(torsoFront, band(L.neck - 0.06 * U, L.neck + 0.08 * U))].filter((p): p is Poly => !!p))
    const ringS = unionOf([intersect(unionOf(B.side(['neck'])), band(L.neck - 0.2 * U, L.neck + 0.05 * U)), intersect(torsoSide, band(L.neck - 0.06 * U, L.neck + 0.08 * U))].filter((p): p is Poly => !!p))
    const f = offsetRing(ring ?? [], () => d), s = offsetRing(ringS ?? [], () => d)
    if (!f) return 'The body has no neck to draft on.'
    const z = Zt + 0.45, zBack = ZtB + 0.45
    pieces.push({ role: 'band', front: f, side: s, twin: false, follow: ['neck', 'chest'], z, zBack, slot: cloth, join: true })
    const x = axis + neckHalf * 0.6, y0 = L.neck, y1 = L.bust + 0.35 * U
    pieces.push({ role: 'end', front: [[x, y0], [x + 0.22 * U, y0], [x + 0.26 * U, y1], [x + 0.03 * U, y1]], side: null, twin: false, follow: ['chest'], blend: 'none', hang: { from: y0, to: y1, max: 1 }, z: z + 0.01, zBack: zBack + 0.01, slot: cloth, join: true, detail: { view: 'front', depth: depthAt(L.bust) + u(2) } })
  }
  // a bra: a band round the bust and its straps
  if (kind.bra) {
    const cut = band(L.bust - 0.14 * U, L.underbust + 0.04 * U)
    const gap = () => u(up.chest)
    const f = offsetRing(intersect(torsoFront, cut) ?? [], gap), s = offsetRing(intersect(torsoSide, cut) ?? [], gap)
    if (!f) return 'The body has no chest to draft on.'
    const bra = { z: Zt + lay, zBack: ZtB + lay }
    pieces.push({ role: 'body', front: f, side: s, twin: false, follow: ['chest'], ...bra, slot: cloth, join: true })
    const x = axis + 0.3 * U, topY = (topAt(torsoFront, x + 0.03 * U) ?? L.neck) + 0.02 * U
    detail('straps', [[x, topY], [x + 0.05 * U, topY], [x + 0.06 * U, L.bust - 0.12 * U], [x + 0.01 * U, L.bust - 0.12 * U]], bra, 0.01, { twin: true, y: L.bust - 0.2 * U, follow: ['chest'] })
  }

  // the details of a body piece
  if (torsoPiece) {
    const tp = torsoPiece, f = tp.front, fb = boxOfPoly(f), hem = fb.y1
    // the top of the neck: where the outline as drafted (from behind, before a deep neckline was taken out) meets the neck's side
    const nt = topAt(tp.back ?? f, axis + neckHalf + 0.06 * U) ?? fb.y0
    const vBottom = kind.torso?.neck === 'deepV' ? L.waist - 0.1 * U : kind.torso?.neck === 'v' ? L.bust - 0.05 * U : nt + 0.14 * U
    if (kind.details.includes('collar')) detail('collar', [[axis + neckHalf + 0.06 * U, nt - 0.02 * U], [axis + 0.015 * U, nt + 0.12 * U], [axis + neckHalf * 0.8, nt + 0.26 * U], [axis + neckHalf + 0.12 * U, nt + 0.06 * U]], tp, 0.02, { twin: true, slot: cloth })
    if (kind.details.includes('lapels')) detail('lapels', [[axis + neckHalf + 0.05 * U, nt + 0.01 * U], [axis + neckHalf + 0.22 * U, L.bust - 0.12 * U], [axis + neckHalf + 0.14 * U, L.bust - 0.02 * U], [axis + 0.01 * U, vBottom], [axis + neckHalf - 0.02 * U, nt + 0.08 * U]], tp, 0.02, { twin: true, slot: cloth })
    if (kind.details.includes('placket')) detail('placket', intersect(f, rect(axis - 0.04 * U, vBottom, axis + 0.04 * U, hem + 1)), tp, 0.01, { slot: cloth, y: L.bust })
    if (kind.details.includes('buttons')) {
      const ys = kind.id === 'shirt' ? Array.from({ length: 5 }, (_, k) => lerp(vBottom + 0.22 * U, hem - 0.25 * U, k / 4))
        : kind.id === 'vest' ? Array.from({ length: 4 }, (_, k) => lerp(vBottom + 0.12 * U, hem - 0.2 * U, k / 3))
          : kind.id === 'coat' ? [L.waist - 0.05 * U, L.hip - 0.05 * U] : [vBottom + 0.06 * U]
      const r = kind.id === 'shirt' ? 0.032 * U : 0.05 * U
      ys.forEach((y, k) => detail(`button${k + 1}`, ellipse(axis, y, r, r, 12), tp, 0.03, { slot: ACCENT_SLOT, y }))
    }
    if (kind.details.includes('pockets')) detail('pockets', rect(axis + 0.4 * U, L.hip - 0.12 * U, axis + 0.72 * U, L.hip - 0.03 * U), tp, 0.02, { twin: true, slot: cloth, y: L.hip })
    if (kind.details.includes('vent') && !kind.skirt) detail('vent', [[axis - 0.012 * U, hem - 0.5 * U], [axis + 0.012 * U, hem - 0.5 * U], [axis + 0.012 * U, hem], [axis - 0.012 * U, hem]], tp, 0.02, { view: 'back', slot: cloth, y: hem - 0.25 * U })
    if (kind.details.includes('hemBand')) {
      const hb = intersect(f, band(hem - 0.12 * U, BIG)), hbs = tp.side ? intersect(tp.side, band(hem - 0.12 * U, BIG)) : null
      if (hb) pieces.push({ role: 'hemBand', front: hb, side: hbs, twin: false, follow: TORSO, z: tp.z + 0.01, zBack: tp.zBack + 0.01, slot: ACCENT_SLOT, join: false })
    }
    if (kind.details.includes('kangaroo')) detail('kangaroo', [[axis - 0.36 * U, L.highHip - 0.05 * U], [axis + 0.36 * U, L.highHip - 0.05 * U], [axis + 0.5 * U, L.hip + 0.08 * U], [axis - 0.5 * U, L.hip + 0.08 * U]], tp, 0.02, { slot: cloth })
    if (kind.details.includes('hood')) {
      const hood = subtract(ellipse(axis, nt + 0.02 * U, neckHalf + 0.26 * U, 0.22 * U), ellipse(axis, nt + 0.08 * U, neckHalf + 0.05 * U, 0.17 * U))
      if (hood) pieces.push({ role: 'hood', front: hood, side: null, twin: false, follow: ['chest', 'neck'], z: tp.z + 0.06, zBack: tp.zBack + 0.06, slot: cloth, join: false, detail: { view: 'front', depth: 0 } })
    }
  }
  return pieces.filter(p => p.front.length >= 3)
}

// ---- the shapes of a garment ----

// The weights a point follows, copied from the nearest point of the body (a point on the right side reads the left side's, each group swapped for its twin).
function skinOf(B: BodyFrame, piece: Piece, pts: ModelPoint[]): ModelSkin[] {
  const near = B.points(piece.follow)
  if (!near.length) return []
  const per: Array<Map<string, number>> = pts.map(p => {
    const right = !piece.twin && p.x < B.axis - 0.5
    const x = right ? 2 * B.axis - p.x : p.x
    let best = near[0], bd = Infinity
    for (const q of near) { const d = (q.x - x) ** 2 + (q.y - p.y) ** 2; if (d < bd) { bd = d; best = q } }
    const m = new Map<string, number>()
    for (const [gid, w] of best.inf) { const id = right ? B.twin(gid) : gid; m.set(id, (m.get(id) ?? 0) + w) }
    // a skirt follows the pelvis most, the legs only a little
    if (piece.blend === 'skirt') {
      let moved = 0
      for (const [gid, w] of m) if (gid !== 'pelvis') { m.set(gid, w * 0.4); moved += w * 0.6 }
      m.set('pelvis', (m.get('pelvis') ?? 0) + moved)
    }
    // the shoulders of a body piece follow the arm a little near the joint
    if (piece.blend === 'shoulder') {
      const side = p.x >= B.axis ? 1 : -1, sx = side > 0 ? B.joints.shoulder[0] : 2 * B.axis - B.joints.shoulder[0], sy = B.joints.shoulder[1]
      const t = 1 - Math.hypot(p.x - sx, p.y - sy) / (0.45 * B.U)
      if (t > 0 && p.y < B.levels.bust) {
        const arm = side > 0 ? 'upperarmL' : B.twin('upperarmL'), w = 0.5 * t
        for (const [gid, v] of m) m.set(gid, v * (1 - w))
        m.set(arm, (m.get(arm) ?? 0) + w)
      }
    }
    return m
  })
  const groups = [...new Set(per.flatMap(m => [...m.keys()]))]
  const skin = groups.map(gid => ({ g: gid, w: per.map(m => Math.round((m.get(gid) ?? 0) * 100) / 100) }))
  // the rounding kept to a whole: the largest weight of each point takes what is over or short
  pts.forEach((_, i) => {
    const total = skin.reduce((n, k) => n + k.w[i], 0)
    if (Math.abs(total - 1) > 1e-9 && total > 0) { const top = skin.reduce((b, k) => (k.w[i] > b.w[i] ? k : b)); top.w[i] = Math.round((top.w[i] + 1 - total) * 100) / 100 }
  })
  return skin.filter(k => k.w.some(w => w > 0))
}

const step = (w: number) => WEIGHT_STEPS.reduce((b, s) => (Math.abs(s - w) < Math.abs(b - w) ? s : b), 0)

const ROLE_NAMES: Record<string, string> = {
  body: 'body', sleeve: 'sleeve', cuffs: 'cuff', seat: 'seat', leg: 'leg', skirt: 'skirt', back: 'back', cape: 'cape', foot: '', sole: 'sole', band: 'band', buckle: 'buckle',
  crown: 'crown', brim: 'brim', end: 'end', collar: 'collar', lapels: 'lapel', placket: 'placket', pockets: 'pocket', backPockets: 'back pocket', vent: 'vent', hemBand: 'hem',
  kangaroo: 'pocket', hood: 'hood', straps: 'strap', waistband: 'waistband',
}
const roleName = (role: string) => (/^button\d+$/.test(role) ? `button ${role.slice(6)}` : ROLE_NAMES[role] ?? role)

// The shape a piece is drawn as (and its id, kept from the one it replaces).
function shapeOf(B: BodyFrame, piece: Piece, id: string, name: string, joinName: string, old: ModelShape | undefined, side = ''): ModelShape {
  const pts = piecePoints(piece.front)
  if (piece.hang) {
    const h = piece.hang
    pts.forEach(p => { const w = step(lerp(0, h.max, (p.y - h.from) / Math.max(1e-6, h.to - h.from))); if (w > 0) p.w = w })
  }
  // the side keys only while figures can be turned (designerFeatures.ts FIGURE_ANGLES); drawn from the front only, a garment has none
  const angles = FIGURE_ANGLES && piece.side && piece.side.length >= 3 ? [{ at: 90, tilt: 0, pts: keyFrom(pts, piece.side, false, B.axis) }, { at: 270, tilt: 0, pts: keyFrom(pts, piece.side, true, B.axis) }] : []
  const seen: [number, number] | null = piece.detail ? (piece.detail.view === 'back' ? [120, 240] : [300, 60]) : null
  const base: ModelShape = {
    id, name: `${`${name} ${roleName(piece.role)}`.trim()}${side}`.slice(0, 60), closed: true, z: r2(Math.min(100, piece.z)), zBack: r2(Math.min(100, piece.zBack)), op: 1, view: piece.detail?.view ?? 'both',
    pts, half: 0, template: null, mirrorOf: null, back: piece.back ? piecePoints(piece.back) : null, loose: null,
    slot: piece.slot, outline: B.outline, join: piece.join ? joinName : null,
    skin: skinOf(B, piece, pts),
    turn: { depth: r2(piece.detail?.depth ?? 0), thick: null, dz: [], angles, seen },
  }
  if (!old) return base
  // a refit keeps how the shape was painted
  return { ...base, name: old.name, slot: old.slot ?? base.slot, gray: old.gray ?? null, tone: old.tone, derive: old.derive ?? null, shade: old.shade ?? null, grad: old.grad ?? null, outline: old.outline ?? base.outline, hide: old.hide }
}

// The garment's settings for a kind at its defaults.
export function newGarment(kind: GarmentKind): ModelGarment {
  const fabric = fabricById(kind.fabric) ?? fabricById('cotton')!
  return { kind: kind.id, layer: kind.layer, part: kind.part, fit: 'regular', ease: easeFor(kind, 'regular'), fabric: fabric.id, stiffness: fabric.stiffness, weight: fabric.weight, folds: true, causes: ['bend', 'hang', 'pull', 'gather'], depth: 60, parts: [], edits: [] }
}

// The garment group (the one that holds the garments, made when there is none).
function clothesGroup(c: ModelContent, make: MakeId): { content: ModelContent; id: string } {
  const has = c.groups.find(g => g.objects.some(oid => !!objectById(c, oid)?.garment)) ?? c.groups.find(g => g.name === CLOTHES_GROUP && !g.parent)
  if (has) return { content: c, id: has.id }
  const id = freshId(c, 'g', make)
  return { content: addGroup(c, { id, name: CLOTHES_GROUP, parent: null, objects: [], pivot: null, attach: null }), id }
}

const uniqueName = (c: ModelContent, name: string) => {
  const taken = new Set(c.objects.map(o => o.name))
  if (!taken.has(name)) return name
  for (let k = 2; ; k++) if (!taken.has(`${name} ${k}`)) return `${name} ${k}`
}

// The pieces of the garment of an object drafted afresh and put in its shapes, the ids kept role by role (so changed folds stay with their shape).
function fitInto(c: ModelContent, B: BodyFrame, o: ModelObject, g: ModelGarment, make: MakeId): Edit {
  const kind = garmentKindById(g.kind)
  if (!kind) return fail('The garment template is not known.')
  const clearance: Partial<Record<Region, number>> = {}
  for (const r of regionsOf(kind).concat(['upper', 'lower'])) clearance[r] = clearanceOf(c, r, g.layer, o.id, g.part)
  const pieces = draft(B, kind, g, clearance)
  if (typeof pieces === 'string') return fail(pieces)
  const oldParts = (g.parts ?? []).filter(p => !!shapeById(c, p.shape))
  const used = new Set<string>()
  const reuse = (role: string, twin: boolean): string | null => {
    const hit = oldParts.find(p => p.role === role && !used.has(p.shape) && !!shapeById(c, p.shape)?.mirrorOf === twin)
    if (!hit) return null
    used.add(hit.shape)
    return hit.shape
  }
  const shapes: ModelShape[] = [], parts: Array<{ shape: string; role: string }> = []
  let fresh = c
  const newId = () => { const id = freshId(fresh, 's', make); fresh = { ...fresh, shapes: [...fresh.shapes, { id } as ModelShape] }; return id }
  for (const piece of pieces) {
    const id = reuse(piece.role, false) ?? newId()
    const s = shapeOf(B, piece, id, o.name, o.name.slice(0, 40), shapeById(c, id), piece.twin ? ' (left)' : '')
    shapes.push(s); parts.push({ shape: id, role: piece.role })
    if (piece.twin) {
      const tid = reuse(piece.role, true) ?? newId()
      const old = shapeById(c, tid)
      const t = { ...twinShape(s, tid), name: s.name.replace(/ \(left\)$/, ' (right)') }
      shapes.push(old ? { ...t, name: old.name, slot: old.slot, gray: old.gray, tone: old.tone, outline: old.outline, hide: old.hide } : { ...t, slot: s.slot, outline: s.outline })
      parts.push({ shape: tid, role: piece.role })
    }
  }
  if (c.shapes.length - o.shapes.length + shapes.length > LIMITS.shapesMax) return fail(`A model may have at most ${LIMITS.shapesMax} shapes.`)
  if (shapes.length > LIMITS.shapesPerObjectMax) return fail(`An object may have at most ${LIMITS.shapesPerObjectMax} shapes.`)
  // the object's old shapes out, the new ones in its place
  const gone = new Set(o.shapes)
  const ids = new Set(shapes.map(s => s.id))
  const kept = c.shapes.filter(s => !gone.has(s.id) && !ids.has(s.id))
  const next: ModelContent = {
    ...c,
    shapes: [...kept, ...shapes],
    objects: c.objects.map(x => (x.id === o.id ? { ...x, layer: 'clothing', shapes: shapes.map(s => s.id), drape: drapeFor(g.stiffness, g.weight), garment: { ...g, parts: parts.slice(0, 40), edits: (g.edits ?? []).filter(e => ids.has(e.id.split(':')[1] ?? '')) } } : x)),
  }
  return done(next)
}

// A garment of a template added to the model, fitted to its body. Refused for a model with no body.
export function addGarment(c: ModelContent, kindId: string, make: MakeId = randomId): { content: ModelContent; objectId: string } | { refused: string } {
  const kind = garmentKindById(kindId)
  if (!kind) return { refused: 'There is no such garment.' }
  const B = readBody(c)
  if (!B) return { refused: NOT_A_BODY }
  if (c.objects.length >= LIMITS.objectsMax) return { refused: `A model may have at most ${LIMITS.objectsMax} objects.` }
  const grp = clothesGroup(c, make)
  const oid = freshId(grp.content, 'o', make)
  const name = uniqueName(grp.content, kind.name)
  const g = newGarment(kind)
  const withObject = addObject(grp.content, grp.id, { id: oid, name, layer: 'clothing', shapes: [], garment: g, drape: drapeFor(g.stiffness, g.weight) })
  const e = fitInto(withObject, B, objectById(withObject, oid)!, g, make)
  if (!e.ok) return { refused: e.reason }
  return { content: refitOver(e.content, B, oid, make), objectId: oid }
}

// The garments worn over one (a later layer over the same part of the body) fitted again, from the inside out, so they keep clear of it.
function refitOver(c: ModelContent, B: BodyFrame, objectId: string, make: MakeId): ModelContent {
  const o = objectById(c, objectId), kind = o?.garment ? garmentKindById(o.garment.kind) : undefined
  if (!o?.garment || !kind) return c
  const rank = rankOf(o.garment), mine = regionsOf(kind), waist = mine.includes('waist')
  const touches = (k: GarmentKind | undefined) => !!k && regionsOf(k).some(r => mine.includes(r) || (waist && (r === 'upper' || r === 'lower')) || (r === 'waist' && (mine.includes('upper') || mine.includes('lower'))))
  const over = c.objects.filter(x => x.garment && x.id !== objectId && rankOf(x.garment) > rank && touches(garmentKindById(x.garment.kind))).sort((a, b) => rankOf(a.garment!) - rankOf(b.garment!))
  let next = c
  for (const x of over) {
    const r = fitInto(next, B, objectById(next, x.id)!, x.garment!, make)
    if (r.ok) next = r.content
  }
  return next
}

// The garment of an object fitted to the body again (after the body, its ease, its layer or its fabric changed), and the garments worn over it after it.
export function refitGarment(c: ModelContent, objectId: string, make: MakeId = randomId): Edit {
  const o = objectById(c, objectId)
  if (!o?.garment) return fail('The object is not a garment.')
  const B = readBody(c)
  if (!B) return fail(NOT_A_BODY)
  const e = fitInto(c, B, o, o.garment, make)
  if (!e.ok) return e
  // what is worn over it keeps clear of it
  return done(refitOver(e.content, B, objectId, make))
}

// A change to a garment's settings, then a refit.
export function changeGarment(c: ModelContent, objectId: string, change: (g: ModelGarment) => ModelGarment, make: MakeId = randomId): Edit {
  const o = objectById(c, objectId)
  if (!o?.garment) return fail('The object is not a garment.')
  const g = change(o.garment)
  const next = { ...c, objects: c.objects.map(x => (x.id === objectId ? { ...x, garment: g } : x)) }
  return refitGarment(next, objectId, make)
}

export const setGarmentLayer = (c: ModelContent, id: string, layer: GarmentLayer, make?: MakeId): Edit => changeGarment(c, id, g => ({ ...g, layer }), make)
export function setGarmentFit(c: ModelContent, id: string, fit: Exclude<GarmentFit, 'custom'>, make?: MakeId): Edit {
  return changeGarment(c, id, g => { const kind = garmentKindById(g.kind); return kind ? { ...g, fit, ease: easeFor(kind, fit) } : g }, make)
}
export const EASE_RANGE = { min: -10, max: 80 } as const, SLEEVE_RANGE = { min: -30, max: 30 } as const
export function setGarmentEase(c: ModelContent, id: string, key: keyof ModelGarmentEase, value: number, make?: MakeId): Edit {
  const range = key === 'sleeve' ? SLEEVE_RANGE : EASE_RANGE
  const v = Math.round(Math.min(range.max, Math.max(range.min, Number.isFinite(value) ? value : 0)) * 10) / 10
  return changeGarment(c, id, g => {
    const ease = { ...g.ease, [key]: v }, kind = garmentKindById(g.kind)
    const fit = kind ? fitOf(kind, ease) : 'custom'
    return { ...g, ease, fit }
  }, make)
}
export function setGarmentFabric(c: ModelContent, id: string, fabric: string, make?: MakeId): Edit {
  const f = fabricById(fabric)
  if (!f) return fail('There is no such fabric.')
  return changeGarment(c, id, g => ({ ...g, fabric: f.id, stiffness: f.stiffness, weight: f.weight }), make)
}
export function setGarmentCloth(c: ModelContent, id: string, stiffness: number, weight: number, make?: MakeId): Edit {
  const s = Math.round(Math.min(100, Math.max(0, stiffness))), w = Math.round(Math.min(900, Math.max(30, weight)))
  return changeGarment(c, id, g => ({ ...g, stiffness: s, weight: w, fabric: fabricOf(s, w) }), make)
}

// A garment's settings changed without a refit (its folds).
export const withGarment = (c: ModelContent, objectId: string, change: (g: ModelGarment) => ModelGarment): ModelContent =>
  ({ ...c, objects: c.objects.map(o => (o.id === objectId && o.garment ? { ...o, garment: change(o.garment) } : o)) })

// What a garment is worn over, for its layer note: the garment under it that reaches out furthest over the same part of the body, how far out its cloth reaches (cm
// from the body) and how thick that cloth is (what the garment over it keeps clear by).
export function wornOver(c: ModelContent, o: ModelObject): { name: string; layer: string; cm: number; thick: number } | null {
  const g = o.garment, kind = g ? garmentKindById(g.kind) : undefined
  if (!g || !kind) return null
  const mine = regionsOf(kind), rank = rankOf(g)
  let best: { name: string; layer: string; cm: number; thick: number } | null = null
  for (const x of c.objects) {
    const xg = x.garment, xk = xg ? garmentKindById(xg.kind) : undefined
    if (!xg || !xk || x.id === o.id || rankOf(xg) >= rank) continue
    const region = mine.find(r => regionsOf(xk).includes(r) || (regionsOf(xk).includes('waist') && (r === 'upper' || r === 'lower')))
    if (!region) continue
    const gaps = gapsOf(xg, xk, clearanceOf(c, region, xg.layer, x.id, xg.part))
    const cm = (region === 'lower' ? gaps.hip : gaps.chest) - Math.min(0.5, gaps.thick) + gaps.thick
    if (!best || cm > best.cm) best = { name: x.name.trim() || xk.name, layer: LAYER_LABELS[xg.layer], cm: Math.round(cm * 10) / 10, thick: Math.round(gaps.thick * 10) / 10 }
  }
  return best
}
const LAYER_LABELS: Record<GarmentLayer, string> = { underwear: 'Underwear', base: 'Base', mid: 'Mid', outer: 'Outer', accessory: 'Accessories' }

// The garments of a model, in the order of the layers.
export function garmentsOf(c: ModelContent): ModelObject[] {
  return c.objects.filter(o => !!o.garment && !o.mirrorOf).sort((a, b) => GARMENT_LAYER_ORDER.indexOf(a.garment!.layer) - GARMENT_LAYER_ORDER.indexOf(b.garment!.layer))
}

// What a garment is made from, for its section: the template and the body.
export function madeFrom(c: ModelContent, o: ModelObject): string {
  const kind = o.garment ? garmentKindById(o.garment.kind) : undefined
  if (!kind) return 'Not drafted from a template.'
  const group = groupOfObject(c, o.id)
  return `${kind.name}, drafted on the body${group ? ` (in ${group.name})` : ''}.`
}
