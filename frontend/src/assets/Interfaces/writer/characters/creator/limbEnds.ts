import {
  CREATOR_ARM_DEVICES, CREATOR_LEG_DEVICES, CREATOR_LIMBS,
  type CreatorArea, type CreatorBodySliders, type CreatorLookLimb, type CreatorLimbCloth, type CreatorLimbDevice, type CreatorLimbEnd, type CreatorLimbId, type CreatorLimbPlace,
} from '../../../../../api/types'
import type { Mapper, Sample } from './cloth'
import { lerp, mix, ribbon, roundOf, shade, smoothLine, type Pt } from './geometry'

// A limb that ends (FG7): an arm or a leg can end at one of five places, with nothing in its place or a device, and the renderer draws what follows from that.
// A healed limb that ends looks like the limb, stopping early: its own shape to the end, and a rounded end in the skin's colour with the limb's one tone of
// shadow carried round it (plain, or with the thin line of a scar, or with the few small nubs a limb from birth can have).
//
// A limb is a chain of three areas (an arm: the upper arm, the forearm, the hand; a leg: the thigh, the shin, the foot), and a place on it is a number along the
// chain: a whole number at each joint (0 the shoulder or the hip, 1 the elbow or the knee, 2 the wrist or the ankle). What the renderer does with it:
//   - the body's own shapes are drawn to the end, and past it only as a device makes of them (`spansOf`: a device shaped like the limb is the limb's own
//     shapes in the device's colour; a socket is the limb's shape for a stretch);
//   - with nothing in its place, what is worn on the limb ends a little past it (`clothEnd`): a hugging outline is ended there in a straight hem
//     (`endSamples`), and the cloth that is left is shortened, pinned up, knotted or left hanging (`clothPieces`); with a device, cloth is drawn as on the limb;
//   - the end, a socket's rim, the joints of a mechanical limb, a split hook, a pylon, a blade and a peg are made here (`limbPieces`), as plain shapes in the
//     limb's own frames, so they follow the body's widths and the pose.
// `R` and `L` are the sides of the picture, as everywhere in the creator: a character's own left arm is `armR`.

export type LimbChain = 'arm' | 'leg'
export const LIMB_CHAIN: Partial<Record<CreatorArea, [LimbChain, number]>> = { upperArm: ['arm', 0], foreArm: ['arm', 1], hand: ['arm', 2], thigh: ['leg', 0], shin: ['leg', 1], foot: ['leg', 2] }
export const LIMB_AREAS: Record<LimbChain, [CreatorArea, CreatorArea, CreatorArea]> = { arm: ['upperArm', 'foreArm', 'hand'], leg: ['thigh', 'shin', 'foot'] }
export const chainOf = (id: CreatorLimbId): LimbChain => (id.startsWith('arm') ? 'arm' : 'leg')
export const limbId = (chain: LimbChain, k: 1 | -1): CreatorLimbId => `${chain}${k === 1 ? 'R' : 'L'}` as CreatorLimbId
// Where each of the five places is along a limb.
export const LIMB_AT: Record<LimbChain, Record<CreatorLimbPlace, number>> = {
  arm: { end: 2, below: 1.45, joint: 1, above: 0.55, root: 0.12 },
  leg: { end: 2, below: 1.45, joint: 1, above: 0.6, root: 0.15 },
}
export const LIMB_DEVICES: Record<LimbChain, readonly CreatorLimbDevice[]> = { arm: CREATOR_ARM_DEVICES, leg: CREATOR_LEG_DEVICES }

// A device's usual colours, and the fixed ones (a hook's and a pylon's metal, a blade's carbon, a peg's cuff).
export const CARBON = '#3b3f46', STEEL = '#8f949c', WOOD = '#8b5e3c'
const METAL = '#a9adb5', LEATHER = '#5b3d2a', BLADE = '#23262b'
// The colour a device has when the look gives it none: a shaped limb is near the skin, a mechanical one is steel, a peg is wood, the rest carbon.
export function deviceColour(device: CreatorLimbDevice, skin: string): string {
  return device === 'shaped' ? mix(skin, '#9a8f86', 0.22) : device === 'mechanical' ? STEEL : device === 'peg' ? WOOD : CARBON
}

// A limb as the renderer reads it.
export interface LimbEnd { at: number; device: CreatorLimbDevice; colour: string; cloth: CreatorLimbCloth; end: CreatorLimbEnd }
export function limbOf(body: Pick<CreatorBodySliders, 'limbs'> | undefined, chain: LimbChain, k: 1 | -1, skin: string): LimbEnd | undefined {
  const limb = body?.limbs?.[limbId(chain, k)]
  const at = limb ? LIMB_AT[chain][limb.at] : undefined
  if (!limb || at === undefined) return undefined
  const device = limb.device && LIMB_DEVICES[chain].includes(limb.device) ? limb.device : 'none'
  return { at, device, colour: limb.colour || deviceColour(device, skin), cloth: limb.cloth ?? 'short', end: limb.end ?? 'plain' }
}
// Whether a body has a limb that ends.
export const hasLimbs = (body: Pick<CreatorBodySliders, 'limbs'> | undefined): boolean => CREATOR_LIMBS.some(id => { const l = body?.limbs?.[id]; return !!l && LIMB_AT[chainOf(id)][l.at] !== undefined })
// A device that is the limb's own shape to its tip (so the hand, or the foot, is drawn in its colour).
export const shapedLike = (device: CreatorLimbDevice): boolean => device === 'shaped' || device === 'mechanical'

// How long a socket is along the limb, and how deep a limb's rounded end is (as a share of its half width there).
const SOCKET = 0.36
export const CAP = 0.62
// The spans of a limb that ends, along its chain: its own skin to the end (an empty fill), then what the device makes of the limb's shape (a colour), or
// nothing of it (null).
export function spansOf(chain: LimbChain, end: LimbEnd): Array<[number, number, string | null]> {
  const sock = Math.min(Math.floor(end.at) + 1, end.at + SOCKET)
  if (shapedLike(end.device) || end.device === 'hook') return [[0, end.at, ''], [end.at, 3, end.colour]]
  if (end.device === 'pylon') return [[0, end.at, ''], [end.at, sock, end.colour], [sock, 2, null], [2, 3, end.colour]]
  if (end.device === 'blade') return [[0, end.at, ''], [end.at, sock, end.colour], [sock, 3, null]]
  return [[0, end.at, ''], [end.at, 3, null]]
}
// How far past the limb's end its cloth goes, after the rounded end, by what is done with it.
const CLOTH_PAST: Record<CreatorLimbCloth, number> = { short: 0.035, hanging: 0, knotted: 0.03, pinned: 0.15 }
export const clothPast = (how: CreatorLimbCloth): number => CLOTH_PAST[how]
// How far back from its end pinned cloth is doubled.
export const PIN_FOLD = 0.15

// A hugging outline ended at a place along a limb: what is past it is left out, and the outline crosses the limb there in a straight hem (`edge`: the hem's
// two ends; `reach`: how far along the limb the outline went).
export function endSamples(samples: Sample[], chain: LimbChain, cut: number): { samples: Sample[]; edge: [Pt, Pt] | null; reach: number } {
  const out: Sample[] = [], cross: Pt[] = []
  let reach = -Infinity
  const past = (x: Sample) => x.on?.chain === chain && x.on.w > cut
  for (let n = 0; n < samples.length; n += 1) {
    const a = samples[n], b = samples[(n + 1) % samples.length]
    if (a.on?.chain === chain) reach = Math.max(reach, a.on.w)
    if (!past(a)) out.push(a)
    if (past(a) !== past(b)) {
      const inn = past(a) ? b : a, far = past(a) ? a : b
      const wi = inn.on?.chain === chain ? inn.on.w : cut, wo = far.on!.w
      const t = wo === wi ? 0 : Math.max(0, Math.min(1, (cut - wi) / (wo - wi)))
      const at: Pt = [lerp(inn.at[0], far.at[0], t), lerp(inn.at[1], far.at[1], t)]
      out.push({ at, on: { chain, w: cut, q: lerp(inn.on?.q ?? far.on!.q, far.on!.q, t) }, corner: true })
      cross.push(at)
    }
  }
  return { samples: out, edge: cross.length >= 2 ? [cross[0], cross[cross.length - 1]] : null, reach }
}

// A made shape: its points, its fill, the area whose layer it is drawn at and how far over (or under) the body's own part there, in the library's layers.
export interface LimbPiece { pts: Pt[]; fill: string; area: CreatorArea; dz: number; tone: 'base' | 'shadow' }

// What is added where a limb ends. `joints`: the limb's joints from its root to its tip; `frame`: this side's frame of an area; `dark`: the side of the
// limb's end that is away from the light (1 its outer side, -1 its inner).
export function limbPieces(o: { chain: LimbChain; k: 1 | -1; end: LimbEnd; joints: [Pt, Pt, Pt, Pt]; frame: (area: CreatorArea) => Mapper; dark: 1 | -1; skin: string }): LimbPiece[] {
  const { chain, k, end, joints, frame, dark, skin } = o
  const out: LimbPiece[] = []
  const add = (pts: Pt[], fill: string, area: CreatorArea, dz: number, tone: 'base' | 'shadow' = 'base') => { if (pts.length >= 3) out.push({ pts, fill, area, dz, tone }) }
  const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])
  // A place along the chain as its area, that area's frame and how far along the area it is.
  const place = (w: number) => { const n = Math.max(0, Math.min(2, Math.floor(w))); return { n, area: LIMB_AREAS[chain][n], fr: frame(LIMB_AREAS[chain][n]), v: w - n, len: dist(joints[n], joints[n + 1]) || 1 } }
  const half = (w: number) => { const p = place(w); return dist(p.fr(-1, p.v), p.fr(1, p.v)) / 2 }
  // A rounded end at a place: across the limb's width (or part of it), as deep as a share of its half width there.
  const cap = (w: number, deep: number, from = -1, to = 1, m = 16): Pt[] => {
    const p = place(w), d = (half(w) * deep) / p.len
    return Array.from({ length: m + 1 }, (_, a) => { const u = from + ((to - from) * a) / m; return p.fr(u, p.v + Math.sqrt(Math.max(0, 1 - u * u)) * d) })
  }
  const E = place(end.at), c = end.colour, dev = end.device

  if (dev === 'none' || dev === 'peg') {
    // The limb's own end.
    add([E.fr(-1, E.v - 0.02), ...cap(end.at, CAP), E.fr(1, E.v - 0.02)], skin, E.area, 0)
    const s0 = dark === 1 ? 0.42 : -1, s1 = dark === 1 ? 1 : -0.42
    add([E.fr(s0, E.v - 0.02), ...cap(end.at, CAP, s0, s1, 8), E.fr(s1, E.v - 0.02)], shade(skin), E.area, 0.5, 'shadow')
  }
  if (dev === 'none' && end.end === 'scar') add(ribbon(cap(end.at, CAP * 0.5, -0.56, 0.56, 10), t => 0.35 + Math.sin(Math.PI * t) * 0.55), shade(skin), E.area, 0.51, 'shadow')
  if (dev === 'none' && end.end === 'nubs') {
    const r = half(end.at) * 0.19, d = (half(end.at) * CAP) / E.len
    for (const u of [-0.62, -0.22, 0.2, 0.6]) {
      const at = E.fr(u, E.v + Math.sqrt(Math.max(0, 1 - u * u)) * d + (r * 0.75) / E.len), big = u === 0.2 ? 1.15 : u === -0.62 ? 0.85 : 1
      add(roundOf(at, r * big, r * big * 1.1), skin, E.area, 0)
      add(roundOf(at, r * big, r * big * 1.1, -0.75, 1.1, 8).concat(roundOf([at[0] - r * 0.42, at[1] - r * 0.1], r * big, r * big * 1.1, -0.75, 1.1, 8).reverse()), shade(skin), E.area, 0.5, 'shadow')
    }
  }
  // A socket's rim, where the device begins.
  if (dev !== 'none' && dev !== 'peg') add([E.fr(-1.04, E.v - 0.012), E.fr(1.04, E.v - 0.012), E.fr(1.04, E.v + 0.03), E.fr(-1.04, E.v + 0.03)], shade(c), E.area, 0.55, 'shadow')
  const joint = (at: Pt, r: number, area: CreatorArea) => { add(roundOf(at, r), shade(c), area, 0.56, 'shadow'); add(roundOf(at, r * 0.5), METAL, area, 0.57) }
  const widthAtJoint = (j: 1 | 2) => { const fr = frame(LIMB_AREAS[chain][j]); return dist(fr(-1, 0.04), fr(1, 0.04)) / 2 }
  // The joints of a mechanical limb, and of an arm with a hook (its elbow and its wrist unit).
  if (dev === 'mechanical' || dev === 'hook') for (const j of [1, 2] as const) if (end.at < j - 0.05) joint(joints[j], widthAtJoint(j) * (j === 1 ? 0.5 : 0.55), LIMB_AREAS[chain][j])
  // The rounded bottom of a socket that the limb's own shape does not close (a pylon's, a blade's).
  const sock = Math.min(Math.floor(end.at) + 1, end.at + SOCKET), S = place(sock)
  const socketEnd = (deep: number) => { if (sock < E.n + 1) add([S.fr(-1, S.v - 0.01), ...cap(sock, deep, -1, 1, 12), S.fr(1, S.v - 0.01)], c, S.area, 0) }
  // The end of a leg's device on the ground: as far past the ankle as the foot is long, along the shin.
  const ground = (): Pt => { const a = joints[1], b = joints[2], l = dist(a, b) || 1, d = dist(b, joints[3]); return [b[0] + ((b[0] - a[0]) / l) * d, b[1] + ((b[1] - a[1]) / l) * d] }
  const top: Pt = S.fr(0, S.v)

  if (dev === 'hook') {
    // A split hook on a wrist unit: two prongs, seen as the hand would be.
    const W = joints[2], T = joints[3], L = dist(W, T) || 1, ax: Pt = [(T[0] - W[0]) / L, (T[1] - W[1]) / L], px: Pt = [-ax[1] * k, ax[0] * k]
    const at = (x: number, y: number): Pt => [W[0] + px[0] * x * L + ax[0] * y * L, W[1] + px[1] * x * L + ax[1] * y * L]
    add([at(-0.17, -0.05), at(0.17, -0.05), at(0.13, 0.13), at(-0.13, 0.13)], shade(c), 'hand', 0.03, 'shadow')
    add(ribbon(smoothLine([at(-0.05, 0.12), at(-0.1, 0.36), at(-0.07, 0.55), at(0.04, 0.67), at(0.16, 0.66), at(0.21, 0.56)]), t => 2.5 - t * 1.2), METAL, 'hand', 0.02)
    add(ribbon(smoothLine([at(0.04, 0.12), at(0, 0.34), at(0.02, 0.48), at(0.09, 0.57), at(0.15, 0.55)]), t => 2.3 - t * 1.1), shade(METAL), 'hand', 0.01, 'shadow')
  }
  if (dev === 'pylon') {
    // A socket, a pylon down to an ankle (through a knee unit, above the knee), and a foot (the foot's own shape, in the device's colour).
    socketEnd(0.5)
    const line: Pt[] = end.at < 1 ? [top, joints[1], joints[2]] : [top, joints[2]]
    add(ribbon(line, () => 4.6), METAL, S.area, -0.02)
    add(ribbon(line.map(p => [p[0] + 2.6, p[1]] as Pt), () => 1.6), shade(METAL), S.area, -0.01, 'shadow')
    if (end.at < 1) { const w = widthAtJoint(1); add(roundOf(joints[1], w * 0.62, w * 0.8), c, 'shin', 0.52); joint(joints[1], w * 0.34, 'shin') }
    joint(joints[2], 5.2, 'foot')
  }
  if (dev === 'blade') {
    // A running blade, seen from the front: a narrow carbon spring down to a toe flat on the ground.
    socketEnd(0.45)
    const g = ground(), bend = 7 * k
    const line = smoothLine([top, [lerp(top[0], g[0], 0.45) - bend * 0.5, lerp(top[1], g[1], 0.45)], [lerp(top[0], g[0], 0.8) + bend * 0.2, lerp(top[1], g[1], 0.8)], [g[0] + bend * 0.9, g[1] - 1]])
    add(ribbon(line, t => 5.2 - t * 1.4), BLADE, S.area, -0.03)
    add(roundOf([g[0] + bend * 0.9, g[1] - 0.5], 8, 2.6), BLADE, S.area, -0.02)
    add(ribbon(line.map(p => [p[0] + 2.4, p[1]] as Pt), () => 1.5), shade(BLADE, 0.5), S.area, -0.01, 'shadow')
  }
  if (dev === 'peg') {
    // A peg in a leather cuff over the limb's end.
    const g = ground(), h0 = half(end.at) * 1.08
    add([E.fr(-1.1, E.v - 0.2), E.fr(1.1, E.v - 0.2), E.fr(1.02, E.v + 0.06), ...cap(end.at + 0.06, 0.5).reverse(), E.fr(-1.02, E.v + 0.06)], LEATHER, E.area, 0.66)
    add([E.fr(-1.1, E.v - 0.2), E.fr(1.1, E.v - 0.2), E.fr(1.1, E.v - 0.16), E.fr(-1.1, E.v - 0.16)], shade(LEATHER), E.area, 0.67, 'shadow')
    const line: Pt[] = [E.fr(0, E.v + 0.1), g]
    add(ribbon(smoothLine(line, 6), t => lerp(h0 * 0.5, 3.6, t)), c, E.area, -0.03)
    add(ribbon(smoothLine(line.map(p => [p[0] + 2.2, p[1]] as Pt), 6), t => lerp(h0 * 0.16, 1.2, t)), shade(c), E.area, -0.02, 'shadow')
    add(roundOf(g, 3.9, 2.2), shade(c), E.area, -0.01, 'shadow')
  }
  return out
}

// What is made of the cloth left where a limb ends with nothing in its place. `edge`: the two ends of the hem the cloth was ended in; `out`: the way the limb
// points there (a unit); `rest`: how long the cloth would have gone on (units); `fold`: for pinned cloth, the stretch that is doubled; `pin`: where its pin is.
// Each piece is at a layer over the cloth's own (`dz`).
export interface ClothPiece { pts: Pt[]; fill: string; dz: number; tone: 'base' | 'shadow' }
export function clothPieces(how: CreatorLimbCloth, o: { edge: [Pt, Pt]; out: Pt; rest: number; colour: string; fold?: Pt[] | null; pin?: Pt }): ClothPiece[] {
  const [A, B] = o.edge, dark = shade(o.colour)
  const mid: Pt = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], wide = Math.hypot(B[0] - A[0], B[1] - A[1])
  const pieces: ClothPiece[] = []
  const add = (pts: Pt[], fill: string, dz: number, tone: 'base' | 'shadow' = 'base') => { if (pts.length >= 3) pieces.push({ pts, fill, dz, tone }) }
  if (how === 'hanging' && o.rest > 6) {
    // The empty cloth falls straight down from the end, flat and a little narrower, as long as what is left of the sleeve or the leg.
    const drop = o.rest * 0.94, lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]), top = Math.max(A[1], B[1])
    const cx = (lo + hi) / 2, half = Math.max(5, (hi - lo) / 2) * 0.86
    const tube: Pt[] = [A[0] < B[0] ? A : B, A[0] < B[0] ? B : A, [cx + half, top + drop], [cx - half, top + drop + 2.5]]
    add(tube, o.colour, 0)
    add([[hi - (hi - lo) * 0.32, Math.min(A[1], B[1])], tube[1], tube[2], [cx + half * 0.3, top + drop + 0.8]], dark, 0.05, 'shadow')
  }
  if (how === 'knotted') {
    const r = wide * 0.36, c: Pt = [mid[0] + o.out[0] * r * 0.7, mid[1] + o.out[1] * r * 0.7]
    const tail = (dx: number): Pt[] => [[c[0] - r * 0.2, c[1] + r * 0.4], [c[0] + r * 0.25, c[1] + r * 0.4], [c[0] + dx * r * 1.1, c[1] + r * 2.1], [c[0] + dx * r * 0.4, c[1] + r * 2.3]]
    add(tail(-0.9), o.colour, 0)
    add(tail(0.8), dark, 0, 'shadow')
    add(roundOf(c, r * 1.05, r * 0.9), o.colour, 0.01)
    add(roundOf(c, r * 1.05, r * 0.9, -0.9, 1.3).concat([[c[0] + r * 0.25, c[1] + r * 0.6], [c[0] + r * 0.45, c[1] - r * 0.5]]), dark, 0.06, 'shadow')
  }
  if (how === 'pinned') {
    // The end folded back up on itself: a doubled band, and the pin that holds it.
    if (o.fold) add(o.fold, dark, 0.055, 'shadow')
    if (o.pin) add(roundOf(o.pin, 1.5), METAL, 0.08)
  }
  return pieces
}

// ---- the look's limbs (what the writer's Body tab sets) ----
// A limb of a body, or none when it is whole.
export const limbIn = (body: Pick<CreatorBodySliders, 'limbs'>, id: CreatorLimbId): CreatorLookLimb | null => {
  const l = body.limbs?.[id]
  return l && LIMB_AT[chainOf(id)][l.at] !== undefined ? l : null
}
// A body with a limb changed (null: whole again). A device that is not this kind of limb's is none.
export function withLimb<T extends Pick<CreatorBodySliders, 'limbs'>>(body: T, id: CreatorLimbId, limb: CreatorLookLimb | null): T {
  const { [id]: _was, ...rest } = body.limbs ?? {}
  if (!limb) return { ...body, limbs: rest }
  const device = limb.device && LIMB_DEVICES[chainOf(id)].includes(limb.device) ? limb.device : 'none'
  return { ...body, limbs: { ...rest, [id]: { ...limb, device } } }
}

// ---- in words (the Body tab's Limbs fold, and the look's description) ----
// A limb by the character's own side: their left is on the right of the picture.
export const LIMB_NAMES: Record<CreatorLimbId, string> = { armR: 'Left arm', armL: 'Right arm', legR: 'Left leg', legL: 'Right leg' }
export const PLACE_NAMES: Record<LimbChain, Record<CreatorLimbPlace, string>> = {
  arm: { end: 'At the wrist', below: 'Below the elbow', joint: 'At the elbow', above: 'Above the elbow', root: 'At the shoulder' },
  leg: { end: 'At the ankle', below: 'Below the knee', joint: 'At the knee', above: 'Above the knee', root: 'At the hip' },
}
export const DEVICE_NAMES: Record<LimbChain, Partial<Record<CreatorLimbDevice, string>>> = {
  arm: { none: 'Nothing', shaped: 'Shaped like the arm', mechanical: 'Mechanical arm', hook: 'Split hook' },
  leg: { none: 'Nothing', shaped: 'Shaped like the leg', mechanical: 'Mechanical leg', pylon: 'Socket and pylon', blade: 'Running blade', peg: 'Peg' },
}
export const CLOTH_NAMES: Record<CreatorLimbCloth, string> = { short: 'Shortened', pinned: 'Pinned up', knotted: 'Knotted', hanging: 'Left hanging' }
export const END_NAMES: Record<CreatorLimbEnd, string> = { plain: 'Plain', scar: 'A scar line', nubs: 'Small nubs' }
// Quick colours for a device (it may be any colour).
export const LIMB_SWATCHES = [CARBON, STEEL, '#b08d3c', WOOD, '#cf9f7e', '#6b4226', '#a8322d', '#2f4a5a', '#e6e2da']
// A device as the description says it.
const DEVICE_WORDS: Record<LimbChain, Partial<Record<CreatorLimbDevice, string>>> = {
  arm: { shaped: 'a prosthetic arm', mechanical: 'a mechanical arm', hook: 'a split hook' },
  leg: { shaped: 'a prosthetic leg', mechanical: 'a mechanical leg', pylon: 'a prosthetic leg on a pylon', blade: 'a running blade', peg: 'a peg' },
}
// A limb in a few words: "whole", or "ends below the elbow, a split hook in its place".
export function limbText(id: CreatorLimbId, limb: CreatorLookLimb | null): string {
  if (!limb) return 'whole'
  const chain = chainOf(id), device = limb.device ? DEVICE_WORDS[chain][limb.device] : undefined
  return `ends ${PLACE_NAMES[chain][limb.at].toLowerCase()}${device ? `, ${device} in its place` : ''}`
}
// The limbs of a body that end, as a sentence without its full stop ("The left arm ends below the elbow, a split hook in its place; the right leg ends
// above the knee"), or nothing.
export function limbsText(body: Pick<CreatorBodySliders, 'limbs'>): string {
  const said = CREATOR_LIMBS.map(id => { const limb = limbIn(body, id); return limb ? `the ${LIMB_NAMES[id].toLowerCase()} ${limbText(id, limb)}` : '' }).filter(Boolean)
  return said.length === 0 ? '' : `${said[0][0].toUpperCase()}${said[0].slice(1)}${said.slice(1).map(x => `; ${x}`).join('')}`
}
