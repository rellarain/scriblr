import type { CharacterLibrary, CreatorFrontLimb, CreatorPose, CreatorPoseHand, CreatorTorsoMove } from '../../../../api/types'
import { STANDING, trunkOf, type Figure, type Skeleton } from '../../writer/characters/creator/figure'
import type { Pt } from '../../writer/characters/creator/geometry'
import { RESTING } from '../../writer/characters/creator/hand'

// Poses in the Designer (C5a), pure. A pose keeps, for each bone on each side, how far it swings out from hanging straight down (degrees, positive away from the
// middle) and how long it looks (its reach: less where it comes toward the viewer). Dragging the joint at a bone's end turns the bone about the joint it starts
// at: it keeps its length, the bones below it turn with it, and it bends from the bone above only as far as a body can.
// (FG5) A pose also moves the trunk (the shoulders' line, the hips' line, a lean, a shift, the head's own tilt), brings limbs in front of the body, and carries
// its hands (a hand shape for each, and how it is turned to the viewer): set here too.

export const BONES = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'] as const
export type Bone = typeof BONES[number]
export type BoneSide = 'R' | 'L'
type Joint = keyof Skeleton['R']
export interface BoneInfo { from: Joint; to: Joint; parent: Bone | null; child: Bone | null; min: number; max: number; name: string; plural: string; handle: string }
export const BONE_INFO: Record<Bone, BoneInfo> = {
  shoulder: { from: 'shoulder', to: 'elbow', parent: null, child: 'elbow', min: -40, max: 180, name: 'upper arm', plural: 'upper arms', handle: 'Elbow' },
  elbow: { from: 'elbow', to: 'wrist', parent: 'shoulder', child: 'wrist', min: -160, max: 30, name: 'forearm', plural: 'forearms', handle: 'Wrist' },
  wrist: { from: 'wrist', to: 'fingertips', parent: 'elbow', child: null, min: -80, max: 80, name: 'hand', plural: 'hands', handle: 'Fingertips' },
  hip: { from: 'hip', to: 'knee', parent: null, child: 'knee', min: -45, max: 110, name: 'thigh', plural: 'thighs', handle: 'Knee' },
  knee: { from: 'knee', to: 'ankle', parent: 'hip', child: 'ankle', min: -150, max: 30, name: 'shin', plural: 'shins', handle: 'Ankle' },
  ankle: { from: 'ankle', to: 'toe', parent: 'knee', child: null, min: -60, max: 60, name: 'foot', plural: 'feet', handle: 'Toes' },
}
export const REACH = { min: 0.2, max: 1.2 }

const key = (bone: Bone, side: BoneSide) => `${bone}${side}` as keyof CreatorPose['angles']
const r1 = (n: number) => Math.round(n * 10) / 10
const r2 = (n: number) => Math.round(n * 100) / 100
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const other = (side: BoneSide): BoneSide => (side === 'R' ? 'L' : 'R')

export const angleOf = (pose: CreatorPose, bone: Bone, side: BoneSide): number => pose.angles[key(bone, side)] ?? STANDING[bone]
export const reachOf = (pose: CreatorPose, bone: Bone, side: BoneSide): number => pose.reach?.[key(bone, side)] ?? 1
// How far a bone bends from the one above it (or swings from hanging, for an upper arm or a thigh).
export function bendOf(pose: CreatorPose, bone: Bone, side: BoneSide): number {
  const parent = BONE_INFO[bone].parent
  return angleOf(pose, bone, side) - (parent ? angleOf(pose, parent, side) : 0)
}

// The bones below one, in order.
function below(bone: Bone): Bone[] {
  const out: Bone[] = []
  for (let b = BONE_INFO[bone].child; b; b = BONE_INFO[b].child) out.push(b)
  return out
}

// A bone bent to `bend` (held within what a body can do); the bones below it turn with it. With the mirror on, the other side does the same.
export function bendBone(pose: CreatorPose, bone: Bone, side: BoneSide, bend: number, mirror = false): CreatorPose {
  const info = BONE_INFO[bone]
  const angles = { ...pose.angles }
  for (const s of mirror ? [side, other(side)] : [side]) {
    const parent = info.parent ? angleOf({ ...pose, angles }, info.parent, s) : 0
    const was = angleOf({ ...pose, angles }, bone, s)
    const now = parent + clamp(bend, info.min, info.max)
    const delta = now - was
    angles[key(bone, s)] = r1(now)
    for (const b of below(bone)) angles[key(b, s)] = r1(angleOf({ ...pose, angles }, b, s) + delta)
  }
  return { ...pose, angles }
}

// The bone whose end is dragged to a place on the figure: it points there from the joint it starts at.
export function aimBone(pose: CreatorPose, skeleton: Skeleton, bone: Bone, side: BoneSide, at: Pt, mirror = false): CreatorPose {
  const from = skeleton[side][BONE_INFO[bone].from]
  const k = side === 'R' ? 1 : -1
  const abs = (Math.atan2(k * (at[0] - from[0]), at[1] - from[1]) * 180) / Math.PI
  const parent = BONE_INFO[bone].parent ? angleOf(pose, BONE_INFO[bone].parent as Bone, side) : 0
  // The bend nearest the one it has (so a drag past straight up does not jump the other way round).
  let bend = abs - parent
  const was = bendOf(pose, bone, side)
  while (bend - was > 180) bend -= 360
  while (bend - was < -180) bend += 360
  return bendBone(pose, bone, side, bend, mirror)
}

// How long a bone looks (1 its whole length; less where it comes toward the viewer).
export function reachBone(pose: CreatorPose, bone: Bone, side: BoneSide, reach: number, mirror = false): CreatorPose {
  const next = { ...(pose.reach ?? {}) }
  for (const s of mirror ? [side, other(side)] : [side]) {
    const r = r2(clamp(reach, REACH.min, REACH.max))
    if (r === 1) delete next[key(bone, s)]
    else next[key(bone, s)] = r
  }
  return { ...pose, reach: next }
}

// Standing again: every bone as it hangs, the hands at rest.
export const standing = (pose: CreatorPose): CreatorPose => ({ ...pose, angles: {}, reach: {}, torso: {}, front: {}, hands: {} })

// What a pose moves from standing, in words: "Both upper arms, the right forearm" (the right and the left as the picture shows them). A bone is moved when its own
// bend differs from standing (one that only turns with the bone above it is not), or it looks shorter or longer.
const STANDING_POSE: CreatorPose = { id: '', name: '', angles: {} }
export function movedText(pose: CreatorPose): string {
  const moved = (bone: Bone, side: BoneSide) => Math.abs(bendOf(pose, bone, side) - bendOf(STANDING_POSE, bone, side)) > 0.5 || Math.abs(reachOf(pose, bone, side) - 1) > 0.005
  const words: string[] = []
  for (const bone of BONES) {
    const r = moved(bone, 'R'), l = moved(bone, 'L')
    if (r && l) words.push(`both ${BONE_INFO[bone].plural}`)
    else if (r || l) words.push(`the ${r ? 'right' : 'left'} ${BONE_INFO[bone].name}`)
  }
  if (TRUNK_MOVES.some(m => Math.abs(trunkMove(pose, m.id)) > 0.05) || !headFollows(pose)) words.push('the trunk')
  if (words.length === 0) return 'Nothing: it is standing.'
  const text = words.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// A new pose (standing, to start from), and a copy, under ids no pose has.
function freeId(library: CharacterLibrary, stem: string): string {
  const ids = new Set(library.poses.map(p => p.id))
  if (!ids.has(stem)) return stem
  let n = 2
  while (ids.has(`${stem}${n}`)) n += 1
  return `${stem}${n}`
}
export const newPose = (library: CharacterLibrary): CreatorPose => ({ id: freeId(library, 'pose'), name: 'New pose', angles: {}, reach: {} })
// (A copy is a stance: its place in an emotion is its original's.)
export const copyOfPose = (library: CharacterLibrary, pose: CreatorPose): CreatorPose => ({ ...structuredClone(pose), id: freeId(library, `${pose.id}.copy`), name: `${pose.name} copy`.slice(0, 60), emotion: null, level: null, variation: null, areas: [] })

// ---- the trunk (FG5) ----
// How a pose moves the trunk, each within what the library keeps (`CREATOR_TORSO_MOVES` in schema.py): degrees, and the figure's units for the shift.
export const TRUNK_MOVES: Array<{ id: CreatorTorsoMove; name: string; max: number; units: string; says: string }> = [
  { id: 'shoulders', name: 'Shoulders', max: 30, units: '°', says: 'The line of the shoulders: more lowers the right of the picture' },
  { id: 'hips', name: 'Hips', max: 30, units: '°', says: 'The line of the hips: more lowers the right of the picture' },
  { id: 'lean', name: 'Lean', max: 40, units: '°', says: 'The trunk above the waist: more leans it to the right of the picture' },
  { id: 'shift', name: 'Shift', max: 60, units: '', says: 'The whole body to a side, over a foot' },
  // (R2)
  { id: 'raise', name: 'Raise', max: 1.5, units: '', says: 'Both shoulders: up (a shrug, a flinch) or down (a slump)' },
  { id: 'head', name: 'Head', max: 45, units: '°', says: 'The head’s own tilt; left alone, it follows the shoulders and the lean' },
]
export const trunkMove = (pose: CreatorPose, move: CreatorTorsoMove): number => pose.torso?.[move] ?? 0
// Whether the head goes with the shoulders and the lean (it has no tilt of its own).
export const headFollows = (pose: CreatorPose): boolean => pose.torso?.head === undefined
// A move of the trunk set (none is left out; the head's own tilt of nothing is kept, and `null` lets it follow again).
export function setTrunk(pose: CreatorPose, move: CreatorTorsoMove, value: number | null): CreatorPose {
  const max = TRUNK_MOVES.find(m => m.id === move)?.max ?? 0
  const torso = { ...(pose.torso ?? {}) }
  const v = value === null ? null : r1(clamp(value, -max, max))
  if (v === null || (v === 0 && move !== 'head')) delete torso[move]
  else torso[move] = v
  return { ...pose, torso }
}
// The trunk square again: no tilt, lean or shift, the head following.
export const squareTrunk = (pose: CreatorPose): CreatorPose => ({ ...pose, torso: {} })

// The trunk dragged on the figure. A shoulder's end up or down tilts the shoulders' line; a hip's end tilts the hips' line and, sideways, shifts the body; the
// pit of the neck leans the trunk; the crown tilts the head. (`at`: where the pointer is on the figure.)
export type TrunkHandle = { kind: 'shoulder' | 'hip'; side: BoneSide } | { kind: 'neck' } | { kind: 'head' }
const deg = (rad: number) => (rad * 180) / Math.PI
export function dragTrunk(pose: CreatorPose, F: Figure, handle: TrunkHandle, at: Pt): CreatorPose {
  const T = trunkOf(F, pose)
  if (handle.kind === 'shoulder') {
    const k = handle.side === 'R' ? 1 : -1, c = T.at(0, F.shoulder[1])
    return setTrunk(pose, 'shoulders', deg(Math.atan2(k * (at[1] - c[1]), Math.max(1, k * (at[0] - c[0])))))
  }
  if (handle.kind === 'hip') {
    const k = handle.side === 'R' ? 1 : -1, j = F.hip[0] - 100
    const a = Math.asin(clamp((k * (at[1] - F.hip[1])) / (j || 1), -0.5, 0.5))
    return setTrunk(setTrunk(pose, 'hips', deg(a)), 'shift', at[0] - 100 - k * j * Math.cos(a))
  }
  if (handle.kind === 'neck') {
    // The lean that puts the pit of the neck under the pointer (it goes one way as the lean grows, so it is found by halving).
    let lo = -40, hi = 40
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2
      if (trunkOf(F, setTrunk(pose, 'lean', mid)).at(0, F.neck.base)[0] < at[0]) lo = mid; else hi = mid
    }
    return setTrunk(pose, 'lean', (lo + hi) / 2)
  }
  const pivot = T.head([100, F.head.chin + (F.head.chin - F.head.top) * 0.11])
  return setTrunk(pose, 'head', deg(Math.atan2(at[0] - pivot[0], pivot[1] - at[1])))
}
// Where the trunk's handles are on the figure.
export function trunkHandles(pose: CreatorPose, F: Figure): Array<{ handle: TrunkHandle; at: Pt; name: string }> {
  const T = trunkOf(F, pose), jx = F.shoulder[0] - 100, hx = F.hip[0] - 100
  return [
    { handle: { kind: 'shoulder', side: 'R' }, at: T.at(jx, F.shoulder[1]), name: 'Shoulder, the right (tilts the shoulders)' },
    { handle: { kind: 'shoulder', side: 'L' }, at: T.at(-jx, F.shoulder[1]), name: 'Shoulder, the left (tilts the shoulders)' },
    { handle: { kind: 'hip', side: 'R' }, at: T.at(hx, F.hip[1]), name: 'Hip, the right (tilts the hips and shifts the body)' },
    { handle: { kind: 'hip', side: 'L' }, at: T.at(-hx, F.hip[1]), name: 'Hip, the left (tilts the hips and shifts the body)' },
    { handle: { kind: 'neck' }, at: T.at(0, F.neck.base), name: 'Pit of the neck (leans the trunk)' },
    { handle: { kind: 'head' }, at: T.head([100, F.head.top]), name: 'Crown (tilts the head)' },
  ]
}

// ---- limbs in front of the body ----
export const FRONT_LIMBS: Array<{ id: CreatorFrontLimb; name: string }> = [
  { id: 'armR', name: 'Right arm' }, { id: 'armL', name: 'Left arm' }, { id: 'legR', name: 'Right leg' }, { id: 'legL', name: 'Left leg' },
]
export const inFront = (pose: CreatorPose, limb: CreatorFrontLimb): boolean => pose.front?.[limb] === true
export function setFront(pose: CreatorPose, limb: CreatorFrontLimb, on: boolean): CreatorPose {
  const front = { ...(pose.front ?? {}) }
  if (on) front[limb] = true
  else delete front[limb]
  return { ...pose, front }
}

// ---- a pose's hands ----
export const HAND_TURN = 180, HAND_TIP = 85
export const handOf = (pose: CreatorPose, side: BoneSide): CreatorPoseHand => pose.hands?.[side] ?? { shape: RESTING.id }
// A pose's hand changed (with the mirror on, both): a turn of `null` lets it turn as its arm lies; a hand at rest with nothing else said is left out.
export function setHand(pose: CreatorPose, side: BoneSide, change: Partial<CreatorPoseHand>, mirror = false): CreatorPose {
  const hands = { ...(pose.hands ?? {}) }
  for (const s of mirror ? [side, other(side)] : [side]) {
    const h: CreatorPoseHand = { ...handOf(pose, s), ...change }
    if (h.turn === null || h.turn === undefined) delete h.turn
    else h.turn = r1(clamp(h.turn, -HAND_TURN, HAND_TURN))
    if (!h.tip) delete h.tip
    else h.tip = r1(clamp(h.tip, -HAND_TIP, HAND_TIP))
    if (!h.under) delete h.under
    if (h.shape === RESTING.id && h.turn === undefined && h.tip === undefined && !h.under) delete hands[s]
    else hands[s] = h
  }
  return { ...pose, hands }
}

export { standOn, type Stand } from '../../writer/characters/creator/stance'
