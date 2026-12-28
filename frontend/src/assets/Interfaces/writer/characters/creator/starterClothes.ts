import type { CreatorBody, CreatorPart, CreatorPin, CreatorPoint, CreatorShape } from '../../../../../api/types'
import { BASE_RIG } from './baseRig'
import { clamp, lerp } from './geometry'
import { chainShadow, clipU, limbHalf, limbOutline, limbShadow, pt, shape, torsoGeo, torsoShadow, type LimbId, type TorsoGeo } from './starterGeo'

// The clothes and accessories of the character creator's starter set (C2c), drawn as the C1 prototype drew them, on the base body. A garment is one part whose shapes
// lie in several areas: a top on the torso and both upper arms, trousers on the hips and both legs. Garments are paired: a torso shape is the garment's right half (just
// past the middle, so the two halves overlap), drawn mirrored on the left; a sleeve or a trouser leg is drawn on each limb. Accessories that are not the same on both
// sides (a belt's buckle, a bag across the body, a scarf's tail, glasses) are single parts. Each garment is a fixed cut; its colour is the writer's, from its slot.

type P = CreatorPoint
type XY = [number, number] | [number, number, boolean]
type Fit = 'tight' | 'regular' | 'loose'
type Sleeve = 'none' | 'cap' | 'short' | 'elbow' | 'long'

// How much wider than the body a garment of each fit is, in the figure's units.
const EASE: Record<Fit, number> = { tight: 1.2, regular: 3.5, loose: 8 }
// Necklines: how far the opening stands off the neck, and how deep it goes down the middle (a V's point a corner).
const NECKS = {
  crew: { open: 3, depth: 7, corner: false }, v: { open: 5, depth: 27, corner: true }, scoop: { open: 10, depth: 21, corner: false }, boat: { open: 22, depth: 6, corner: false },
  tank: { open: 13, depth: 22, corner: false }, turtle: { open: 2, depth: 4, corner: false }, collar: { open: 4, depth: 10, corner: true },
}
type Neck = keyof typeof NECKS
// Layers: shoes over the feet (3), trouser legs over the shoes, boots over the trousers; on the torso (10) the hips of trousers, a skirt, a dress, a top, a belt, a jacket, a
// bag and a scarf, each over the one before; sleeves over the arms and their shadows (12, 12.5), under the hands (14); glasses over the face, under the hair in front (30).
export const CLOTHES_Z = { shoes: 4, legs: 4.5, boots: 5, bottoms: 10.3, skirt: 10.35, dress: 10.5, top: 10.6, belt: 10.8, outer: 11, bag: 11.2, scarf: 11.4, topSleeve: 12.6, dressSleeve: 12.7, outerSleeve: 12.9, glasses: 28 }
// Just past the middle: where a garment's right half ends, so the mirrored halves overlap and no seam shows.
const MID = -0.6

const asP = (T: TorsoGeo, list: XY[]): P[] => list.map(([x, y, c]) => T.tp(x, y, !!c))

// A band along a curve (figure units), `w0` wide at its start and `w1` at its end, as the points of its outline.
function bandXY(curve: Array<[number, number]>, w0: number, w1 = w0): XY[] {
  const n = curve.length, top: XY[] = [], bot: XY[] = []
  for (let i = 0; i < n; i += 1) {
    const a = curve[Math.max(0, i - 1)], b = curve[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
    const w = lerp(w0, w1, n > 1 ? i / (n - 1) : 0) / 2, nx = (-dy / len) * w, ny = (dx / len) * w
    top.push([curve[i][0] + nx, curve[i][1] + ny]); bot.push([curve[i][0] - nx, curve[i][1] - ny])
  }
  return [...top, ...bot.reverse()]
}
const sampleXY = (f: (t: number) => [number, number], n: number) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
// A rectangle from (x0, y0) to (x1, y1), its corners sharp.
const rect = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0, true], [x1, y0, true], [x1, y1, true], [x0, y1, true]]
// A shape in another area than its part's.
const inArea = (s: CreatorShape, area: CreatorShape['area']): CreatorShape => ({ ...s, area })

// ---- the torso of a top, a dress or a jacket ----
// The right half from the neckline down to the hem: its outer edge (from the opening at the neck down the shoulder and the side to the hem's corner), and the garment's
// width at each height (the body's and the ease; below the bust a looser cut falls straight rather than following the waist).
function torsoEdge(T: TorsoGeo, neck: Neck, hemY: number, e: number, drape: number) {
  const nk = NECKS[neck], { N, S, nb, sy } = T, ox = nk.open
  const bustW = T.halfAt(T.bust)
  const w = (y: number) => Math.max(T.halfAt(y) + e, y > T.bust ? (bustW + e) * lerp(1, drape, clamp((y - T.bust) / 70, 0, 1)) : 0)
  const outer: XY[] = neck === 'tank'
    ? [[N + ox, nb - 3, true], [N + ox + 9, nb - 1, true], [bustW - 2, T.armpit - 12], [w(T.armpit + 6) - 1, T.armpit + 6, true]]
    : [[N + ox, nb - 3.5, true], [N + ox + (S - N - ox) * 0.45, nb + 1.5], [S - 12, sy - 3 - e * 0.35], [S - 5 + e * 0.6, sy + 10], [w(T.armpit), T.armpit]]
  for (const y of [T.bust, T.ribs, T.waist, lerp(T.waist, T.hipY, 0.55), T.hipY, T.crotch, T.crotch + 30, T.crotch + 60]) if (y < hemY - 6 && y > outer[outer.length - 1][1] + 4) outer.push([w(y), y])
  outer.push([w(hemY) + 0.5, hemY, true])
  // The points at the neck follow the neck (so the shoulders slider never moves the neckline off it).
  const pins: Record<string, CreatorPin> = { 0: { area: 'neck', u: (N + ox) / N, v: T.nv(nb - (neck === 'tank' ? 3 : 3.5)) } }
  if (neck === 'tank') pins[1] = { area: 'neck', u: (N + ox + 9) / N, v: T.nv(nb - 1) }
  return { outer, w, pins }
}

// The right half of a top's, a dress's bodice's torso: the edge, the hem to the middle, up the middle to the neckline, along it to the opening.
function torsoHalf(T: TorsoGeo, neck: Neck, hemY: number, e: number, drape: number): { base: CreatorShape; shadow: CreatorShape } {
  const nk = NECKS[neck], { N, nb } = T, ox = nk.open, d = nk.depth
  const { outer, w, pins } = torsoEdge(T, neck, hemY, e, drape)
  const neckline: XY[] = nk.corner ? [[MID, nb + d, true]] : [[MID, nb + d, true], [(N + ox) * 0.22, nb + d * 0.985], [(N + ox) * 0.62, nb + d * 0.72]]
  const half: XY[] = [...outer, [w(hemY) * 0.5, hemY + 1.5], [MID, hemY + 1.5, true], ...neckline]
  return {
    base: shape(asP(T, half), 'base', { pins }),
    shadow: shape(torsoShadow(T, neck === 'tank' ? T.armpit + 8 : T.armpit - 16, hemY, y => w(y) - T.halfAt(y)), 'shadow', { side: 'R' }),
  }
}

// ---- sleeves ----
// A sleeve down the upper arm to `t` (1 the elbow) and on down the forearm to `fore`, `e` wider than the arm (less at the shoulder), with its shadows.
function sleeveShapes(body: CreatorBody, t: number, fore: number, e: number, z: number): CreatorShape[] {
  const up = (v: number) => e * (0.45 + 0.55 * Math.min(1, v * 5)), down = (v: number) => e + v * 1.5
  const out: CreatorShape[] = [inArea(shape(limbOutline(body, 'upperArm', up, 0, t, true, t >= 1), 'base', { z }), 'upperArm')]
  if (fore > 0) out.push(inArea(shape(limbOutline(body, 'foreArm', down, 0, fore, true, false), 'base', { z }), 'foreArm'))
  // (FG1) A sleeve that goes past the elbow has one shadow through it.
  if (fore > 0) out.push(...chainShadow(body, { limb: 'upperArm', ease: up, from: 0 }, { limb: 'foreArm', ease: down, to: fore }, z + 0.05).map(s => inArea(s, 'upperArm')))
  else out.push(...limbShadow(body, 'upperArm', up, 0, t, z + 0.05).map(s => inArea(s, 'upperArm')))
  return out
}
const SLEEVES: Record<Sleeve, { t: number; fore: number } | null> = { none: null, cap: { t: 0.22, fore: 0 }, short: { t: 0.46, fore: 0 }, elbow: { t: 1, fore: 0.12 }, long: { t: 1, fore: 0.95 } }

// ---- the garments ----
type Part = Omit<CreatorPart, 'area' | 'paired'> & { area?: CreatorPart['area']; paired?: boolean }
const part = (p: Part): CreatorPart => ({ area: 'torso', paired: true, ...p })

// A shirt's collar: a flap each side (its shadow under it), the placket down the middle and its buttons.
function collarShapes(T: TorsoGeo, hemY: number, buttons: boolean): CreatorShape[] {
  const { N, nb } = T
  const flap: XY[] = [[2, nb + 9, true], [N + 3, nb - 6, true], [N + 13, nb + 3], [12, nb + 14]]
  const pin = { 1: { area: 'neck' as const, u: (N + 3) / N, v: T.nv(nb - 6) } }
  const out: CreatorShape[] = [
    shape(asP(T, flap.map(([x, y, c]) => [x + 1.4, y + 2.2, c] as XY)), 'shadow'),
    shape(asP(T, flap), 'base', { pins: pin }),
    shape(asP(T, rect(MID, nb + 12, 0.55, hemY - 2)), 'shadow'),
  ]
  if (buttons) for (let y = nb + 26; y < hemY - 10; y += 26) out.push(shape(asP(T, rect(MID, y, 1.6, y + 3)), 'shadow'))
  return out
}

interface TopSpec { id: string; name: string; neck: Neck; sleeve: Sleeve; hem: 'crop' | 'waist' | 'hip' | 'tunic'; fit: Fit; hood?: boolean }
function top(body: CreatorBody, T: TorsoGeo, s: TopSpec): CreatorPart {
  const e = EASE[s.fit], { N, nb } = T
  const hemY = s.hem === 'crop' ? T.ribs + 6 : s.hem === 'waist' ? T.waist + 10 : s.hem === 'hip' ? lerp(T.waist, T.hipY, 0.85) : T.crotch + 26
  const { base, shadow } = torsoHalf(T, s.neck, hemY, e, s.fit === 'loose' ? 1.02 : s.fit === 'tight' ? 0.7 : 0.88)
  const shapes: CreatorShape[] = []
  // A turtleneck's collar up the neck (behind the torso's neckline, over the neck), with its shadow at the top and a fold.
  if (s.neck === 'turtle') shapes.push(inArea(shape([T.np(MID, T.chin + 1, true), T.np(N + 3, T.chin + 1, true), T.np(N + 3.5, nb + 4), T.np(MID, nb + 4, true)]), 'neck'))
  shapes.push(base, shadow)
  if (s.neck === 'turtle') {
    shapes.push(inArea(shape([T.np(MID, T.chin + 1, true), T.np(N + 3, T.chin + 1, true), T.np(N + 3, T.chin + 5, true), T.np(MID, T.chin + 5, true)], 'shadow'), 'neck'))
    shapes.push(inArea(shape(bandXY(sampleXY(u => [lerp(MID, N + 2, u), nb - 4 + Math.cos(u * Math.PI / 2) * 2.5], 6), 1.6).map(([x, y]) => T.np(x, y)), 'shadow'), 'neck'))
  }
  if (s.neck === 'collar') shapes.push(...collarShapes(T, hemY, true))
  if (s.hood) {
    // The cords of the hood and the pocket across the front.
    shapes.push(shape(asP(T, bandXY([[6, nb + 4], [7, nb + 44]], 1.6, 1.4)), 'shadow'))
    const y = lerp(T.waist, hemY, 0.3)
    shapes.push(shape(asP(T, [[MID, y, true], [28, y, true], [36, y + 30, true], [33, y + 30, true], [26, y + 2.5, true], [MID, y + 2.5, true]]), 'shadow'))
  }
  const sl = SLEEVES[s.sleeve]
  if (sl) shapes.push(...sleeveShapes(body, sl.t, sl.fore, EASE[s.fit] * 0.8, CLOTHES_Z.topSleeve))
  return part({ id: `top.${s.id}`, name: s.name, category: 'top', z: CLOTHES_Z.top, slot: 'cloth1', shapes })
}

interface TrouserSpec { id: string; name: string; leg: 'shorts' | 'knee' | 'full'; fit: Fit; flare?: number; cargo?: boolean }
function trousers(body: CreatorBody, T: TorsoGeo, s: TrouserSpec): CreatorPart {
  const e = EASE[s.fit], fl = s.flare ?? 0, wb = lerp(T.waist, T.hipY, 0.28), mid = lerp(wb, T.hipY, 0.5)
  const hips: XY[] = [[MID, wb, true], [T.halfAt(wb) + e * 0.4, wb, true], [T.halfAt(mid) + e * 0.8, mid], [T.hipW + e, T.hipY], [T.hipW + e - 3, T.crotch], [T.hipJx, T.crotch + 12], [MID, T.crotch + 10, true]]
  const thighE = (v: number) => e + v * 2, shinE = (v: number) => e + 1 + v * (3 + fl * 10)
  const thighTo = s.leg === 'shorts' ? 0.5 : 1, shinTo = s.leg === 'knee' ? 0.3 : 0.97
  const leg = (limb: LimbId, ease: (v: number) => number, to: number, capB: boolean, shadowFrom: number | null) => [
    inArea(shape(limbOutline(body, limb, ease, 0, to, true, capB), 'base', { z: CLOTHES_Z.legs }), limb),
    ...(shadowFrom === null ? [] : limbShadow(body, limb, ease, shadowFrom, to, CLOTHES_Z.legs + 0.05).map(sh => inArea(sh, limb))),
  ]
  // (FG1) A leg that goes past the knee has one shadow through it.
  const through = s.leg !== 'shorts'
  const shapes: CreatorShape[] = [
    shape(asP(T, hips)),
    shape(torsoShadow(T, wb, T.crotch - 2, () => e * 0.7), 'shadow', { side: 'R' }),
    // The waistband's seam, and the fly (on the right of the middle only).
    shape(asP(T, rect(MID, wb + 6.4, T.halfAt(wb) + e * 0.4 - 1, wb + 7.6)), 'shadow'),
    shape(asP(T, bandXY([[3, wb + 8], [3.5, wb + 34], [0.5, wb + 40]], 1, 0.8)), 'shadow', { side: 'R' }),
    ...leg('thigh', thighE, thighTo, s.leg !== 'shorts', through ? null : 0.2),
  ]
  if (through) shapes.push(...leg('shin', shinE, shinTo, false, null), ...chainShadow(body, { limb: 'thigh', ease: thighE, from: 0.2 }, { limb: 'shin', ease: shinE, to: shinTo }, CLOTHES_Z.legs + 0.05).map(sh => inArea(sh, 'thigh')))
  if (s.cargo) {
    // A patch pocket on the outside of each thigh, with its flap.
    const half = limbHalf(body, 'thigh'), len = body.limbs.thigh.length, v = 0.55, w = half(v) + thighE(v), c = (half(0) * 0.55) / w
    const P = (du: number, dv: number, corner = false) => pt(c + du / w, v + dv / len, corner)
    shapes.push(inArea(shape([P(-9, -12, true), P(9, -12, true), P(9, 12), P(0, 15), P(-9, 12)], 'shadow', { z: CLOTHES_Z.legs + 0.1 }), 'thigh'))
    shapes.push(inArea(shape([P(-9.5, -13, true), P(9.5, -13, true), P(9.5, -6, true), P(-9.5, -6, true)], 'base', { z: CLOTHES_Z.legs + 0.1 }), 'thigh'))
  }
  return part({ id: `bottom.${s.id}`, name: s.name, category: 'bottom', z: CLOTHES_Z.bottoms, slot: 'cloth2', shapes })
}

// A skirt from a height down to its length: its right half, its shadow down the right and two folds (drawn once, where they fall).
function skirtShapes(T: TorsoGeo, from: number, len: 'mini' | 'knee' | 'midi' | 'long', flare: number): CreatorShape[] {
  const hemY = len === 'mini' ? T.crotch + 34 : len === 'knee' ? T.knee - 4 : len === 'midi' ? lerp(T.knee, T.ankle, 0.5) : T.ankle - 4
  const hipW = T.hipW + 4, hemW = T.hipW + 4 + flare * (hemY - T.hipY) * 0.32, top = T.halfAt(from) + 1.5
  return [
    shape(asP(T, [[MID, from, true], [top, from, true], [hipW, T.hipY], [lerp(hipW, hemW, 0.6), lerp(T.hipY, hemY, 0.6)], [hemW, hemY, true], [hemW * 0.5, hemY + 2.5], [MID, hemY + 2.5, true]])),
    shape(asP(T, [[top, from, true], [hipW, T.hipY], [hemW, hemY, true], [hemW * 0.68, hemY + 1.8, true], [T.hipW * 0.72, T.hipY], [T.halfAt(from) * 0.72, from, true]]), 'shadow', { side: 'R' }),
    ...[-0.3, 0.12].map(x => shape(asP(T, [[x * hemW, T.hipY + 18], [x * hemW + 4 + flare * 4, hemY + 1.5, true], [x * hemW - 3 - flare * 3, hemY + 1.8, true]]), 'shadow', { side: 'R' })),
  ]
}
interface SkirtSpec { id: string; name: string; len: 'mini' | 'knee' | 'midi' | 'long'; flare: number }
function skirt(T: TorsoGeo, s: SkirtSpec): CreatorPart {
  return part({ id: `bottom.${s.id}`, name: s.name, category: 'bottom', z: CLOTHES_Z.skirt, slot: 'cloth2', shapes: skirtShapes(T, lerp(T.waist, T.hipY, 0.2), s.len, s.flare) })
}

interface DressSpec { id: string; name: string; neck: Neck; sleeve: Sleeve; len: 'mini' | 'knee' | 'midi' | 'long'; flare: number; fit: Fit }
function dress(body: CreatorBody, T: TorsoGeo, s: DressSpec): CreatorPart {
  const e = EASE[s.fit], from = T.waist + 2
  const { base, shadow } = torsoHalf(T, s.neck, from + 6, e, s.fit === 'loose' ? 1.02 : s.fit === 'regular' ? 0.88 : 0.7)
  const shapes = [...skirtShapes(T, from, s.len, s.flare), base, shadow]
  if (s.neck === 'collar') shapes.push(...collarShapes(T, from + 4, false))
  const sl = SLEEVES[s.sleeve]
  if (sl) shapes.push(...sleeveShapes(body, sl.t, sl.fore, e * 0.8, CLOTHES_Z.dressSleeve))
  return part({ id: `dress.${s.id}`, name: s.name, category: 'dress', z: CLOTHES_Z.dress, slot: 'cloth1', shapes })
}

interface OuterSpec { id: string; name: string; len: 'crop' | 'hip' | 'thigh' | 'knee'; collar: 'lapel' | 'none' | 'stand'; sleeve: 'long' | 'elbow' }
function outer(body: CreatorBody, T: TorsoGeo, s: OuterSpec): CreatorPart {
  const { N, nb } = T, e = 7
  const hemY = s.len === 'crop' ? T.waist - 4 : s.len === 'hip' ? lerp(T.waist, T.hipY, 0.95) : s.len === 'thigh' ? T.crotch + 44 : T.knee - 6
  const { outer: edge, w, pins } = torsoEdge(T, 'crew', hemY, e, 1.06)
  // The front edge of the right panel: open at the neck, closing down the chest, a little apart below the waist.
  const gap = (y: number) => lerp(N + 3, 9, clamp((y - nb) / Math.max(1, T.bust + 20 - nb), 0, 1)) + (y > T.waist ? (y - T.waist) * 0.08 : 0)
  const front: XY[] = [[gap(hemY), hemY + 0.5, true]]
  for (const y of [T.waist + 10, T.bust + 20, lerp(nb, T.bust, 0.5)]) if (y < hemY - 6) front.push([gap(y), y])
  front.push([N + 3, nb + 2])
  const panel = [...edge, ...front]
  const shapes: CreatorShape[] = [
    shape(asP(T, panel), 'base', { pins: { ...pins, [String(panel.length - 1)]: { area: 'neck', u: (N + 3) / N, v: T.nv(nb + 2) } } }),
    shape(torsoShadow(T, T.armpit - 16, hemY, y => w(y) - T.halfAt(y)), 'shadow', { side: 'R' }),
  ]
  if (s.collar === 'lapel') shapes.push(shape(asP(T, [[gap(T.bust + 10), T.bust + 10], [N + 3, nb + 2], [N + 15, nb + 1], [gap(T.bust) + 16, T.bust - 18]]), 'shadow'))
  if (s.collar === 'stand') shapes.push(shape(asP(T, bandXY([[N + 3, nb + 2], [N + 5, nb - 7]], 4)), 'shadow'))
  const py = lerp(T.waist, hemY, 0.45)
  if (hemY > T.waist + 30) shapes.push(shape(asP(T, bandXY([[gap(py) + 12, py], [gap(py) + 34, py - 2]], 1.6, 1.8)), 'shadow'))
  shapes.push(...sleeveShapes(body, 1, s.sleeve === 'elbow' ? 0.3 : 0.93, 6, CLOTHES_Z.outerSleeve))
  return part({ id: `outer.${s.id}`, name: s.name, category: 'outer', z: CLOTHES_Z.outer, slot: 'cloth3', shapes })
}

// ---- shoes ----
// The bare foot's outline (u in the foot's half widths, v along it), and the same with the toes raised (a heel).
const FOOT: XY[] = [[-0.95, -0.1], [0.95, -0.1], [1.15, 0.42], [1.5, 0.74], [1.45, 0.97, true], [-1.05, 1, true], [-1.22, 0.74], [-1.1, 0.34]]
// Points along the smooth outline through the points (Catmull-Rom), so a shoe can be cut across where the foot's outline curves.
function dense(pts: XY[], per = 6): Array<[number, number]> {
  const out: Array<[number, number]> = [], n = pts.length
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    for (let s = 0; s < per; s += 1) {
      const t = s / per, t2 = t * t, t3 = t2 * t
      const f = (d: 0 | 1) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)
      out.push([f(0), f(1)])
    }
  }
  return out
}
interface ShoeSpec { id: string; name: string; style: 'sneaker' | 'boot' | 'flat' | 'heel' }
function shoes(body: CreatorBody, s: ShoeSpec): CreatorPart {
  const aw = body.limbs.foot.widths[0].half, len = body.limbs.foot.length
  const e = s.style === 'flat' ? 1.2 : 2.6
  // The foot made larger by the shoe, cut across above the toes (a low shoe) or not at all (a boot).
  const big = dense(FOOT.map(([u, v, c]) => [u * (1 + e / aw), v + (v > 0.5 ? e * 0.6 : -e * 0.3) / len, c] as XY))
  const cut = s.style === 'flat' || s.style === 'heel' ? 0.42 : s.style === 'sneaker' ? 0.18 : -0.2
  const shoe: P[] = big.filter(([, v]) => v >= cut - 2 / len).map(([u, v]) => pt(u, Math.max(v, cut)))
  const shapes: CreatorShape[] = [shape(shoe), shape(clipU(shoe, 0.45, 1), 'shadow', { side: 'R' }), shape(clipU(shoe, -0.45, -1), 'shadow', { side: 'L' })]
  if (s.style !== 'heel') shapes.push(shape(big.filter(([, v]) => v > 25 / len).map(([u, v]) => pt(u, Math.max(v, 26 / len))), s.style === 'sneaker' ? 'base' : 'shadow', s.style === 'sneaker' ? { slot: 'white' } : {}))
  if (s.style === 'boot') {
    const shaft = () => 3.5
    shapes.push(inArea(shape(limbOutline(body, 'shin', shaft, 0.5, 1, false, true), 'base', { z: CLOTHES_Z.boots }), 'shin'))
    shapes.push(...limbShadow(body, 'shin', shaft, 0.5, 1, CLOTHES_Z.boots + 0.05).map(sh => inArea(sh, 'shin')))
  }
  return part({ id: `shoes.${s.id}`, name: s.name, category: 'shoes', area: 'foot', z: CLOTHES_Z.shoes, slot: 'cloth3', shapes })
}

// ---- accessories ----
function belt(T: TorsoGeo): CreatorPart {
  const y = lerp(T.waist, T.hipY, 0.28), w = T.halfAt(y) + EASE.regular * 0.4 + 1
  return part({
    id: 'accessory.belt', name: 'Belt', category: 'accessory', paired: false, z: CLOTHES_Z.belt, slot: 'cloth3',
    shapes: [
      shape(asP(T, rect(-w, y - 1, w, y + 7))), shape(asP(T, rect(w * 0.7, y - 1, w, y + 7)), 'shadow'),
      shape(asP(T, rect(-4, y - 2.5, 6, y + 8.5)), 'base', { slot: 'metal' }), shape(asP(T, rect(-1.5, y + 0.5, 3.5, y + 5.5))),
    ],
  })
}

function bag(T: TorsoGeo): CreatorPart {
  const a: [number, number] = [-T.S + 34, T.sy - 1], z: [number, number] = [T.hipW - 2, T.hipY - 8]
  const bx = T.hipW + 2, by = T.hipY + 6
  return part({
    id: 'accessory.bag', name: 'Shoulder bag', category: 'accessory', paired: false, z: CLOTHES_Z.bag, slot: 'cloth3',
    shapes: [
      shape(asP(T, bandXY(sampleXY(t => [lerp(a[0], z[0], t), lerp(a[1], z[1], t) + Math.sin(t * Math.PI) * 6], 8), 6))),
      shape(asP(T, [[bx - 22, by - 16, true], [bx + 22, by - 16, true], [bx + 24, by + 18], [bx, by + 21], [bx - 24, by + 18]])),
      shape(asP(T, [[bx + 8, by - 16, true], [bx + 22, by - 16, true], [bx + 24, by + 18], [bx + 12, by + 20]]), 'shadow'),
      shape(asP(T, [[bx - 23, by - 17, true], [bx + 23, by - 17, true], [bx + 22, by + 2], [bx, by + 5], [bx - 22, by + 2]]), 'shadow'),
      shape(asP(T, [[bx - 22, by - 18, true], [bx + 22, by - 18, true], [bx + 21, by - 1], [bx, by + 2], [bx - 21, by - 1]])),
      shape(asP(T, rect(bx - 3, by - 4, bx + 3, by + 4)), 'base', { slot: 'metal' }),
    ],
  })
}

function scarf(T: TorsoGeo): CreatorPart {
  const { N, nb } = T, under = T.ribs - 8
  const neck = (list: XY[]) => list.map(([x, y, c]) => T.np(x, y, !!c))
  return part({
    id: 'accessory.scarf', name: 'Scarf', category: 'accessory', paired: false, area: 'neck', z: CLOTHES_Z.scarf, slot: 'accent',
    shapes: [
      shape(neck([[-N - 7, nb - 10, true], [N + 7, nb - 10, true], [N + 10, nb + 5], [0, nb + 9], [-N - 10, nb + 5]])),
      inArea(shape(asP(T, [[-4, nb + 2], [-18, nb + 4], [-22, under + 10, true], [-6, under + 12, true]])), 'torso'),
      inArea(shape(asP(T, [[-10, nb + 6], [-4, nb + 2], [-6, under + 12], [-11, under + 11.5]]), 'shadow'), 'torso'),
      shape(neck(bandXY(sampleXY(u => [lerp(-N - 8, N + 8, u), nb - 1 + Math.sin(u * Math.PI) * 5], 10), 1.5)), 'shadow'),
      shape(neck([[N - 2, nb - 10, true], [N + 7, nb - 10, true], [N + 10, nb + 5], [N - 1, nb + 7]]), 'shadow'),
    ],
  })
}

// Glasses: a frame round each eye (an outline round and back inside, so the eye shows through), the arms to the ears and the bridge, on the portrait builder's adult face.
function glasses(body: CreatorBody, id: string, name: string, square: boolean): CreatorPart {
  const g = BASE_RIG
  const hp = (x: number, y: number, corner = false) => pt((x - 100) / body.head.half, (y - body.head.top) / (body.head.chin - body.head.top), corner)
  const ew = g.eyeHW * 1.45, eh = g.eyeHW * 1.02, t = 1.5, n = square ? 4 : 2
  const ring = (cx: number, cy: number) => {
    const at = (a: number, rx: number, ry: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a); return [cx + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * rx, cy + Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * ry] }
    const out: P[] = []
    for (let j = 0; j <= 28; j += 1) { const [x, y] = at((2 * Math.PI * j) / 28, ew, eh); out.push(hp(x, y, j === 0 || j === 28)) }
    for (let j = 0; j <= 28; j += 1) { const [x, y] = at((-2 * Math.PI * j) / 28, ew - t, eh - t); out.push(hp(x, y, j === 0 || j === 28)) }
    return out
  }
  const shapes: CreatorShape[] = []
  for (const k of [1, -1]) {
    shapes.push(shape(ring(100 + k * g.eyeCX, g.eyeY + 0.5)))
    shapes.push(shape(bandXY([[100 + k * (g.eyeCX + ew - 0.5), g.eyeY - 1.5], [100 + k * (g.cheek + 1), g.eyeY - 0.5]], 1.4, 1.2).map(([x, y]) => hp(x, y))))
  }
  shapes.push(shape(bandXY(sampleXY(u => [lerp(100 - g.eyeCX + ew - 1, 100 + g.eyeCX - ew + 1, u), g.eyeY - 1 - Math.sin(u * Math.PI) * 2.2], 6), 1.5).map(([x, y]) => hp(x, y))))
  return part({ id: `accessory.${id}`, name, category: 'accessory', paired: false, area: 'head', z: CLOTHES_Z.glasses, slot: 'metal', shapes })
}

// ---- the starter clothes ----
export const TOPS: TopSpec[] = [
  { id: 'tee', name: 'T-shirt', neck: 'crew', sleeve: 'short', hem: 'hip', fit: 'regular' },
  { id: 'vtee', name: 'V-neck T-shirt', neck: 'v', sleeve: 'short', hem: 'hip', fit: 'regular' },
  { id: 'tank', name: 'Tank top', neck: 'tank', sleeve: 'none', hem: 'hip', fit: 'tight' },
  { id: 'longsleeve', name: 'Long-sleeved top', neck: 'crew', sleeve: 'long', hem: 'hip', fit: 'regular' },
  { id: 'turtleneck', name: 'Turtleneck', neck: 'turtle', sleeve: 'long', hem: 'hip', fit: 'tight' },
  { id: 'shirt', name: 'Shirt', neck: 'collar', sleeve: 'long', hem: 'hip', fit: 'regular' },
  { id: 'shortshirt', name: 'Short-sleeved shirt', neck: 'collar', sleeve: 'short', hem: 'hip', fit: 'regular' },
  { id: 'crop', name: 'Crop top', neck: 'scoop', sleeve: 'cap', hem: 'crop', fit: 'tight' },
  { id: 'scoop', name: 'Scoop-neck top', neck: 'scoop', sleeve: 'short', hem: 'waist', fit: 'tight' },
  { id: 'boat', name: 'Boat-neck top', neck: 'boat', sleeve: 'elbow', hem: 'hip', fit: 'regular' },
  { id: 'tunic', name: 'Tunic', neck: 'boat', sleeve: 'elbow', hem: 'tunic', fit: 'loose' },
  { id: 'hoodie', name: 'Hoodie', neck: 'crew', sleeve: 'long', hem: 'hip', fit: 'loose', hood: true },
]
export const TROUSERS: TrouserSpec[] = [
  { id: 'trousers', name: 'Trousers', leg: 'full', fit: 'regular' },
  { id: 'slim', name: 'Slim trousers', leg: 'full', fit: 'tight' },
  { id: 'wide', name: 'Wide trousers', leg: 'full', fit: 'loose', flare: 0.6 },
  { id: 'cargo', name: 'Cargo trousers', leg: 'full', fit: 'regular', cargo: true },
  { id: 'cropped', name: 'Cropped trousers', leg: 'knee', fit: 'regular' },
  { id: 'shorts', name: 'Shorts', leg: 'shorts', fit: 'regular' },
]
export const SKIRTS: SkirtSpec[] = [
  { id: 'miniskirt', name: 'Mini skirt', len: 'mini', flare: 0.3 },
  { id: 'kneeskirt', name: 'Knee-length skirt', len: 'knee', flare: 0.4 },
  { id: 'midiskirt', name: 'Midi skirt', len: 'midi', flare: 0.5 },
  { id: 'longskirt', name: 'Long skirt', len: 'long', flare: 0.45 },
]
export const DRESSES: DressSpec[] = [
  { id: 'sundress', name: 'Sundress', neck: 'tank', sleeve: 'none', len: 'knee', flare: 0.55, fit: 'tight' },
  { id: 'shift', name: 'Shift dress', neck: 'crew', sleeve: 'short', len: 'knee', flare: 0.25, fit: 'regular' },
  { id: 'vneck', name: 'V-neck dress', neck: 'v', sleeve: 'elbow', len: 'midi', flare: 0.5, fit: 'tight' },
  { id: 'gown', name: 'Long gown', neck: 'boat', sleeve: 'none', len: 'long', flare: 0.6, fit: 'tight' },
  { id: 'shirtdress', name: 'Shirt dress', neck: 'collar', sleeve: 'short', len: 'knee', flare: 0.4, fit: 'regular' },
  { id: 'mini', name: 'Mini dress', neck: 'scoop', sleeve: 'cap', len: 'mini', flare: 0.35, fit: 'tight' },
]
export const OUTERS: OuterSpec[] = [
  { id: 'cropped', name: 'Cropped jacket', len: 'crop', collar: 'stand', sleeve: 'long' },
  { id: 'blazer', name: 'Blazer', len: 'hip', collar: 'lapel', sleeve: 'long' },
  { id: 'jacket', name: 'Jacket', len: 'hip', collar: 'none', sleeve: 'long' },
  { id: 'summer', name: 'Short-sleeved jacket', len: 'hip', collar: 'lapel', sleeve: 'elbow' },
  { id: 'coat', name: 'Thigh-length coat', len: 'thigh', collar: 'stand', sleeve: 'long' },
  { id: 'longcoat', name: 'Long coat', len: 'knee', collar: 'lapel', sleeve: 'long' },
]
export const SHOES: ShoeSpec[] = [
  { id: 'sneakers', name: 'Sneakers', style: 'sneaker' }, { id: 'boots', name: 'Boots', style: 'boot' }, { id: 'flats', name: 'Flats', style: 'flat' }, { id: 'heels', name: 'Heels', style: 'heel' },
]

export function clothesParts(body: CreatorBody): CreatorPart[] {
  const T = torsoGeo(body)
  return [
    ...TOPS.map(s => top(body, T, s)),
    ...TROUSERS.map(s => trousers(body, T, s)),
    ...SKIRTS.map(s => skirt(T, s)),
    ...DRESSES.map(s => dress(body, T, s)),
    ...OUTERS.map(s => outer(body, T, s)),
    ...SHOES.map(s => shoes(body, s)),
    belt(T), scarf(T), bag(T),
    glasses(body, 'roundglasses', 'Round glasses', false), glasses(body, 'squareglasses', 'Square glasses', true),
  ]
}
