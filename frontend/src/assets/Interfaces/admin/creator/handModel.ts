import type { CharacterLibrary, CreatorFinger, CreatorFingerId, CreatorHandShape, CreatorPose, CreatorThumb } from '../../../../api/types'
import type { Pt } from '../../writer/characters/creator/geometry'
import { handJoints, RESTING, type Digit, type HandView } from '../../writer/characters/creator/hand'

// Hand shapes in the Designer (FG5), pure. A hand shape keeps how far each joint of a hand is bent (22 values). The editor bends a digit as a hand does, by two
// sliders: its curl (every joint of it together, each by the same share of its full bend, so a finger closes as one) and its spread (a finger's from where it
// lies flat; the thumb's swing out from the first finger). Each joint's own slider is under More. A fingertip can be dragged on the picture too: the digit's
// curl and spread are found that put its tip nearest the pointer, in the view it is seen in (what a view cannot show stays as it was).

export const DIGITS: Digit[] = ['thumb', 'index', 'middle', 'ring', 'little']
export const DIGIT_NAMES: Record<Digit, string> = { thumb: 'Thumb', index: 'First finger', middle: 'Middle finger', ring: 'Ring finger', little: 'Little finger' }
// What each joint can do, in degrees (as the library keeps them: `CREATOR_FINGER_JOINTS` and `CREATOR_THUMB_JOINTS` in schema.py).
export const FINGER_JOINTS = { mcp: [-30, 100], pip: [-10, 120], dip: [-10, 90], spread: [-30, 30] } as const
export const THUMB_JOINTS = { out: [-20, 90], fwd: [-20, 100], mcp: [-20, 80], ip: [-30, 100], twist: [-180, 180] } as const
export type FingerJoint = keyof typeof FINGER_JOINTS
export type ThumbJoint = keyof typeof THUMB_JOINTS
export const JOINT_NAMES: Record<FingerJoint | ThumbJoint, string> = {
  mcp: 'Knuckle', pip: 'Middle joint', dip: 'End joint', spread: 'Spread', out: 'Out from the first finger', fwd: 'Out of the palm', ip: 'End joint', twist: 'Turned to the fingers',
}
// A digit wholly curled: how far each of its joints is bent then.
const FULL: Record<'mcp' | 'pip' | 'dip', number> = { mcp: 90, pip: 105, dip: 60 }
const THUMB_FULL: Record<'mcp' | 'ip', number> = { mcp: 60, ip: 80 }
// The curl slider's ends (a little past straight, a little past a fist).
export const CURL = { min: -0.1, max: 1.1 }

const r1 = (n: number) => Math.round(n * 10) / 10 || 0
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const isThumb = (d: Digit): d is 'thumb' => d === 'thumb'

// A joint of a digit set (held within what it can do; a spread or a twist of nothing is left out, as the starter set writes them).
export function setJoint(shape: CreatorHandShape, digit: Digit, joint: FingerJoint | ThumbJoint, value: number): CreatorHandShape {
  if (isThumb(digit)) {
    const range = THUMB_JOINTS[joint as ThumbJoint]
    if (!range) return shape
    const thumb = { ...shape.thumb, [joint]: r1(clamp(value, range[0], range[1])) } as CreatorThumb
    if (joint === 'twist' && thumb.twist === 0) delete thumb.twist
    return { ...shape, thumb }
  }
  const range = FINGER_JOINTS[joint as FingerJoint]
  if (!range) return shape
  const finger = { ...shape[digit], [joint]: r1(clamp(value, range[0], range[1])) } as CreatorFinger
  if (joint === 'spread' && finger.spread === 0) delete finger.spread
  return { ...shape, [digit]: finger }
}
export function jointOf(shape: CreatorHandShape, digit: Digit, joint: FingerJoint | ThumbJoint): number {
  return ((isThumb(digit) ? shape.thumb : shape[digit]) as unknown as Record<string, number | undefined>)[joint] ?? 0
}

// How far a digit is curled: 0 straight, 1 wholly curled (the mean of its joints, each as a share of its full bend).
export function curlOf(shape: CreatorHandShape, digit: Digit): number {
  if (isThumb(digit)) return (shape.thumb.mcp / THUMB_FULL.mcp + shape.thumb.ip / THUMB_FULL.ip) / 2
  const f = shape[digit]
  return (f.mcp / FULL.mcp + f.pip / FULL.pip + f.dip / FULL.dip) / 3
}
// A digit curled to `curl`: each of its joints bends by the same share of its full bend more (or less), so what one joint is bent more than another stays.
export function setCurl(shape: CreatorHandShape, digit: Digit, curl: number): CreatorHandShape {
  const by = clamp(curl, CURL.min, CURL.max) - curlOf(shape, digit)
  if (Math.abs(by) < 1e-6) return shape
  let next = shape
  if (isThumb(digit)) for (const j of ['mcp', 'ip'] as const) next = setJoint(next, digit, j, shape.thumb[j] + THUMB_FULL[j] * by)
  else for (const j of ['mcp', 'pip', 'dip'] as const) next = setJoint(next, digit, j, shape[digit][j] + FULL[j] * by)
  return next
}
// A digit's spread: a finger's from where it lies flat (toward the little finger); the thumb's swing out from the first finger.
export const spreadOf = (shape: CreatorHandShape, digit: Digit): number => (isThumb(digit) ? shape.thumb.out : shape[digit].spread ?? 0)
export const setSpread = (shape: CreatorHandShape, digit: Digit, value: number): CreatorHandShape => setJoint(shape, digit, isThumb(digit) ? 'out' : 'spread', value)
export const spreadRange = (digit: Digit): readonly [number, number] => (isThumb(digit) ? THUMB_JOINTS.out : FINGER_JOINTS.spread)
// How far the palm is cupped (0 to 1; none is left out).
export function setCup(shape: CreatorHandShape, cup: number): CreatorHandShape {
  const c = Math.round(clamp(cup, 0, 1) * 100) / 100
  const { cup: _was, ...rest } = shape
  return c === 0 ? rest : { ...rest, cup: c }
}

// ---- the views ----
// The four sides a hand is looked at from in the editor (its turn about its own length, as a pose's hand has it).
export const HAND_VIEWS = [
  { id: 'back', name: 'The back', turn: 0 }, { id: 'thumb', name: 'The thumb’s side', turn: 90 }, { id: 'palm', name: 'The palm', turn: 180 }, { id: 'little', name: 'The little finger’s side', turn: -90 },
] as const
export type HandViewId = typeof HAND_VIEWS[number]['id']
// The editor's picture of a hand: upright, its wrist at the bottom of a box 26 centimetres square (ten units to a centimetre).
export const HAND_BOX = { x: 0, y: 0, w: 260, h: 260 }
export function editorView(turn: number, tip = 0): HandView {
  return { wrist: [130, 238], toward: [130, 38], k: 1, scale: 10, turn, tip }
}
export const tipOf = (shape: CreatorHandShape, digit: Digit, view: HandView): Pt => { const j = handJoints(shape, view)[digit]; return j[j.length - 1] }

// ---- dragging a fingertip ----
// The digit bent so its tip is as near `at` as its curl and its spread can bring it in this view (the thumb also by its swing out of the palm). A flat picture
// cannot say how deep a place is, so the least change that does it is taken: what the view cannot show stays where it is.
export function dragTip(shape: CreatorHandShape, digit: Digit, view: HandView, at: Pt): CreatorHandShape {
  type Param = { get: (s: CreatorHandShape) => number; set: (s: CreatorHandShape, v: number) => CreatorHandShape; lo: number; hi: number; unit: number }
  const [sLo, sHi] = spreadRange(digit)
  const params: Param[] = [
    { get: s => curlOf(s, digit), set: (s, v) => setCurl(s, digit, v), lo: CURL.min, hi: CURL.max, unit: 1 },
    { get: s => spreadOf(s, digit), set: (s, v) => setSpread(s, digit, v), lo: sLo, hi: sHi, unit: 60 },
  ]
  if (isThumb(digit)) params.push({ get: s => s.thumb.fwd, set: (s, v) => setJoint(s, 'thumb', 'fwd', v), lo: THUMB_JOINTS.fwd[0], hi: THUMB_JOINTS.fwd[1], unit: 120 })
  const start = params.map(p => p.get(shape))
  // How far the tip is from the pointer (units of the picture), and a little for each change, so of two ways to the same place the smaller is taken.
  const cost = (s: CreatorHandShape) => {
    const t = tipOf(s, digit, view)
    let c = Math.hypot(t[0] - at[0], t[1] - at[1]) / view.scale
    params.forEach((p, i) => { c += 0.25 * Math.abs(p.get(s) - start[i]) / p.unit })
    return c
  }
  let best = shape, bestCost = cost(shape)
  for (const step of [0.3, 0.12, 0.05, 0.02, 0.008]) {
    for (let pass = 0; pass < 3; pass += 1) {
      let moved = false
      for (const p of params) {
        for (const dir of [1, -1]) {
          const v = clamp(p.get(best) + dir * step * p.unit, p.lo, p.hi)
          const next = p.set(best, v), c = cost(next)
          if (c < bestCost - 1e-9) { best = next; bestCost = c; moved = true }
        }
      }
      if (!moved) break
    }
  }
  return best
}

// ---- the library's hand shapes ----
// The hand a pose's hand is in when it names none, or one the library no longer has: it cannot be taken out.
export const REST_ID = RESTING.id
function freeId(library: CharacterLibrary, stem: string): string {
  const ids = new Set(library.hands.map(h => h.id))
  if (!ids.has(stem)) return stem
  let n = 2
  while (ids.has(`${stem}${n}`)) n += 1
  return `${stem}${n}`
}
// A new hand shape (at rest, to start from), and a copy, under ids no hand shape has.
export const newHand = (library: CharacterLibrary): CreatorHandShape => ({ ...structuredClone(RESTING), id: freeId(library, 'hand'), name: 'New hand shape' })
export const copyOfHand = (library: CharacterLibrary, hand: CreatorHandShape): CreatorHandShape => ({ ...structuredClone(hand), id: freeId(library, `${hand.id}.copy`), name: `${hand.name} copy`.slice(0, 60) })
// The poses that name a hand shape.
export const posesUsing = (library: CharacterLibrary, id: string): CreatorPose[] => library.poses.filter(p => p.hands?.R?.shape === id || p.hands?.L?.shape === id)
export type { Digit } from '../../writer/characters/creator/hand'
export type FingerId = CreatorFingerId
