import type { CreatorBody, CreatorBodySliders, CreatorPose } from '../../../../../api/types'
import { clamp, lerp, type Pt } from './geometry'

// The base body made into a look's body (the figure), how a pose moves its trunk (the trunk), and where its joints are in a pose (the skeleton).
//
// A body varies along its real lines (FG2), not by one build: its **height** is mostly in its legs (the head keeps its size, so a tall body is more heads tall);
// its **weight** fills the face, the neck, the upper arms and the thighs as well as the middle, and **sits** where a body carries it; **muscle** is its own line,
// and so is the **frame** (the shoulders' and the hips' breadth); a **child** has a child's own proportions at each age, and an **old** body is shorter in the trunk
// and bent, its shoulders narrower, its weight in the middle and its limbs thinner. Short stature is an adult's body, short-limbed or small in every measure.
// The head never stretches: a body is drawn in units of its own head (92 from crown to chin), so a child, whose head is smaller, has more units to a centimetre.

// An adult's head from crown to chin, in centimetres; and the average adult's height (seven and a half heads), which the base body is drawn at.
export const ADULT_HEAD_CM = 22.7
export const AVERAGE_CM = 170.25

export interface Age {
  id: string
  name: string
  child: boolean
  // How tall a body of this age is, about, and its head from crown to chin (both in centimetres).
  cm: number
  headCm: number
  // A child's own proportions: the legs' share of the height, the arms for the height, and each width across in centimetres (a child is not an adult made small).
  legShare?: number
  arms?: number
  wide?: Record<string, number>
  // An older body: how far it stoops, its shoulders' breadth, its limbs' thinness, its legs for its height (the trunk is what shortens) and how much of its
  // weight has moved to the middle.
  stoop?: number
  shoulders?: number
  limbs?: number
  legs?: number
  middle?: number
}
const kid = (shoulders: number, chest: number, waist: number, belly: number, hips: number, thigh: number, knee: number, calf: number, ankle: number, arm: number, fore: number, wrist: number, neck: number) =>
  ({ shoulders, chest, waist, belly, hips, thigh, knee, calf, ankle, arm, fore, wrist, neck })
export const AGES: Age[] = [
  { id: 'infant', name: 'Infant', child: true, cm: 70, headCm: 16.8, legShare: 0.33, arms: 0.84, wide: kid(18.5, 16, 16.2, 17.4, 16, 8.8, 5.8, 6.2, 4.2, 5.2, 4.7, 3.3, 6.2) },
  { id: 'toddler', name: 'Toddler', child: true, cm: 86, headCm: 18.6, legShare: 0.36, arms: 0.88, wide: kid(22, 18, 18, 19.5, 18.5, 9.8, 6.6, 6.8, 4.6, 5.8, 5.2, 3.6, 6.6) },
  { id: 'child', name: 'Child', child: true, cm: 127, headCm: 20.7, legShare: 0.445, arms: 0.975, wide: kid(29.75, 22.5, 20.65, 21.65, 23.25, 11.8, 8.1, 8.3, 5.5, 6.3, 5.6, 4, 7.8) },
  { id: 'teen', name: 'Teen', child: false, cm: 160, headCm: 22, legShare: 0.475, wide: kid(37.5, 27.5, 24, 26, 30, 14.4, 9.6, 10, 6.4, 7.6, 6.6, 4.8, 9.4) },
  { id: 'young', name: 'Young adult', child: false, cm: AVERAGE_CM, headCm: ADULT_HEAD_CM },
  { id: 'adult', name: 'Adult', child: false, cm: AVERAGE_CM, headCm: ADULT_HEAD_CM },
  { id: 'middle', name: 'Middle-aged', child: false, cm: AVERAGE_CM, headCm: ADULT_HEAD_CM },
  { id: 'older', name: 'Older', child: false, cm: 168, headCm: ADULT_HEAD_CM, stoop: 0.45, shoulders: 0.97, limbs: 0.95, legs: 1.015, middle: 0.3 },
  { id: 'elderly', name: 'Elderly', child: false, cm: 164, headCm: ADULT_HEAD_CM, stoop: 1, shoulders: 0.93, limbs: 0.9, legs: 1.03, middle: 0.6 },
]
export const ageOf = (id: string): Age => AGES.find(a => a.id === id) ?? AGES[5]
// A grown body (a young adult or older): the one a stature and a pregnancy are drawn on. A child's and a teenager's proportions are their age's own.
export const grownAt = (age: string): boolean => !ageOf(age).wide

// Short stature, drawn as an adult: short-limbed (the trunk and the head of nearly full size, the limbs short, most of all the upper arm and the thigh), or
// small in every measure.
interface Stature { cm: number; headCm: number; legShare?: number; arms?: number; rootShort?: number; frameAs?: number; bow?: number; hand?: number }
const STATURES: Record<string, Stature> = {
  shortLimbed: { cm: 128, headCm: 23.8, legShare: 0.355, arms: 0.8, rootShort: 0.3, frameAs: 160, bow: 2.5, hand: 0.82 },
  small: { cm: 132, headCm: 21.8 },
}
const statureOf = (s: CreatorBodySliders, age: Age): Stature | undefined => (age.wide || !s.stature || s.stature === 'average' ? undefined : STATURES[s.stature])

export const AVERAGE_BODY: CreatorBodySliders = { height: 0, build: 0, chest: 0, age: 'adult', neck: 1, shoulders: 1, waist: 1, hips: 1, thighs: 1, calves: 1 }

// How tall a body may be at its age and stature (centimetres), and how tall one of no other height is.
export function heightRange(s: Pick<CreatorBodySliders, 'age' | 'stature'>): { min: number; max: number; typical: number } {
  const age = ageOf(s.age)
  const typical = statureOf(s as CreatorBodySliders, age)?.cm ?? age.cm
  return { min: Math.round(typical * 0.82), max: Math.round(typical * 1.205), typical }
}
// A body's height in centimetres: its own, or (a look from before FG2) what its height slider drew: half a head either way for an adult.
export function cmOf(s: CreatorBodySliders): number {
  const { min, max, typical } = heightRange(s)
  if (s.cm != null) return clamp(s.cm, min, max)
  const h = clamp(s.height, -1, 1)
  return ageOf(s.age).wide || typical !== ageOf(s.age).cm ? typical * (1 + 0.07 * h) : typical + h * ADULT_HEAD_CM * 0.5
}
// A body's weight, from -1 (very slight) to 2 (very heavy): its own, or (a look from before FG2) its build.
export function weightOf(s: CreatorBodySliders): number {
  if (s.weight != null) return clamp(s.weight, -1, 2)
  const b = clamp(s.build, -1, 1)
  return b >= 0 ? b * 1.1 : b * 0.85
}

// What a unit of weight adds to each half width (in the average adult's units: 4 are a centimetre), what a unit of thinness takes, and what muscle adds.
const GAIN: Record<string, number> = { shoulders: 4, chest: 8, bust: 9, ribs: 11, waist: 15, belly: 15.5, hips: 12.5, crotch: 11, thigh: 9, knee: 3, calf: 4, ankle: 1, arm: 5.5, elbow: 2.2, fore: 2.6, wrist: 0.8, neck: 4 }
const LOSS: Record<string, number> = { shoulders: 3, chest: 4, bust: 4, ribs: 4, waist: 6, belly: 9, hips: 5, crotch: 5, thigh: 6, knee: 1.5, calf: 3, ankle: 0.6, arm: 3.5, elbow: 1, fore: 1.6, wrist: 0.4, neck: 1.5 }
const MUSCLE: Record<string, number> = { shoulders: 6, chest: 4, bust: 2, ribs: 5, waist: 1.5, thigh: 5, calf: 4, arm: 5, elbow: 1, fore: 3, neck: 3 }
// Where the weight sits: each place's share of the gain.
const SITS: Record<string, Record<string, number>> = {
  even: {},
  middle: { belly: 1.35, waist: 1.3, ribs: 1.15, hips: 0.8, crotch: 0.8, thigh: 0.65, calf: 0.65, bust: 1.1 },
  hips: { hips: 1.6, crotch: 1.6, thigh: 1.6, calf: 1.2, belly: 0.9, waist: 0.6, ribs: 0.5, chest: 0.5, bust: 0.6, arm: 0.7, shoulders: 0.3, neck: 0.6 },
  chestHips: { bust: 1.5, chest: 1.2, hips: 1.4, crotch: 1.3, thigh: 1.2, waist: 0.4, ribs: 0.6, belly: 0.65 },
  top: { shoulders: 1.6, chest: 1.5, bust: 1.3, ribs: 1.2, arm: 1.5, neck: 1.4, belly: 1.1, hips: 0.6, crotch: 0.6, thigh: 0.6 },
}
// The average adult's half width of each part of a limb, which a limb's own widths are shares of.
const LIMB: Record<string, number> = { arm: 18, elbow: 14.3, fore: 16.6, wrist: 10.6, hand: 10.75, thigh: 34, knee: 20, calf: 23.4, ankle: 12.6, foot: 12.6 }
// The widths a slider of the look still sets by itself (the shoulders' and the hips' sliders are the frame).
const SLIDER: Record<string, 'neck' | 'waist' | 'thighs' | 'calves'> = { neck: 'neck', waist: 'waist', thigh: 'thighs', calf: 'calves' }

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
  // The body's height, and how many centimetres one of its units is (figures side by side at their true heights are each scaled by it).
  cm: number
  unit: number
  // How full the weight makes the face (none for a body of no extra weight).
  jaw: number
  // (FG4) The forms that show under close cloth: how full the chest is (0 to 1), how much extra weight the body carries (0 to 2), a pregnancy (0 to 1).
  forms: { chest: number; fat: number; pregnant: number }
  // How the limbs hang when the body stands (degrees out from straight down): far enough out that the arms lie beside the body, not inside it.
  hang: Record<string, number>
}

// Standing, on the average body: the arms hang a little out from the body, the legs straight.
export const STANDING: Record<string, number> = { shoulder: 9, elbow: 5, wrist: 3, hip: -3.2, knee: -0.6, ankle: 0 }

export function figureOf(body: CreatorBody, sliders: Partial<CreatorBodySliders> = {}): Figure {
  const s = { ...AVERAGE_BODY, ...sliders }
  const age = ageOf(s.age), child = age.wide, st = statureOf(s, age)
  const H = body.head.chin - body.head.top
  const cm = cmOf(s), headCm = st?.headCm ?? age.headCm
  // Centimetres to a unit; and how many of this body's units an average adult's unit is.
  const unit = headCm / H, ku = ADULT_HEAD_CM / headCm
  const tall = cm / unit, below = tall - H
  const w = weightOf(s), m = clamp(s.muscle ?? 0, 0, 1), sits = s.sits && SITS[s.sits] ? s.sits : 'even'
  const thin = age.limbs ?? 1, soft = child ? 0.5 : 1
  // An adult's bones are broader the taller the adult is, a little less than in step; a child's widths are its age's own, wider for a taller child.
  const ws = Math.pow((st?.frameAs ?? cm) / AVERAGE_CM, 0.8) * ku
  const grown = child ? Math.pow(cm / age.cm, 0.8) : 1
  const fs = clamp(s.shoulders, 0.5, 1.5) * (age.shoulders ?? 1), fh = clamp(s.hips, 0.5, 1.5)
  const slider = (id: string) => (SLIDER[id] ? clamp(s[SLIDER[id]], 0.5, 1.5) : 1)
  const gain = (id: string): number => {
    if (w < 0) return (LOSS[id] ?? 0) * w
    // Where the weight sits matters less the more of it there is (a very heavy body is heavy everywhere); with age some of it moves to the middle.
    let own = SITS[sits][id] ?? 1
    if (sits === 'even' && age.middle) own = lerp(1, SITS.middle[id] ?? 1, age.middle)
    return (GAIN[id] ?? 0) * lerp(own, 1, clamp((w - 0.8) * 0.55, 0, 0.6)) * (w <= 1 ? w : 1 + (w - 1) * 1.05)
  }
  const more = (id: string) => (gain(id) + (MUSCLE[id] ?? 0) * m) * ku * soft
  const given = (id: string): number | undefined => (child?.[id] === undefined ? undefined : (child[id] / unit / 2) * grown)

  // ---- heights: the difference from the average is mostly in the legs ----
  const crotchF = body.torso[body.torso.length - 1]?.f ?? 0.448
  let trunk = body.below * crotchF * ku + 0.35 * ((cm - AVERAGE_CM) / unit), legs = below - trunk
  const legShare = st?.legShare ?? age.legShare
  if (legShare !== undefined) { legs = tall * legShare; trunk = below - legs }
  const legsBy = clamp(s.legs ?? 1, 0.9, 1.1) * (age.legs ?? 1)
  if (legsBy !== 1) { const d = legs * (legsBy - 1); legs += d; trunk -= d }
  // A stooped body's head is lower on its shoulders.
  const stoop = age.stoop ?? 0, lift = stoop * 7 * ku
  const at = (f: number) => body.head.chin - lift + trunk * (f / crotchF)

  // ---- the torso's widths ----
  const frame = (id: string): number => {
    if (id === 'shoulders') return fs
    if (id === 'chest' || id === 'bust' || id === 'ribs') return 1 + (fs - 1) * 0.6
    if (id === 'hips' || id === 'crotch') return fh
    if (id === 'belly') return 1 + (fh - 1) * 0.6
    return 1 + (fh - 1) * 0.3 + (fs - 1) * 0.3
  }
  const halves = new Map<string, number>()
  for (const t of body.torso) halves.set(t.id, ((given(t.id) ?? t.half * ws) * frame(t.id) + more(t.id)) * slider(t.id))
  const half = (id: string, or = 40) => halves.get(id) ?? or
  if (child) {
    // (A child's bust, ribs and crotch are between the widths its age gives.)
    halves.set('bust', half('chest') * 0.965)
    halves.set('ribs', lerp(half('chest'), half('waist'), 0.5))
    halves.set('crotch', half('hips') * 0.92)
  }
  if (s.chest > 0) halves.set('bust', half('bust') + clamp(s.chest, 0, 1) * 6 * ku * (child ? 0.4 : 1))
  const pregnant = child ? 0 : clamp(s.pregnant ?? 0, 0, 1)
  if (pregnant > 0) for (const [id, by] of [['belly', 17], ['waist', 15], ['hips', 4], ['ribs', 5]] as const) halves.set(id, half(id) + pregnant * by * ku)
  const torso = body.torso.map(t => ({ id: t.id, y: at(t.f), half: half(t.id) }))
  const shouldersHalf = half('shoulders'), hipsHalf = half('hips', shouldersHalf)
  const base = (id: string) => body.torso.find(t => t.id === id)?.half ?? 40

  // ---- the joints ----
  const neckHalf = ((given('neck') ?? body.neck.half * ws) + more('neck')) * slider('neck')
  const shoulder: Pt = [
    100 + (child ? shouldersHalf * 0.84 : body.shoulder.u * base('shoulders') * fs * ws + (m * 1.5 + Math.max(0, w) * 2.2) * ku),
    at(body.shoulder.f) + stoop * 5 * ku,
  ]
  const hipX = child ? hipsHalf * 0.5 : body.hip.u * base('hips') * fh * ws + Math.max(0, w) * 1.5 * ku
  const hip: Pt = [100 + hipX, at(body.hip.f)]

  // ---- the limbs' lengths ----
  const L = body.limbs, rootShort = st?.rootShort ?? 0
  const armK = (cm / AVERAGE_CM) * (st?.arms ?? age.arms ?? 1) * ku
  const footK = Math.pow(cm / AVERAGE_CM, 0.8) * ku
  // (The legs take what is left of the height under the hips, less the foot, as on the base body.)
  const footDrop = (body.below * (1 - body.hip.f) - (L.thigh.length + L.shin.length)) * footK
  const legLen = Math.max(20, body.head.chin + below - footDrop - hip[1])
  const thighShare = (L.thigh.length / (L.thigh.length + L.shin.length)) * (rootShort ? 0.9 : 1)
  const length: Record<LimbId, number> = {
    upperArm: L.upperArm.length * armK * (1 - rootShort), foreArm: L.foreArm.length * armK * (1 - rootShort * 0.45),
    hand: L.hand.length * armK * (st?.hand ?? 1) * (rootShort ? 1.18 : 1),
    thigh: legLen * thighShare, shin: legLen * (1 - thighShare), foot: L.foot.length * footK,
  }

  // ---- how the legs stand: heavy thighs meet, and the legs fall straighter from them ----
  const bow = st?.bow ?? 0
  const hang: Record<string, number> = {
    ...STANDING,
    hip: STANDING.hip + Math.max(0, w) * 3 * soft + (sits === 'hips' ? 0.8 : 0) + bow,
    knee: STANDING.knee + Math.max(0, w) * 1.1 * soft - bow * 1.6,
  }

  // ---- the limbs' widths: each a share of its part's, by the frame, the weight and the muscle ----
  const part = (id: string): number => {
    const ref = LIMB[id] ?? 15
    let h: number
    if (id === 'hand') h = ref * (child ? footK * 1.06 : ws) * (1 + Math.max(0, w) * 0.06) * (rootShort ? 1.12 : 1)
    else if (id === 'foot') h = (given('ankle') ?? ref * ws * thin) + more('ankle')
    else if (id === 'elbow' && child) h = (given('arm') ?? ref) * 0.8 + more(id)
    else h = (given(id) ?? ref * ws * thin) + more(id)
    return (h / ref) * slider(id)
  }
  const thighAxis = (v: number) => hipX + Math.sin((hang.hip * Math.PI) / 180) * length.thigh * v
  const limbs = Object.fromEntries((Object.keys(L) as LimbId[]).map(id => [id, {
    length: length[id],
    widths: L[id].widths.map(wd => {
      const f = part(wd.id)
      let outer = (wd.outer ?? wd.half) * f, inner = (wd.inner ?? wd.half) * f
      // Weight hangs on the inside of the upper arm.
      if (wd.id === 'arm' && wd.v > 0.3 && wd.v < 0.8) inner += Math.max(0, w) * 2.2 * ku * soft
      if (id === 'thigh') {
        // The thigh's top reaches the hips' width; and the thighs do not pass through each other.
        if (wd.v === 0) outer = Math.max(outer, hipsHalf - hipX)
        inner = Math.min(inner, thighAxis(wd.v) + 0.5)
      }
      return { v: wd.v, half: wd.half * f, outer, inner }
    }),
  }])) as Figure['limbs']

  const F: Figure = {
    head: body.head, below,
    neck: { top: body.head.chin - H * 0.24, base: at(body.neck.f), half: neckHalf },
    torso, crotch: torso[torso.length - 1]?.y ?? at(0.45),
    shoulder, hip, limbs, landmarks: body.landmarks,
    cm, unit, jaw: clamp(Math.max(0, w) * soft, 0, 1.6), hang,
    forms: { chest: child ? 0 : clamp(s.chest, 0, 1), fat: Math.max(0, w) * soft, pregnant },
  }
  // ---- how the arms hang: out far enough that the elbow clears the ribs and the wrist the hips ----
  const rad = (d: number) => (d * Math.PI) / 180
  const jx = shoulder[0] - 100
  const elbowAt = (a: number): Pt => [jx + Math.sin(rad(a)) * length.upperArm, shoulder[1] + Math.cos(rad(a)) * length.upperArm]
  let sh = STANDING.shoulder
  while (sh < 32 && elbowAt(sh)[0] - widthAt(limbs.upperArm.widths, 1, -1) - (torsoWidth(F, elbowAt(sh)[1]) - 4) < 0) sh += 0.5
  const [ex, ey] = elbowAt(sh)
  const clear = (a: number) => {
    const wx = ex + Math.sin(rad(a)) * length.foreArm, wy = ey + Math.cos(rad(a)) * length.foreArm
    const side = Math.max(torsoWidth(F, wy), wy > hip[1] ? hipX + widthAt(limbs.thigh.widths, clamp((wy - hip[1]) / length.thigh, 0, 1), 1) : 0)
    return wx - widthAt(limbs.foreArm.widths, 1, -1) - (side - 3)
  }
  let el = sh - (STANDING.shoulder - STANDING.elbow)
  while (el < sh + 14 && clear(el) < 0) el += 0.5
  hang.shoulder = sh
  hang.elbow = el
  hang.wrist = el - (STANDING.elbow - STANDING.wrist)
  return F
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
// the first thirty degrees). The head stays on the neck. (R2) Both shoulders can be raised (a shrug, a flinch) or dropped (a slump) by the pose's `raise`.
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

// How far a whole `raise` lifts a shoulder's end, as a share of the shoulder joint's distance from the middle.
const RAISE = 0.42
export function trunkOf(F: Figure, pose?: CreatorPose): Trunk {
  const t = pose?.torso ?? {}
  const tS = t.shoulders ?? 0, tH = t.hips ?? 0, lean = t.lean ?? 0, shift = t.shift ?? 0, raise = t.raise ?? 0
  const st = (id: string) => F.torso.find(s => s.id === id)
  const hipsY = st('hips')?.y ?? F.crotch, chestY = st('chest')?.y ?? lerp(F.neck.base, F.crotch, 0.2)
  const topY = st('shoulders')?.y ?? F.neck.base, half = st('shoulders')?.half ?? 40
  const jx = F.shoulder[0] - 100
  const riseOf = (S: 'R' | 'L') => {
    const a = Math.abs((pose?.angles as Record<string, number> | undefined)?.[`shoulder${S}`] ?? STANDING.shoulder)
    return Math.sin(rad(clamp((a - 30) / 3, 0, 46))) * jx * 0.92 + raise * jx * RAISE
  }
  const rise = { R: riseOf('R'), L: riseOf('L') }
  const headTilt = t.head ?? -tS * 0.35 + lean * 0.5
  const moved = tS !== 0 || tH !== 0 || lean !== 0 || shift !== 0 || headTilt !== 0 || rise.R !== 0 || rise.L !== 0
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
    if (r !== 0) {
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

const go = (a: Pt, len: number, deg: number, k: number): Pt => {
  const rad = (deg * Math.PI) / 180
  return [a[0] + k * Math.sin(rad) * len, a[1] + Math.cos(rad) * len]
}

export function skeletonOf(F: Figure, pose?: CreatorPose, trunk: Trunk = trunkOf(F, pose)): Skeleton {
  const side = (k: 1 | -1): Side => {
    const S = k === 1 ? 'R' : 'L'
    // A joint the pose leaves out hangs as this body's does. One it gives was set on the average body: where it is near hanging, it is carried out by as much
    // as this body hangs further out (a heavy body's arms beside it, not inside it); a limb the pose raises is as the pose says.
    const angle = (j: string) => {
      const own = F.hang[j] ?? STANDING[j], given = (pose?.angles as Record<string, number> | undefined)?.[`${j}${S}`]
      if (given === undefined) return own
      const near = 1 - smooth((Math.abs(given - STANDING[j]) - 15) / 25)
      return given + (own - STANDING[j]) * near
    }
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
