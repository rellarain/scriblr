import type { CreatorBody, CreatorBodySliders, CreatorPose } from '../../../../../api/types'
import { clamp, lerp, type Pt } from './geometry'

// The base body stretched by a look's sliders (the figure), how a pose moves its trunk (the trunk), and where its joints are in a pose (the skeleton). The head never stretches: the body below the chin is as many
// heads tall as the age says (more or less by the height slider), and each width of the body is the average adult's times what its slider and the build make it.

export const AGES: Array<{ id: string; name: string; heads: number; width: number; child: boolean }> = [
  { id: 'infant', name: 'Infant', heads: 4, width: 0.72, child: true },
  { id: 'toddler', name: 'Toddler', heads: 4.6, width: 0.76, child: true },
  { id: 'child', name: 'Child', heads: 5.9, width: 0.82, child: true },
  { id: 'teen', name: 'Teen', heads: 7, width: 0.94, child: false },
  { id: 'young', name: 'Young adult', heads: 7.4, width: 1, child: false },
  { id: 'adult', name: 'Adult', heads: 7.5, width: 1, child: false },
  { id: 'middle', name: 'Middle-aged', heads: 7.5, width: 1, child: false },
  { id: 'older', name: 'Older', heads: 7.3, width: 1, child: false },
  { id: 'elderly', name: 'Elderly', heads: 7.05, width: 0.98, child: false },
]
// The base body is the average adult: this many heads tall.
const BASE_HEADS = 7.5

export const AVERAGE_BODY: CreatorBodySliders = { height: 0, build: 0, chest: 0, age: 'adult', neck: 1, shoulders: 1, waist: 1, hips: 1, thighs: 1, calves: 1 }

// How much the build widens each width of the body (the rest by 0.1), and which slider sets it.
const BUILD: Record<string, number> = { neck: 0.08, shoulders: 0.06, chest: 0.1, bust: 0.1, waist: 0.24, hips: 0.12, crotch: 0.12, arm: 0.15, elbow: 0.05, fore: 0.1, wrist: 0, hand: 0.04, thigh: 0.18, knee: 0.1, calf: 0.12, ankle: 0, foot: 0.02 }
const SLIDER: Record<string, 'neck' | 'shoulders' | 'waist' | 'hips' | 'thighs' | 'calves'> = { neck: 'neck', shoulders: 'shoulders', waist: 'waist', hips: 'hips', crotch: 'hips', thigh: 'thighs', calf: 'calves' }
const CHILD: Record<string, number> = { waist: 1.12, hips: 0.9, crotch: 0.9 }

export type LimbId = keyof CreatorBody['limbs']
// A width along a limb: `half` is the half width; a limb's two sides can have their own (`outer`, away from the body's middle; `inner`, toward it), since the
// high point of one side of a limb is never level with the other's.
export interface Width { v: number; half: number; outer?: number | null; inner?: number | null }
export interface Figure {
  head: CreatorBody['head']
  // The body below the chin.
  below: number
  neck: { top: number; base: number; half: number }
  // Down the torso: each station's height and half width.
  torso: Array<{ id: string; y: number; half: number }>
  crotch: number
  shoulder: Pt
  hip: Pt
  limbs: Record<LimbId, { length: number; widths: Width[] }>
  landmarks: CreatorBody['landmarks']
}

const factor = (id: string, s: CreatorBodySliders, child: boolean, width: number) => {
  const slider = SLIDER[id] ? clamp(s[SLIDER[id]], 0.5, 1.5) : 1
  return slider * (1 + (BUILD[id] ?? 0.1) * clamp(s.build, -1, 1)) * (child ? CHILD[id] ?? 1 : 1) * width
}

export function figureOf(body: CreatorBody, sliders: Partial<CreatorBodySliders> = {}): Figure {
  const s = { ...AVERAGE_BODY, ...sliders }
  const age = AGES.find(a => a.id === s.age) ?? AGES[5]
  const scale = (age.heads + clamp(s.height, -1, 1) * 0.5 - 1) / (BASE_HEADS - 1)
  const below = body.below * scale
  const at = (f: number) => body.head.chin + below * f
  const shouldersHalf = (body.torso.find(t => t.id === 'shoulders')?.half ?? 40) * factor('shoulders', s, age.child, age.width)
  const torso = body.torso.map(t => {
    let half = t.half * factor(t.id, s, age.child, age.width)
    if (t.id === 'bust' && s.chest > 0) half += clamp(s.chest, 0, 1) * shouldersHalf * 0.075
    return { id: t.id, y: at(t.f), half }
  })
  const hipsHalf = torso.find(t => t.id === 'hips')?.half ?? shouldersHalf
  const limbs = Object.fromEntries(Object.entries(body.limbs).map(([id, limb]) => [id, {
    length: limb.length * scale,
    widths: limb.widths.map(w => {
      const f = factor(w.id, s, age.child, age.width)
      return { v: w.v, half: w.half * f, ...(w.outer != null ? { outer: w.outer * f } : {}), ...(w.inner != null ? { inner: w.inner * f } : {}) }
    }),
  }])) as Figure['limbs']
  const base = at(body.neck.f)
  return {
    head: body.head, below,
    neck: { top: body.head.chin - (body.head.chin - body.head.top) * 0.24, base, half: body.neck.half * factor('neck', s, age.child, age.width) },
    torso, crotch: torso[torso.length - 1]?.y ?? at(0.45),
    shoulder: [100 + shouldersHalf * body.shoulder.u, at(body.shoulder.f)],
    hip: [100 + hipsHalf * body.hip.u, at(body.hip.f)],
    limbs, landmarks: body.landmarks,
  }
}

// The half width of a list of stations at a place along it (eased between them): the limb's own, or that of one of its sides (1 the outer, -1 the inner).
export function widthAt(widths: Width[], v: number, side: 1 | -1 | 0 = 0): number {
  if (widths.length === 0) return 0
  const of = (w: Width) => (side > 0 ? w.outer ?? w.half : side < 0 ? w.inner ?? w.half : w.half)
  if (v <= widths[0].v) return of(widths[0])
  for (let i = 1; i < widths.length; i += 1) {
    if (v <= widths[i].v) {
      const u = (v - widths[i - 1].v) / ((widths[i].v - widths[i - 1].v) || 1)
      return lerp(of(widths[i - 1]), of(widths[i]), (1 - Math.cos(u * Math.PI)) / 2)
    }
  }
  return of(widths[widths.length - 1])
}

// The torso's half width at a height.
export function torsoWidth(F: Figure, y: number): number {
  return widthAt([{ v: F.neck.base, half: F.torso[0]?.half ?? F.neck.half }, ...F.torso.map(t => ({ v: t.y, half: t.half }))], y)
}

// ---- the trunk ----
// A pose moves the trunk as well as the limbs: the line of the shoulders and the line of the hips each tilt, the trunk leans above the waist, and the whole body
// shifts over a foot. The trunk is a rib cage and a pelvis with a soft waist between them, so a height takes the hips' tilt at the hips, the shoulders' from the
// chest up, and something between at the waist. A shoulder rides up when its arm is raised (the arm does two thirds of the turn and the shoulder the rest, after
// the first thirty degrees). The head stays on the neck.
export interface Trunk {
  // A place `x` units right of the trunk's middle at the height `y` it has standing.
  at: (x: number, y: number) => Pt
  // A place of the standing head and neck, moved with the neck's base and tilted.
  head: (p: Pt) => Pt
  headTilt: number
  // How far each shoulder has risen.
  rise: { R: number; L: number }
  // Whether the pose moves the trunk at all (a pose that does not draws exactly as the standing body).
  moved: boolean
}
const smooth = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x) }
const rad = (deg: number) => (deg * Math.PI) / 180

export function trunkOf(F: Figure, pose?: CreatorPose): Trunk {
  const t = pose?.torso ?? {}
  const tS = t.shoulders ?? 0, tH = t.hips ?? 0, lean = t.lean ?? 0, shift = t.shift ?? 0
  const st = (id: string) => F.torso.find(s => s.id === id)
  const hipsY = st('hips')?.y ?? F.crotch, chestY = st('chest')?.y ?? lerp(F.neck.base, F.crotch, 0.2)
  const topY = st('shoulders')?.y ?? F.neck.base, half = st('shoulders')?.half ?? 40
  const jx = F.shoulder[0] - 100
  const riseOf = (S: 'R' | 'L') => {
    const a = Math.abs((pose?.angles as Record<string, number> | undefined)?.[`shoulder${S}`] ?? STANDING.shoulder)
    return Math.sin(rad(clamp((a - 30) / 3, 0, 46))) * jx * 0.92
  }
  const rise = { R: riseOf('R'), L: riseOf('L') }
  const headTilt = t.head ?? -tS * 0.35 + lean * 0.5
  const moved = tS !== 0 || tH !== 0 || lean !== 0 || shift !== 0 || headTilt !== 0 || rise.R > 0 || rise.L > 0
  // How much of the upper body's lean and tilt a height has: none at the hips, all of it from the chest up.
  const up = (y: number) => smooth((hipsY - y) / ((hipsY - chestY) || 1))
  // The middle line leans from the hips up: the sum of the lean below each height, kept as a table.
  const N = 40, y0 = F.head.top - 40
  const table: number[] = [100 + shift]
  for (let i = 1; i <= N; i += 1) {
    const a = lerp(hipsY, y0, (i - 1) / N), b = lerp(hipsY, y0, i / N)
    table.push(table[i - 1] + Math.tan(rad(lean * up((a + b) / 2))) * (a - b))
  }
  const cx = (y: number) => {
    if (y >= hipsY || lean === 0) return 100 + shift
    const f = clamp((hipsY - y) / (hipsY - y0), 0, 1) * N, i = Math.min(N - 1, Math.floor(f))
    return lerp(table[i], table[i + 1], f - i)
  }
  const at = (x: number, y: number): Pt => {
    if (!moved) return [100 + x, y]
    const a = rad(lerp(tH, tS, up(y)))
    let px = cx(y) + x * Math.cos(a), py = y + x * Math.sin(a)
    const r = x >= 0 ? rise.R : rise.L
    if (r > 0) {
      // The shoulder's end rises, and comes in a little: most at its tip, nothing at the neck or below the armpit.
      const lift = r * smooth((Math.abs(x) - half * 0.3) / (half * 0.55)) * (1 - smooth((y - (topY - 6)) / ((chestY + 16 - (topY - 6)) || 1)))
      py -= lift
      px -= Math.sign(x) * lift * 0.3
    }
    return [px, py]
  }
  const base = at(0, F.neck.base)
  const dx = base[0] - 100, dy = base[1] - F.neck.base
  const pivot: Pt = [100, F.head.chin + (F.head.chin - F.head.top) * 0.11]
  const sin = Math.sin(rad(headTilt)), cos = Math.cos(rad(headTilt))
  const head = (p: Pt): Pt => {
    if (!moved) return p
    const x = p[0] - pivot[0], y = p[1] - pivot[1]
    return [pivot[0] + x * cos - y * sin + dx, pivot[1] + x * sin + y * cos + dy]
  }
  return { at, head, headTilt, rise, moved }
}

// ---- the skeleton ----
export interface Side { shoulder: Pt; elbow: Pt; wrist: Pt; fingertips: Pt; hip: Pt; knee: Pt; ankle: Pt; toe: Pt }
export interface Skeleton { R: Side; L: Side }

// Standing: the arms hang a little out from the body, the legs straight.
export const STANDING: Record<string, number> = { shoulder: 9, elbow: 5, wrist: 3, hip: -3.2, knee: -0.6, ankle: 0 }

const go = (a: Pt, len: number, deg: number, k: number): Pt => {
  const rad = (deg * Math.PI) / 180
  return [a[0] + k * Math.sin(rad) * len, a[1] + Math.cos(rad) * len]
}

export function skeletonOf(F: Figure, pose?: CreatorPose, trunk: Trunk = trunkOf(F, pose)): Skeleton {
  const side = (k: 1 | -1): Side => {
    const S = k === 1 ? 'R' : 'L'
    const angle = (j: string) => (pose?.angles as Record<string, number> | undefined)?.[`${j}${S}`] ?? STANDING[j]
    const reach = (j: string) => (pose?.reach as Record<string, number> | undefined)?.[`${j}${S}`] ?? 1
    const shoulder = trunk.at(k * (F.shoulder[0] - 100), F.shoulder[1])
    const elbow = go(shoulder, F.limbs.upperArm.length * reach('shoulder'), angle('shoulder'), k)
    const wrist = go(elbow, F.limbs.foreArm.length * reach('elbow'), angle('elbow'), k)
    const fingertips = go(wrist, F.limbs.hand.length * reach('wrist'), angle('wrist'), k)
    const hip = trunk.at(k * (F.hip[0] - 100), F.hip[1])
    const knee = go(hip, F.limbs.thigh.length * reach('hip'), angle('hip'), k)
    const ankle = go(knee, F.limbs.shin.length * reach('knee'), angle('knee'), k)
    const toe = go(ankle, F.limbs.foot.length * reach('ankle'), angle('ankle'), k)
    return { shoulder, elbow, wrist, fingertips, hip, knee, ankle, toe }
  }
  return { R: side(1), L: side(-1) }
}
