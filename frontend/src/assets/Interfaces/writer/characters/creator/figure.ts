import type { CreatorBody, CreatorBodySliders, CreatorPose } from '../../../../../api/types'
import { clamp, lerp, type Pt } from './geometry'

// The base body stretched by a look's sliders (the figure), and where its joints are in a pose (the skeleton). The head never stretches: the body below the chin is as many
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
export interface Width { v: number; half: number }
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
    widths: limb.widths.map(w => ({ v: w.v, half: w.half * factor(w.id, s, age.child, age.width) })),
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

// The half width of a list of stations at a place along it (eased between them).
export function widthAt(widths: Width[], v: number): number {
  if (widths.length === 0) return 0
  if (v <= widths[0].v) return widths[0].half
  for (let i = 1; i < widths.length; i += 1) {
    if (v <= widths[i].v) {
      const u = (v - widths[i - 1].v) / ((widths[i].v - widths[i - 1].v) || 1)
      return lerp(widths[i - 1].half, widths[i].half, (1 - Math.cos(u * Math.PI)) / 2)
    }
  }
  return widths[widths.length - 1].half
}

// The torso's half width at a height.
export function torsoWidth(F: Figure, y: number): number {
  return widthAt([{ v: F.neck.base, half: F.torso[0]?.half ?? F.neck.half }, ...F.torso.map(t => ({ v: t.y, half: t.half }))], y)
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

export function skeletonOf(F: Figure, pose?: CreatorPose): Skeleton {
  const side = (k: 1 | -1): Side => {
    const S = k === 1 ? 'R' : 'L'
    const angle = (j: string) => (pose?.angles as Record<string, number> | undefined)?.[`${j}${S}`] ?? STANDING[j]
    const reach = (j: string) => (pose?.reach as Record<string, number> | undefined)?.[`${j}${S}`] ?? 1
    const shoulder: Pt = [100 + k * (F.shoulder[0] - 100), F.shoulder[1]]
    const elbow = go(shoulder, F.limbs.upperArm.length * reach('shoulder'), angle('shoulder'), k)
    const wrist = go(elbow, F.limbs.foreArm.length * reach('elbow'), angle('elbow'), k)
    const fingertips = go(wrist, F.limbs.hand.length * reach('wrist'), angle('wrist'), k)
    const hip: Pt = [100 + k * (F.hip[0] - 100), F.hip[1]]
    const knee = go(hip, F.limbs.thigh.length * reach('hip'), angle('hip'), k)
    const ankle = go(knee, F.limbs.shin.length * reach('knee'), angle('knee'), k)
    const toe = go(ankle, F.limbs.foot.length * reach('ankle'), angle('ankle'), k)
    return { shoulder, elbow, wrist, fingertips, hip, knee, ankle, toe }
  }
  return { R: side(1), L: side(-1) }
}
