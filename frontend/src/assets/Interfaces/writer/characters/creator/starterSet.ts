import type { CharacterLibrary, CreatorBody, CreatorPalette, CreatorPart, CreatorPin, CreatorPoint, CreatorPose, CreatorShape } from '../../../../../api/types'
import { defaultPortrait } from '../portrait/defaults'
import { drawnOf } from '../portrait/scene'
import { rigOf } from '../portrait/rig'
import { figureOf, torsoWidth } from './figure'
import { lerp, type Pt } from './geometry'
import faceJson from './starterFace.json?raw'

// The starter set of the character creator's library, as Claude draws it (C2): the base body measured from the portrait builder's average adult and the C1 prototype's
// proportions, and the parts drawn in their areas' frames. `npm run creator-seed` writes it to backend/app/seed/character_library.json, what a new install starts from.
// C2a: the base body and the bare body's parts. C2b: the face and hair, taken from the portrait builder's drawings (starterFace.json, written by
// `npm run creator-portrait` from scripts/creator-seed/fromPortrait.ts), and the six poses. Clothes (C2c) and item pictures (C2d) follow.

export const SEED_VERSION = 2

type P = CreatorPoint
// Rounded, and never -0 (which the seed file, being JSON, writes as 0).
const round = (n: number) => Math.round(n * 1000) / 1000 || 0
const pt = (u: number, v: number, corner = false): P => (corner ? [round(u), round(v), 1] : [round(u), round(v)])
const shape = (points: P[], tone: 'base' | 'shadow' = 'base', extra: Partial<CreatorShape> = {}): CreatorShape => ({ points, tone, ...extra })

// ---- the base body ----
export function baseBody(): CreatorBody {
  const g = rigOf(drawnOf(defaultPortrait()))
  const H = g.chin - g.top
  const heads = 7.5
  const below = g.H * heads - H
  const at = (f: number) => g.chin + below * f
  const f = (y: number) => round((y - g.chin) / below)
  const S = g.S
  const chestW = S * 0.74, waistW = S * 0.6, hipW = S * 0.79, thighW = S * 0.4, kneeW = S * 0.225, calfW = S * 0.27, ankleW = S * 0.145
  const armW = S * 0.225, elbowW = S * 0.165, foreW = S * 0.19, wristW = S * 0.125
  const sy = g.shoulderY, armpit = at(0.134), bust = at(0.168), under = at(0.205), waist = at(0.29), hipY = at(0.41), crotch = at(0.448)
  const knee = at(0.672), ankle = at(0.95)
  const shJx = S - armW * 0.95, shJy = sy + armW * 0.8
  const hipJx = hipW * 0.5, hipJy = crotch - thighW * 0.45
  const land = (x: number, y: number): [number, number] => [round((x - 100) / g.W), round((y - g.top) / H)]
  const eyeY = g.eyeY, eyeX = 100 + g.eyeCX, eyeHW = g.eyeHW
  return {
    head: { top: round(g.top), chin: round(g.chin), half: round(g.W) },
    below: round(below),
    neck: { f: f(g.neckBase), half: round(g.neck) },
    torso: [
      { id: 'shoulders', f: f(sy + 10), half: round(S - 6) },
      { id: 'chest', f: f(armpit), half: round(chestW + 3) },
      { id: 'bust', f: f(bust), half: round(chestW) },
      { id: 'ribs', f: f(under + 8), half: round(lerp(chestW, waistW, 0.45)) },
      { id: 'waist', f: f(waist), half: round(waistW) },
      { id: 'belly', f: f(lerp(waist, hipY, 0.55)), half: round(lerp(waistW, hipW, 0.75)) },
      { id: 'hips', f: f(hipY), half: round(hipW) },
      { id: 'crotch', f: f(crotch), half: round(hipW - 6) },
    ],
    shoulder: { u: round(shJx / (S - 6)), f: f(shJy) },
    hip: { u: round(hipJx / hipW), f: f(hipJy) },
    limbs: {
      upperArm: { length: round(at(0.293) - shJy), widths: [{ id: 'arm', v: 0, half: round(armW * 0.86) }, { id: 'arm', v: 0.14, half: round(armW) }, { id: 'arm', v: 0.3, half: round(armW * 0.95) }, { id: 'arm', v: 0.62, half: round(armW * 0.84) }, { id: 'elbow', v: 1, half: round(elbowW) }] },
      foreArm: { length: round(below * 0.153), widths: [{ id: 'elbow', v: 0, half: round(elbowW * 1.02) }, { id: 'fore', v: 0.25, half: round(foreW) }, { id: 'wrist', v: 0.72, half: round(wristW * 1.15) }, { id: 'wrist', v: 1, half: round(wristW) }] },
      hand: { length: round(below * 0.121), widths: [{ id: 'hand', v: 0, half: round(wristW) }, { id: 'hand', v: 1, half: round(wristW) }] },
      thigh: { length: round(knee - hipJy), widths: [{ id: 'thigh', v: 0, half: round(thighW) }, { id: 'thigh', v: 0.4, half: round(thighW * 0.9) }, { id: 'knee', v: 0.85, half: round(kneeW * 1.08) }, { id: 'knee', v: 1, half: round(kneeW) }] },
      shin: { length: round(ankle - knee), widths: [{ id: 'knee', v: 0, half: round(kneeW) }, { id: 'calf', v: 0.22, half: round(calfW) }, { id: 'calf', v: 0.55, half: round(calfW * 0.78) }, { id: 'ankle', v: 0.9, half: round(ankleW * 1.02) }, { id: 'ankle', v: 1, half: round(ankleW) }] },
      foot: { length: 31, widths: [{ id: 'foot', v: 0, half: round(ankleW) }, { id: 'foot', v: 1, half: round(ankleW) }] },
    },
    landmarks: {
      eye: land(eyeX, eyeY),
      lidUp: land(eyeX, eyeY - eyeHW * 0.45), lidLo: land(eyeX, eyeY + eyeHW * 0.45),
      browIn: land(100 + g.eyeCX - eyeHW * 0.95, g.browY), browOut: land(100 + g.eyeCX + eyeHW * 1.3, g.browY + 1),
      noseTip: land(100, g.noseY),
      mouthCorner: land(100 + g.W * 0.3, g.mouthY), lipUp: land(100, g.mouthY - 3), lipLo: land(100, g.mouthY + 4),
    },
  }
}

// ---- the bare body ----
// A limb segment's outline in its frame: both edges along it, with a round cap at each end (in the frame's units: a cap is as long as the half width over the length).
function segment(capA: number, capB: number, steps = 10): P[] {
  const out: P[] = []
  for (let i = 0; i <= steps; i += 1) out.push(pt(1, i / steps))
  for (let i = 1; i < 10; i += 1) { const a = (Math.PI * i) / 10; out.push(pt(Math.cos(a), 1 + Math.sin(a) * capB)) }
  for (let i = steps; i >= 0; i -= 1) out.push(pt(-1, i / steps))
  for (let i = 1; i < 10; i += 1) { const a = Math.PI + (Math.PI * i) / 10; out.push(pt(Math.cos(a), Math.sin(a) * capA)) }
  return out
}
// The band of shadow down the side away from the light (the light comes from the upper left: the right of the picture is in shadow): on a right limb its outer side, on a
// left limb its inner side. Shadows lie a half layer over the bases of their limb (`z`), so the round cap of the next segment never covers the shadow of the one before.
function segmentShadow(from: number, to: number, z: number, frac = 0.34): CreatorShape[] {
  // The inner edge comes in from the outline at each end (a band that tapers off, never a cut end).
  const band = (s: 1 | -1): P[] => {
    const edge: P[] = [], inner: P[] = []
    for (let i = 0; i <= 10; i += 1) {
      const t = i / 10, v = lerp(from, to, t), depth = Math.min(1, t / 0.18, (1 - t) / 0.12)
      edge.push(pt(s, v))
      if (i > 0 && i < 10) inner.push(pt(s * (1 - 2 * frac * depth), v))
    }
    return [...edge, ...inner.reverse()]
  }
  return [shape(band(1), 'shadow', { side: 'R', z }), shape(band(-1), 'shadow', { side: 'L', z })]
}
// A shape clipped to one side of a line across it (u at or beyond `c` on the side `keep`).
function clipU(pts: P[], c: number, keep: 1 | -1): P[] {
  const inside = (p: P) => (keep > 0 ? p[0] >= c : p[0] <= c)
  const out: P[] = []
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    if (inside(a)) out.push(a)
    if (inside(a) !== inside(b)) { const t = (c - a[0]) / (b[0] - a[0]); out.push(pt(c, lerp(a[1], b[1], t))) }
  }
  return out
}

const HAND: Array<[number, number]> = [[-9.5, -2], [9.5, -2], [11.5, 12], [12.2, 28], [11.2, 42], [8.6, 56], [5, 66], [0.5, 71], [-3.5, 69], [-6.8, 60], [-9, 47], [-10.6, 32], [-10.5, 14]]
const THUMB: Array<[number, number]> = [[-7, 10], [-12.5, 21], [-14.2, 33], [-12.4, 43], [-8.6, 48], [-6.2, 44], [-6.4, 33], [-5.2, 21]]
const FOOT: Array<[number, number, number?]> = [[-0.95, -0.1], [0.95, -0.1], [1.15, 0.42], [1.5, 0.74], [1.45, 0.97, 1], [-1.05, 1, 1], [-1.22, 0.74], [-1.1, 0.34]]

export function bareBody(body: CreatorBody): CreatorPart[] {
  const B = body.below
  const nb = body.head.chin + B * body.neck.f
  const crotch = body.head.chin + B * body.torso[body.torso.length - 1].f
  const H = body.head.chin - body.head.top
  const neckTop = body.head.chin - H * 0.24
  const y = (f: number) => body.head.chin + B * f
  const tv = (yy: number) => (yy - nb) / (crotch - nb)
  const st = (id: string) => body.torso.find(t => t.id === id)!
  const widths = [{ y: nb, half: body.torso[0].half }, ...body.torso.map(t => ({ y: y(t.f), half: t.half }))]
  const halfAt = (yy: number) => {
    if (yy <= widths[0].y) return widths[0].half
    for (let i = 1; i < widths.length; i += 1) if (yy <= widths[i].y) { const u = (yy - widths[i - 1].y) / (widths[i].y - widths[i - 1].y); return lerp(widths[i - 1].half, widths[i].half, (1 - Math.cos(u * Math.PI)) / 2) }
    return widths[widths.length - 1].half
  }
  const tp = (x: number, yy: number, corner = false) => pt(x / halfAt(yy), tv(yy), corner)
  const S = st('shoulders').half + 6, N = body.neck.half
  const sy = y(st('shoulders').f) - 10, armpit = y(st('chest').f), bust = y(st('bust').f), ribs = y(st('ribs').f), waist = y(st('waist').f), belly = y(st('belly').f), hipY = y(st('hips').f)
  const hipJx = body.hip.u * st('hips').half
  // The right half of the torso, from the neck down; its neck point follows the neck (so the shoulders slider never moves it).
  const right: P[] = [tp(N, nb - 2), tp(N + (S - N) * 0.35, nb + 2), tp(S - 13, sy - 2), tp(S - 6, sy + 10), tp(halfAt(armpit), armpit), tp(halfAt(bust), bust), tp(halfAt(ribs), ribs), tp(halfAt(waist), waist), tp(halfAt(belly), belly), tp(halfAt(hipY), hipY), tp(halfAt(crotch) - 0.5, crotch - 4), tp(hipJx * 0.9, crotch + 4)]
  const torsoPts: P[] = [...right, pt(0, tv(crotch + 2)), ...right.slice().reverse().map(([u, v, c]) => (c ? [-u, v, 1] : [-u, v]) as P)]
  const neckPin: CreatorPin = { area: 'neck', u: 1, v: 0.96 }
  const torsoPins: Record<string, CreatorPin> = { 0: neckPin, [String(torsoPts.length - 1)]: { area: 'neck', u: -1, v: 0.96 } }
  const shadowYs = Array.from({ length: 13 }, (_, i) => lerp(armpit - 18, crotch - 4, i / 12))
  const torsoShadow: P[] = [...shadowYs.map(yy => pt(1, tv(yy))), ...shadowYs.slice(1, -1).reverse().map((yy, i, all) => { const t = 1 - (i + 1) / (all.length + 1); return pt(1 - 0.32 * Math.min(1, t / 0.2, (1 - t) / 0.25), tv(yy)) })]
  const navelV = tv(waist + 18), navelU = 1.4 / halfAt(waist + 18), navelH = 2 / (crotch - nb)
  // The neck: from inside the head to a little under its base (the torso lies over its foot); the head's shadow on it, and its far side in shadow.
  const nv = (yy: number) => (yy - neckTop) / (nb - neckTop)
  const chinV = nv(body.head.chin)
  const L = body.limbs
  const cap = (limb: keyof CreatorBody['limbs'], at: 'start' | 'end') => { const w = L[limb].widths[at === 'start' ? 0 : L[limb].widths.length - 1].half; return w / L[limb].length }

  const hand = HAND.map(([u, v]) => pt(u / 10.5, v / 72))
  const thumb = THUMB.map(([u, v]) => pt(u / 10.5, v / 72))
  const thumbShadow = THUMB.map(([u, v]) => pt((u + 1.8) / 10.5, (v + 2.2) / 72))
  const foot = FOOT.map(([u, v, c]) => pt(u, v, c === 1))

  const part = (id: string, name: string, area: CreatorPart['area'], z: number, shapes: CreatorShape[], paired = false): CreatorPart => ({ id, name, category: 'body', area, paired, z, slot: 'skin', shapes })
  return [
    part('body.thigh', 'Thigh', 'thigh', 2, [shape(segment(cap('thigh', 'start'), cap('thigh', 'end'))), ...segmentShadow(0.2, 1, 2.5)], true),
    part('body.shin', 'Shin', 'shin', 2, [shape(segment(cap('shin', 'start'), cap('shin', 'end'))), ...segmentShadow(0, 1, 2.5)], true),
    part('body.foot', 'Foot', 'foot', 3, [shape(foot), shape(clipU(foot, 0.45, 1), 'shadow', { side: 'R' }), shape(clipU(foot, -0.45, -1), 'shadow', { side: 'L' })], true),
    part('body.neck', 'Neck', 'neck', 9, [
      shape([pt(-1, 0, true), pt(1, 0, true), pt(1.02, 1.12), pt(-1.02, 1.12)]),
      shape([pt(-1.05, 0), pt(1.05, 0), pt(1.05, chinV + 0.05), pt(0.4, chinV + 0.2), pt(0, chinV + 0.24), pt(-0.4, chinV + 0.2), pt(-1.05, chinV + 0.05)], 'shadow'),
      shape([pt(0.75, chinV), pt(1.02, chinV - 0.04), pt(1.02, 0.92), pt(1.2, 1.02), pt(0.86, 0.92), pt(0.78, chinV + 0.3)], 'shadow'),
    ]),
    part('body.torso', 'Torso', 'torso', 10, [
      shape(torsoPts, 'base', { pins: torsoPins }),
      shape(torsoShadow, 'shadow'),
      shape([pt(-navelU, navelV), pt(navelU, navelV), pt(navelU * 0.9, navelV + navelH), pt(-navelU * 0.9, navelV + navelH)], 'shadow'),
    ]),
    part('body.upperArm', 'Upper arm', 'upperArm', 12, [shape(segment(cap('upperArm', 'start'), cap('upperArm', 'end'))), ...segmentShadow(0, 1, 12.5)], true),
    part('body.foreArm', 'Forearm', 'foreArm', 12, [shape(segment(cap('foreArm', 'start'), cap('foreArm', 'end'))), ...segmentShadow(0, 1, 12.5)], true),
    part('body.hand', 'Hand', 'hand', 14, [
      shape(thumbShadow, 'shadow'), shape(hand),
      shape(clipU(hand, 6.4 / 10.5, 1), 'shadow', { side: 'R' }), shape(clipU(hand, -6.4 / 10.5, -1), 'shadow', { side: 'L' }),
      shape(thumb),
    ], true),
  ]
}

// ---- the face and hair ----
// From the portrait builder (C2b): head shapes, ears, eyes, brows, noses, mouths, facial hair, marks and hairstyles, each a part in the head's frame.
export function faceParts(): CreatorPart[] {
  return JSON.parse(faceJson) as CreatorPart[]
}

// ---- the poses ----
// The six poses of the C1 prototype, as the angle of each segment (from hanging straight down, away from the middle) and its reach (shorter where it comes toward the
// viewer), on the average adult. A segment is aimed at a point where the prototype put a hand or a knee; standing is the renderer's own.
export function starterPoses(body: CreatorBody): CreatorPose[] {
  const F = figureOf(body)
  const L = F.limbs
  const r = (n: number) => Math.round(n * 100) / 100 || 0
  const go = (a: Pt, len: number, deg: number, k: number): Pt => [a[0] + k * Math.sin((deg * Math.PI) / 180) * len, a[1] + Math.cos((deg * Math.PI) / 180) * len]
  const aim = (a: Pt, b: Pt, len: number, k: number) => { const dx = (b[0] - a[0]) * k, dy = b[1] - a[1]; return { angle: r((Math.atan2(dx, dy) * 180) / Math.PI), reach: r(Math.hypot(dx, dy) / len) } }
  const sh = (k: number): Pt => [100 + k * (F.shoulder[0] - 100), F.shoulder[1]]
  const hp = (k: number): Pt => [100 + k * (F.hip[0] - 100), F.hip[1]]
  const S = (k: number) => (k === 1 ? 'R' : 'L')
  type Angles = NonNullable<CreatorPose['angles']>
  const pose = (id: string, name: string, angles: Record<string, number>, reach: Record<string, number> = {}): CreatorPose =>
    ({ id, name, angles: angles as Angles, ...(Object.keys(reach).length > 0 ? { reach: reach as Angles } : {}) })

  // Sitting, seen from the front: the thighs come toward the viewer, the hands rest near the knees.
  const sit: Record<string, number> = {}, sitReach: Record<string, number> = {}
  for (const k of [1, -1]) {
    const knee = go(hp(k), L.thigh.length * 0.3, 14, k)
    const elbow = go(sh(k), L.upperArm.length * 0.88, 4, k)
    const wrist: Pt = [lerp(elbow[0], knee[0], 0.55), Math.min(elbow[1] + L.foreArm.length * 0.62, knee[1] - L.hand.length * 0.55)]
    const fore = aim(elbow, wrist, L.foreArm.length, k), hand = aim(wrist, [knee[0] + k * 2, knee[1] + 20], 1, k)
    Object.assign(sit, { [`hip${S(k)}`]: 14, [`knee${S(k)}`]: -2, [`shoulder${S(k)}`]: 4, [`elbow${S(k)}`]: fore.angle, [`wrist${S(k)}`]: hand.angle })
    Object.assign(sitReach, { [`hip${S(k)}`]: 0.3, [`shoulder${S(k)}`]: 0.88, [`elbow${S(k)}`]: fore.reach })
  }
  // Arms crossed: each forearm across the body to the other arm's elbow, the hands half hidden.
  const crossed: Record<string, number> = {}, crossedReach: Record<string, number> = {}
  for (const k of [1, -1]) {
    const elbow = go(sh(k), L.upperArm.length * 0.8, k === 1 ? 5 : 4, k)
    const wrist: Pt = [elbow[0] - k * L.foreArm.length * 0.98, elbow[1] - (k === 1 ? 10 : 22)]
    const fore = aim(elbow, wrist, L.foreArm.length, k)
    Object.assign(crossed, { [`shoulder${S(k)}`]: k === 1 ? 5 : 4, [`elbow${S(k)}`]: fore.angle, [`wrist${S(k)}`]: fore.angle })
    Object.assign(crossedReach, { [`shoulder${S(k)}`]: 0.8, [`elbow${S(k)}`]: fore.reach, [`wrist${S(k)}`]: 0.6 })
  }
  // Hands on hips: the elbows out, each hand on the side of the waist.
  const hips: Record<string, number> = { hipR: -6, hipL: -6, kneeR: -2, kneeL: -2 }, hipsReach: Record<string, number> = {}
  const waist = F.torso.find(t => t.id === 'waist')?.y ?? F.crotch - 60
  for (const k of [1, -1]) {
    const elbow = go(sh(k), L.upperArm.length * 0.96, 31, k)
    const wrist: Pt = [100 + k * (torsoWidth(F, waist + 18) + 4), waist + 22]
    const fore = aim(elbow, wrist, L.foreArm.length, k), hand = aim(wrist, [wrist[0] - k * 6, wrist[1] + 30], 1, k)
    Object.assign(hips, { [`shoulder${S(k)}`]: 31, [`elbow${S(k)}`]: fore.angle, [`wrist${S(k)}`]: hand.angle })
    Object.assign(hipsReach, { [`shoulder${S(k)}`]: 0.96, [`elbow${S(k)}`]: fore.reach })
  }
  return [
    pose('standing', 'Standing', {}),
    pose('sitting', 'Sitting', sit, sitReach),
    pose('walking', 'Walking',
      { shoulderL: 2, elbowL: -14, wristL: -10, shoulderR: 13, elbowR: 12, wristR: 10, hipL: -1.5, kneeL: -0.5, hipR: 1, kneeR: -7 },
      { shoulderL: 0.94, elbowL: 0.8, shoulderR: 0.97, elbowR: 0.9, kneeL: 1.03, hipR: 0.97, kneeR: 0.86, ankleR: 0.75 }),
    pose('crossed', 'Arms crossed', crossed, crossedReach),
    pose('hips', 'Hands on hips', hips, hipsReach),
    pose('pointing', 'Pointing', { shoulderR: 86, elbowR: 84, wristR: 84, hipR: -4.5, kneeR: -1.5 }),
  ]
}

const swatches = (list: Array<[string, string]>) => list.map(([name, color], i) => ({ id: `s${i + 1}`, name, color }))
export function starterPalettes(): CreatorPalette[] {
  return [
    { slot: 'skin', swatches: swatches([['Porcelain', '#f6ddc9'], ['Ivory', '#efcfb3'], ['Sand', '#e3b896'], ['Honey', '#d9a07a'], ['Golden', '#c68e6a'], ['Olive', '#b07f57'], ['Caramel', '#9a6a46'], ['Bronze', '#7d5236'], ['Umber', '#5e3c28'], ['Ebony', '#43291c']]) },
    { slot: 'hair', swatches: swatches([['Black', '#1f1a1a'], ['Dark brown', '#3a2a20'], ['Brown', '#5a3d2b'], ['Chestnut', '#7a4a2a'], ['Auburn', '#8f3c25'], ['Copper', '#b45a2c'], ['Blond', '#c9a46a'], ['Ash blond', '#b9a98c'], ['Grey', '#9a958f'], ['White', '#e6e2da']]) },
    { slot: 'eyes', swatches: swatches([['Dark brown', '#3b2a1e'], ['Brown', '#5a4632'], ['Hazel', '#7a6a3a'], ['Green', '#4f6b3d'], ['Grey', '#6f7a80'], ['Blue', '#3f6b9a'], ['Amber', '#a26a24'], ['Violet', '#6a4f8a']]) },
    { slot: 'lips', swatches: swatches([['Rose', '#c27a72'], ['Berry', '#a5525a'], ['Coral', '#d17a5e'], ['Brown', '#8a5546'], ['Natural', '#b5675e']]) },
    { slot: 'cloth1', swatches: swatches([['Navy', '#2f4a5a'], ['Slate', '#3d4652'], ['Moss', '#7b8440'], ['Rust', '#a5492f'], ['Ochre', '#e3b23c'], ['Brick', '#c4553a'], ['Cream', '#e9dfc8'], ['Charcoal', '#2f2c2b'], ['Plum', '#6a3b55'], ['Teal', '#2f6f6a'], ['Sky', '#7fa7c9'], ['Rose', '#d39a7c']]) },
    { slot: 'cloth2', swatches: swatches([['Cream', '#e9dfc8'], ['Sand', '#c9b38c'], ['Brown', '#8d5a3b'], ['Charcoal', '#2f2c2b'], ['Navy', '#2f4a5a'], ['Moss', '#7b8440']]) },
    { slot: 'cloth3', swatches: swatches([['Plum', '#7a4a5a'], ['Dark brown', '#4a3121'], ['Slate', '#3d4652'], ['Rust', '#a5492f']]) },
    { slot: 'accent', swatches: swatches([['Gold', '#c9a227'], ['Silver', '#b8bcc2'], ['Red', '#b5322e'], ['Blue', '#2f5f9a'], ['Green', '#3f7a4a'], ['Black', '#1f1a1a']]) },
    { slot: 'metal', swatches: swatches([['Steel', '#a8a8b0'], ['Brass', '#c9a54a'], ['Iron', '#5f5a55']]) },
    { slot: 'white', swatches: swatches([['White', '#f4f1ea']]) },
    { slot: 'dark', swatches: swatches([['Dark', '#2a2326']]) },
  ]
}

export function starterLibrary(): CharacterLibrary {
  const body = baseBody()
  return {
    schemaVersion: 1,
    seedVersion: SEED_VERSION,
    body,
    parts: [...bareBody(body), ...faceParts()],
    palettes: starterPalettes(),
    poses: starterPoses(body),
    expressions: [{ id: 'neutral', name: 'Neutral', moves: {} }],
  }
}
