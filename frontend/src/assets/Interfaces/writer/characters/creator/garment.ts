import type { CreatorBody, CreatorCloth, CreatorPart, CreatorPin, CreatorPoint, CreatorShape } from '../../../../../api/types'
import { clamp, lerp } from './geometry'
import { limbHalf, pt, round, shape, type LimbId, type TorsoGeo } from './starterGeo'

// A garment made from what it covers (FG4). A top, trousers, a skirt, a dress and a jacket are each a few points of shapes that hug (cloth.ts): the neck, the
// shoulder, the armpit, the hem; a sleeve's and a trouser leg's two ends. The line between two points runs along the body with the garment's room, so the same
// garment fits every body and follows every pose; its shadow is made (`shaded`), and a loose one hangs from the bust or the hips. Folds are drawn only where
// drapery has them: pulled from the armpit and the crotch, hanging in a few long folds to a hem that dips between them, and one break on the shoe. How many
// and how broad they are is the cloth's weight. The starter set's clothes are made with these (starterClothes.ts), and the admin's editor starts a new garment
// from them.

type P = CreatorPoint
export type XY = [number, number] | [number, number, boolean]
export type Fit = 'tight' | 'regular' | 'loose'
export type Sleeve = 'none' | 'cap' | 'short' | 'elbow' | 'long'
export type Length = 'mini' | 'knee' | 'midi' | 'long'

// How much wider than the body a garment of each fit is (the figure's units), and how far it hangs from the widest place above it rather than following the body in.
export const EASE: Record<Fit, number> = { tight: 1.2, regular: 3.5, loose: 8 }
export const HANG: Record<Fit, number> = { tight: 0, regular: 0.35, loose: 0.9 }
// Necklines: how far the opening stands off the neck, and how deep it goes down the middle (a V's point a corner).
export const NECKS = {
  crew: { open: 3, depth: 7, corner: false }, v: { open: 5, depth: 27, corner: true }, scoop: { open: 10, depth: 21, corner: false }, boat: { open: 22, depth: 6, corner: false },
  tank: { open: 13, depth: 22, corner: false }, turtle: { open: 2, depth: 4, corner: false }, collar: { open: 4, depth: 10, corner: true },
}
export type Neck = keyof typeof NECKS
// Layers: shoes over the feet (3), trouser legs over the shoes, boots over the trousers; on the torso (10) the hips of trousers, a skirt, a dress, a top, a belt, a jacket, a
// bag and a scarf, each over the one before; sleeves over the arms and their shadows (12, 12.5), under the hands (14); glasses over the face, under the hair in front (30).
export const CLOTHES_Z = { shoes: 4, legs: 4.5, boots: 5, bottoms: 10.3, skirt: 10.35, dress: 10.5, top: 10.6, belt: 10.8, outer: 11, bag: 11.2, scarf: 11.4, topSleeve: 12.6, dressSleeve: 12.7, outerSleeve: 12.9, glasses: 28 }
// Just past the middle: where a garment's right half ends, so the mirrored halves overlap and no seam shows.
export const MID = -0.6

// By the cloth's weight (thin, medium, heavy): how far a hanging hem dips, how broad a hanging fold is at the hem, and how broad a break on the shoe is.
const WEIGHT: Record<CreatorCloth, number> = { thin: 0, medium: 1, heavy: 2 }
const DIP = [1.7, 1.3, 0.9], FOLD = [1.3, 1.9, 2.8], BREAK = [0.7, 0.9, 1.2]
// The hanging folds: for each, the side it is on, where across the hem it ends (a share of the hem's half width), how much of the way down it runs, and how
// late it starts. Thin cloth has more and narrower ones; heavy cloth one a side. (They end where the hem dips.)
const FOLDS: Array<Array<[1 | -1, number, number, number]>> = [
  [[1, 0.8, 1, 0], [1, 0.58, 0.5, 0.4], [1, 0.36, 0.78, 0.15], [-1, 0.16, 0.6, 0.3], [-1, 0.36, 0.9, 0.05], [-1, 0.58, 0.7, 0.2], [-1, 0.8, 0.5, 0.4]],
  [[1, 0.8, 1, 0], [1, 0.36, 0.62, 0.3], [-1, 0.36, 0.95, 0.05], [-1, 0.8, 0.7, 0.2]],
  [[1, 0.8, 1, 0.1], [-1, 0.36, 0.8, 0.2]],
]

export const asP = (T: TorsoGeo, list: XY[]): P[] => list.map(([x, y, c]) => T.tp(x, y, !!c))
// A shape in another area than its part's.
export const inArea = (s: CreatorShape, area: CreatorShape['area']): CreatorShape => ({ ...s, area })
// A rectangle from (x0, y0) to (x1, y1), its corners sharp.
export const rect = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0, true], [x1, y0, true], [x1, y1, true], [x0, y1, true]]
// A band along a curve (figure units), `w0` wide at its start and `w1` at its end, as the points of its outline.
export function bandXY(curve: Array<[number, number]>, w0: number, w1 = w0): XY[] {
  const n = curve.length, top: XY[] = [], bot: XY[] = []
  for (let i = 0; i < n; i += 1) {
    const a = curve[Math.max(0, i - 1)], b = curve[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
    const w = lerp(w0, w1, n > 1 ? i / (n - 1) : 0) / 2, nx = (-dy / len) * w, ny = (dx / len) * w
    top.push([curve[i][0] + nx, curve[i][1] + ny]); bot.push([curve[i][0] - nx, curve[i][1] - ny])
  }
  return [...top, ...bot.reverse()]
}
export const sampleXY = (f: (t: number) => [number, number], n: number) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
// A fold: a thin lens from `a` round by `b` to `c` (figure units), `w` wide at its middle. Four points.
export function foldXY(a: [number, number], b: [number, number], c: [number, number], w: number): XY[] {
  const dx = c[0] - a[0], dy = c[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = (-dy / len) * w, ny = (dx / len) * w
  return [[a[0], a[1], true], [b[0] + nx, b[1] + ny], [c[0], c[1], true], [b[0] - nx, b[1] - ny]]
}

type Part = Omit<CreatorPart, 'area' | 'paired'> & { area?: CreatorPart['area']; paired?: boolean }
export const part = (p: Part): CreatorPart => ({ area: 'torso', paired: true, ...p })

// What a garment's shapes on the torso share: that they hug, how far they hang and from where.
interface Hangs { hang: number; hangFrom?: 'hips'; flare?: number }
const hugs = (h: Hangs): Partial<CreatorShape> => ({ hug: true, ...(h.hang > 0 ? { hang: h.hang } : {}), ...(h.hangFrom ? { hangFrom: h.hangFrom } : {}), ...(h.flare ? { flare: round(h.flare) } : {}) })
// How far a skirt of a flare stands out for each unit it falls below the hips.
const FLARE = 0.32

// ---- the torso of a top, a dress or a jacket ----
// The right half's outer edge: from the opening at the neck along the shoulder to the armpit, then one line down the side to the hem's corner (the body's own
// side with the garment's room: no point is needed where the body's width changes). The points at the neck follow the neck, so the shoulders' slider never
// moves the neckline off it.
export function torsoEdge(T: TorsoGeo, neck: Neck, hemY: number, e: number) {
  const nk = NECKS[neck], { N, S, nb, sy } = T, ox = nk.open
  const side = (y: number) => T.halfAt(y) + e
  const outer: XY[] = neck === 'tank'
    ? [[N + ox, nb - 3, true], [N + ox + 9, nb - 1, true], [T.halfAt(T.bust) - 2, T.armpit - 12], [side(T.armpit + 6) - 1, T.armpit + 6, true]]
    : [[N + ox, nb - 3.5, true], [N + ox + (S - N - ox) * 0.45, nb + 1.5], [S - 12, sy - 3 - e * 0.35], [S - 5 + e * 0.6, sy + 10], [side(T.armpit), T.armpit]]
  outer.push([side(hemY) + 0.5, hemY, true])
  const pins: Record<string, CreatorPin> = { 0: { area: 'neck', u: (N + ox) / N, v: T.nv(nb - (neck === 'tank' ? 3 : 3.5)) } }
  if (neck === 'tank') pins[1] = { area: 'neck', u: (N + ox + 9) / N, v: T.nv(nb - 1) }
  return { outer, pins, hemW: side(hemY) + 0.5 }
}
// The hem from its corner in to the middle: one point between them, or (cloth that hangs free) dips either side of where the folds end.
export function hemXY(hemW: number, hemY: number, dips: boolean, cloth: CreatorCloth, drop = 1.5): XY[] {
  if (!dips) return [[hemW * 0.5, hemY + drop]]
  const d = DIP[WEIGHT[cloth]]
  const all: XY[] = [[hemW * 0.8, hemY + 1.2 + d], [hemW * 0.58, hemY + 1.2 - d * 0.6], [hemW * 0.36, hemY + 1.2 + d * 1.2], [hemW * 0.16, hemY + 1.2 - d * 0.4]]
  return cloth === 'heavy' ? [all[0], all[2]] : all
}
// The folds of cloth that hangs free, from `fromY` (no higher than where it comes off the body: `drape`) down to the hem: a long wedge each, in the shadow tone.
export function hangingFolds(T: TorsoGeo, fromY: number, hemY: number, hemW: number, cloth: CreatorCloth, h: Hangs): CreatorShape[] {
  const i = WEIGHT[cloth], w = FOLD[i], by = hemY + 1.2 + DIP[i]
  return FOLDS[i].map(([k, share, long, late]) => {
    const top = lerp(fromY, hemY, 1 - long + late * 0.2), bx = hemW * share, ax = Math.min(T.halfAt(top) * share * 0.92, bx)
    const wedge: XY[] = [[ax, top], [lerp(ax, bx - w, 0.6), lerp(top, by, 0.6)], [bx - w, by, true], [bx + w, by, true], [lerp(ax, bx + w, 0.6) + 0.4, lerp(top, by, 0.6)]]
    return shape(asP(T, wedge), 'shadow', { ...hugs(h), drape: true, side: k === 1 ? 'R' : 'L', name: 'Hanging fold' })
  })
}
// Whether a garment hangs free enough, and far enough, to fold and to dip at the hem.
const drapes = (h: Hangs, fromY: number, hemY: number) => h.hang >= 0.6 && hemY - fromY > 30

// The right half of a top's, a dress's bodice's torso: the edge, the hem to the middle, up the middle to the neckline, along it to the opening. Its folds: where
// it hangs free, the long ones; and with sleeves, the pull from the armpit (longer ones under a lifted arm).
export function torsoHalf(T: TorsoGeo, neck: Neck, hemY: number, e: number, h: Hangs, cloth: CreatorCloth, sleeved: boolean): CreatorShape[] {
  const nk = NECKS[neck], { N, nb } = T, ox = nk.open, d = nk.depth
  const { outer, pins, hemW } = torsoEdge(T, neck, hemY, e)
  const free = drapes(h, T.bust, hemY)
  const neckline: XY[] = nk.corner ? [[MID, nb + d, true]] : [[MID, nb + d, true], [(N + ox) * 0.22, nb + d * 0.985], [(N + ox) * 0.62, nb + d * 0.72]]
  const half: XY[] = [...outer, ...hemXY(hemW, hemY, free, cloth), [MID, hemY + (free ? 2.5 : 1.5), true], ...neckline]
  const out: CreatorShape[] = [shape(asP(T, half), 'base', { pins, ...hugs(h), shaded: true })]
  if (free) out.push(...hangingFolds(T, T.bust, hemY, hemW, cloth, h))
  if (sleeved) out.push(...armpitPulls(T, e, Math.min(hemY, T.hipY), !(free && cloth === 'heavy')))
  return out
}
// Cloth pulled from the armpit: a short fold running to it while the arm hangs (not on heavy cloth that hangs free), and two long ones down the side under
// a lifted arm.
export function armpitPulls(T: TorsoGeo, e: number, hemY: number, short: boolean): CreatorShape[] {
  const px = T.halfAt(T.armpit) + e, py = T.armpit + 3, C = T.halfAt(T.armpit), H = hemY - py
  const out: CreatorShape[] = []
  if (short) out.push(shape(asP(T, foldXY([px - 1.5, py + 3], [px - C * 0.16, py + 9], [px - C * 0.36, py + 13], 0.8)), 'shadow', { when: { joint: 'shoulder', to: 45 }, name: 'Pull from the armpit' }))
  out.push(shape(asP(T, foldXY([px - 1.5, py + 2], [px - C * 0.22, py + H * 0.3], [px - C * 0.5, py + H * 0.62], 1.3)), 'shadow', { when: { joint: 'shoulder', from: 45 }, name: 'Pull under a lifted arm' }))
  out.push(shape(asP(T, foldXY([px - 0.5, py + 12], [px - C * 0.1, py + H * 0.42], [px - C * 0.24, py + H * 0.8], 1.1)), 'shadow', { when: { joint: 'shoulder', from: 45 }, name: 'Pull under a lifted arm' }))
  return out
}

// ---- sleeves and legs: one piece through the joint ----
// A piece down a limb from the top of `a` to `to` along it, or on down `b` to `to` along that: its two top corners with a round cap between them, and its two
// ends. Four points and the cap's two. `ease`: its room at the top and at the end (units), in a line between. The far ends are pinned to the segment they are on.
export function limbPiece(body: CreatorBody, a: LimbId, b: LimbId | null, to: number, ease: [number, number], z: number): CreatorShape {
  const halfA = limbHalf(body, a), lenA = body.limbs[a].length
  const uTop = (halfA(0) + ease[0]) / halfA(0), cap = (0.87 * (halfA(0) + ease[0])) / lenA
  const points: P[] = [pt(uTop, 0), pt(uTop * 0.5, -cap), pt(-uTop * 0.5, -cap), pt(-uTop, 0)]
  const pins: Record<string, CreatorPin> = {}
  if (b) {
    const half = limbHalf(body, b)(to), u = (half + ease[1]) / half, v = 1 + (to * body.limbs[b].length) / lenA
    points.push(pt(-u, v, true), pt(u, v, true))
    pins[4] = { area: b, u: round(-u), v: round(to) }
    pins[5] = { area: b, u: round(u), v: round(to) }
  } else {
    const u = (halfA(to) + ease[1]) / halfA(to)
    points.push(pt(-u, to, true), pt(u, to, true))
  }
  return inArea(shape(points, 'base', { z, hug: true, shaded: true, ...(b ? { pins } : {}) }), a)
}
export const SLEEVES: Record<Sleeve, { t: number; fore: number } | null> = { none: null, cap: { t: 0.22, fore: 0 }, short: { t: 0.46, fore: 0 }, elbow: { t: 1, fore: 0.12 }, long: { t: 1, fore: 0.95 } }
// A sleeve down the upper arm to `t` (1 the elbow) and on down the forearm to `fore`, `e` wider than the arm at its end and closer at the shoulder.
export function sleeve(body: CreatorBody, t: number, fore: number, e: number, z: number): CreatorShape {
  return fore > 0 ? limbPiece(body, 'upperArm', 'foreArm', fore, [e * 0.45, e + fore * 1.5], z) : limbPiece(body, 'upperArm', null, t, [e * 0.45, e * (0.45 + 0.55 * Math.min(1, t * 5))], z)
}

// ---- the garments ----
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

export interface TopSpec { id: string; name: string; neck: Neck; sleeve: Sleeve; hem: 'crop' | 'waist' | 'hip' | 'tunic'; fit: Fit; hood?: boolean; cloth?: CreatorCloth }
export function top(body: CreatorBody, T: TorsoGeo, s: TopSpec): CreatorPart {
  const e = EASE[s.fit], { N, nb } = T, cloth = s.cloth ?? 'medium'
  const hemY = s.hem === 'crop' ? T.ribs + 6 : s.hem === 'waist' ? T.waist + 10 : s.hem === 'hip' ? lerp(T.waist, T.hipY, 0.85) : T.crotch + 26
  const sl = SLEEVES[s.sleeve]
  const shapes: CreatorShape[] = []
  // A turtleneck's collar up the neck (behind the torso's neckline, over the neck), with its shadow at the top and a fold.
  if (s.neck === 'turtle') shapes.push(inArea(shape([T.np(MID, T.chin + 1, true), T.np(N + 3, T.chin + 1, true), T.np(N + 3.5, nb + 4), T.np(MID, nb + 4, true)]), 'neck'))
  shapes.push(...torsoHalf(T, s.neck, hemY, e, { hang: HANG[s.fit] }, cloth, !!sl))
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
  if (sl) shapes.push(sleeve(body, sl.t, sl.fore, e * 0.8, CLOTHES_Z.topSleeve))
  return part({ id: `top.${s.id}`, name: s.name, category: 'top', z: CLOTHES_Z.top, slot: 'cloth1', cloth, shapes })
}

export interface TrouserSpec { id: string; name: string; leg: 'shorts' | 'knee' | 'full'; fit: Fit; flare?: number; cargo?: boolean; cloth?: CreatorCloth }
export function trousers(body: CreatorBody, T: TorsoGeo, s: TrouserSpec): CreatorPart {
  const e = EASE[s.fit], fl = s.flare ?? 0, wb = lerp(T.waist, T.hipY, 0.28), cloth = s.cloth ?? 'medium'
  // The seat: from the waistband over the hips to the crotch, one line down its side.
  const hips: XY[] = [[MID, wb, true], [T.halfAt(wb) + e * 0.4, wb, true], [T.hipW + e, T.hipY], [T.hipW + e - 3, T.crotch], [T.hipJx, T.crotch + 12], [MID, T.crotch + 10, true]]
  const thighE = (v: number) => e + v * 2, shinE = (v: number) => e + 1 + v * (3 + fl * 10)
  const leg = s.leg === 'shorts' ? limbPiece(body, 'thigh', null, 0.5, [thighE(0), thighE(0.5)], CLOTHES_Z.legs)
    : limbPiece(body, 'thigh', 'shin', s.leg === 'knee' ? 0.3 : 0.97, [thighE(0), shinE(s.leg === 'knee' ? 0.3 : 0.97)], CLOTHES_Z.legs)
  const j = T.hipJx
  const shapes: CreatorShape[] = [
    shape(asP(T, hips), 'base', { hug: true, shaded: true }),
    // The waistband's seam, and the fly (on the right of the middle only).
    shape(asP(T, rect(MID, wb + 6.4, T.halfAt(wb) + e * 0.4 - 1, wb + 7.6)), 'shadow'),
    shape(asP(T, bandXY([[3, wb + 8], [3.5, wb + 34], [0.5, wb + 40]], 1, 0.8)), 'shadow', { side: 'R' }),
    // Cloth pulled from the crotch: two short folds running out from it toward each hip.
    shape(asP(T, foldXY([5, T.crotch + 4], [j * 0.6, T.crotch - 5], [j * 1.15, T.crotch - 11], 0.9)), 'shadow', { name: 'Pull from the crotch' }),
    shape(asP(T, foldXY([7, T.crotch + 9], [j * 0.7, T.crotch + 6], [j * 1.2, T.crotch + 1], 0.7)), 'shadow', { name: 'Pull from the crotch' }),
    leg,
  ]
  if (s.leg === 'full') {
    // Long trousers break on the shoe: one dent a little above the hem.
    const a = 0.9, half = limbHalf(body, 'shin')(a), w = (half + shinE(a)) / half, len = body.limbs.shin.length, by = BREAK[WEIGHT[cloth]] / len
    shapes.push(inArea(shape([pt(-w * 0.9, a - 0.03, true), pt(-w * 0.2, a + 0.01 - by), pt(w * 0.5, a - 0.02, true), pt(-w * 0.2, a + 0.01 + by)], 'shadow', { z: CLOTHES_Z.legs + 0.1, name: 'Break on the shoe' }), 'shin'))
  }
  if (s.cargo) {
    // A patch pocket on the outside of each thigh, with its flap.
    const half = limbHalf(body, 'thigh'), len = body.limbs.thigh.length, v = 0.55, w = half(v) + thighE(v), c = (half(0) * 0.55) / w
    const at = (du: number, dv: number, corner = false) => pt(c + du / w, v + dv / len, corner)
    shapes.push(inArea(shape([at(-9, -12, true), at(9, -12, true), at(9, 12), at(0, 15), at(-9, 12)], 'shadow', { z: CLOTHES_Z.legs + 0.1 }), 'thigh'))
    shapes.push(inArea(shape([at(-9.5, -13, true), at(9.5, -13, true), at(9.5, -6, true), at(-9.5, -6, true)], 'base', { z: CLOTHES_Z.legs + 0.1 }), 'thigh'))
  }
  return part({ id: `bottom.${s.id}`, name: s.name, category: 'bottom', z: CLOTHES_Z.bottoms, slot: 'cloth2', cloth, shapes })
}

// A skirt from a height down to its length: its right half, hanging from the hips (and resting on the legs where they are wider), with its folds.
const skirtHem = (T: TorsoGeo, len: Length) => (len === 'mini' ? T.crotch + 34 : len === 'knee' ? T.knee - 4 : len === 'midi' ? lerp(T.knee, T.ankle, 0.5) : T.ankle - 4)
export function skirtShapes(T: TorsoGeo, from: number, len: Length, flare: number, cloth: CreatorCloth): CreatorShape[] {
  const hemY = skirtHem(T, len)
  const h: Hangs = { hang: 1, hangFrom: 'hips', flare: flare * FLARE }
  const top = T.halfAt(from) + 1.5, hemW = T.halfAt(hemY) + 4
  const free = flare >= 0.35 && hemY - T.hipY > 30
  const half: XY[] = [[MID, from, true], [top, from, true], [hemW, hemY, true], ...hemXY(hemW, hemY, free, cloth, 2.5), [MID, hemY + 2.5, true]]
  return [shape(asP(T, half), 'base', { ...hugs(h), shaded: true }), ...(free ? hangingFolds(T, T.hipY, hemY, hemW, cloth, h) : [])]
}
export interface SkirtSpec { id: string; name: string; len: Length; flare: number; cloth?: CreatorCloth }
export function skirt(T: TorsoGeo, s: SkirtSpec): CreatorPart {
  const cloth = s.cloth ?? 'medium'
  return part({ id: `bottom.${s.id}`, name: s.name, category: 'bottom', z: CLOTHES_Z.skirt, slot: 'cloth2', cloth, shapes: skirtShapes(T, lerp(T.waist, T.hipY, 0.2), s.len, s.flare, cloth) })
}

export interface DressSpec { id: string; name: string; neck: Neck; sleeve: Sleeve; len: Length; flare: number; fit: Fit; cloth?: CreatorCloth }
// A dress is one piece: close over the chest and the waist to the hips (a point there keeps it so), then hanging from the hips to its hem as a skirt does.
export function dress(body: CreatorBody, T: TorsoGeo, s: DressSpec): CreatorPart {
  const e = EASE[s.fit], from = T.waist + 2, cloth = s.cloth ?? 'medium', h: Hangs = { hang: 1, hangFrom: 'hips', flare: s.flare * FLARE }
  const sl = SLEEVES[s.sleeve], nk = NECKS[s.neck], { N, nb } = T, ox = nk.open, d = nk.depth
  const hemY = skirtHem(T, s.len)
  const { outer: edge, pins } = torsoEdge(T, s.neck, hemY, e)
  const room = Math.max(e, 3) + 1, hemW = T.halfAt(hemY) + room + 0.5
  const free = s.flare >= 0.35 && hemY - T.hipY > 30
  const neckline: XY[] = nk.corner ? [[MID, nb + d, true]] : [[MID, nb + d, true], [(N + ox) * 0.22, nb + d * 0.985], [(N + ox) * 0.62, nb + d * 0.72]]
  const half: XY[] = [...edge.slice(0, -1), [T.hipW + room, T.hipY], [hemW, hemY, true], ...hemXY(hemW, hemY, free, cloth, 2.5), [MID, hemY + 2.5, true], ...neckline]
  const shapes: CreatorShape[] = [shape(asP(T, half), 'base', { pins, ...hugs(h), shaded: true })]
  if (free) shapes.push(...hangingFolds(T, T.hipY, hemY, hemW, cloth, h))
  if (sl) shapes.push(...armpitPulls(T, e, T.hipY, true))
  if (s.neck === 'collar') shapes.push(...collarShapes(T, from + 4, false))
  if (sl) shapes.push(sleeve(body, sl.t, sl.fore, e * 0.8, CLOTHES_Z.dressSleeve))
  return part({ id: `dress.${s.id}`, name: s.name, category: 'dress', z: CLOTHES_Z.dress, slot: 'cloth1', cloth, shapes })
}

export interface OuterSpec { id: string; name: string; len: 'crop' | 'hip' | 'thigh' | 'knee'; collar: 'lapel' | 'none' | 'stand'; sleeve: 'long' | 'elbow'; cloth?: CreatorCloth }
export function outer(body: CreatorBody, T: TorsoGeo, s: OuterSpec): CreatorPart {
  const { N, nb } = T, e = 7, cloth = s.cloth ?? 'heavy', h: Hangs = { hang: 0.85 }
  const hemY = s.len === 'crop' ? T.waist - 4 : s.len === 'hip' ? lerp(T.waist, T.hipY, 0.95) : s.len === 'thigh' ? T.crotch + 44 : T.knee - 6
  const { outer: edge, pins, hemW } = torsoEdge(T, 'crew', hemY, e)
  const free = drapes(h, T.bust, hemY)
  // The front edge of the right panel: open at the neck, closing down the chest, a little apart below the waist.
  const gap = (y: number) => lerp(N + 3, 9, clamp((y - nb) / Math.max(1, T.bust + 20 - nb), 0, 1)) + (y > T.waist ? (y - T.waist) * 0.08 : 0)
  const front: XY[] = [[gap(hemY), hemY + (free ? 2.5 : 0.5), true]]
  for (const y of [T.waist + 10, T.bust + 20]) if (y < hemY - 6) front.push([gap(y), y])
  front.push([N + 3, nb + 2])
  const panel = [...edge, ...(free ? hemXY(hemW, hemY, true, cloth).filter(([x]) => x > gap(hemY) + 6) : []), ...front]
  const shapes: CreatorShape[] = [
    shape(asP(T, panel), 'base', { pins: { ...pins, [String(panel.length - 1)]: { area: 'neck', u: (N + 3) / N, v: T.nv(nb + 2) } }, ...hugs(h), shaded: true }),
    ...(free ? hangingFolds(T, T.bust, hemY, hemW, cloth, h) : []),
    ...armpitPulls(T, e, Math.min(hemY, T.hipY), !(free && cloth === 'heavy')),
  ]
  if (s.collar === 'lapel') shapes.push(shape(asP(T, [[gap(T.bust + 10), T.bust + 10], [N + 3, nb + 2], [N + 15, nb + 1], [gap(T.bust) + 16, T.bust - 18]]), 'shadow'))
  if (s.collar === 'stand') shapes.push(shape(asP(T, bandXY([[N + 3, nb + 2], [N + 5, nb - 7]], 4)), 'shadow'))
  const py = lerp(T.waist, hemY, 0.45)
  if (hemY > T.waist + 30) shapes.push(shape(asP(T, bandXY([[gap(py) + 12, py], [gap(py) + 34, py - 2]], 1.6, 1.8)), 'shadow'))
  shapes.push(sleeve(body, 1, s.sleeve === 'elbow' ? 0.3 : 0.93, 6, CLOTHES_Z.outerSleeve))
  return part({ id: `outer.${s.id}`, name: s.name, category: 'outer', z: CLOTHES_Z.outer, slot: 'cloth3', cloth, shapes })
}

// How many points a part is made of (the admin's editor says it of a garment).
export const pointsOf = (p: Pick<CreatorPart, 'shapes'>) => p.shapes.reduce((n, s) => n + s.points.length, 0)
