import type { CharacterLibrary, CreatorPose } from '../../../../api/types'
import { STANDING, type Skeleton } from '../../writer/characters/creator/figure'
import type { Pt } from '../../writer/characters/creator/geometry'

// Poses in the Designer (C5a), pure. A pose keeps, for each bone on each side, how far it swings out from hanging straight down (degrees, positive away from the
// middle) and how long it looks (its reach: less where it comes toward the viewer). Dragging the joint at a bone's end turns the bone about the joint it starts
// at: it keeps its length, the bones below it turn with it, and it bends from the bone above only as far as a body can.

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
export const copyOfPose = (library: CharacterLibrary, pose: CreatorPose): CreatorPose => ({ ...structuredClone(pose), id: freeId(library, `${pose.id}.copy`), name: `${pose.name} copy`.slice(0, 60) })
