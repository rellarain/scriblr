import { describe, expect, it } from 'vitest'
import type { CreatorPose } from '../../../../api/types'
import { STANDING, skeletonOf, figureOf } from '../../writer/characters/creator/figure'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import { aimBone, angleOf, bendBone, bendOf, copyOfPose, movedText, newPose, reachBone, reachOf, standing } from './poseModel'

const lib = starterLibrary()
const pose = (id = 'p'): CreatorPose => ({ id, name: 'P', angles: {}, reach: {} })
const F = figureOf(lib.body, {})

describe('poses in the Designer (C5a)', () => {
  it('bends a bone from the one above, the bones below turning with it, held within what a body can do', () => {
    let p = bendBone(pose(), 'shoulder', 'R', 90)
    expect(angleOf(p, 'shoulder', 'R')).toBe(90)
    // The forearm and the hand keep their bends from the upper arm.
    expect(bendOf(p, 'elbow', 'R')).toBeCloseTo(STANDING.elbow - STANDING.shoulder, 5)
    expect(bendOf(p, 'wrist', 'R')).toBeCloseTo(STANDING.wrist - STANDING.elbow, 5)
    expect(angleOf(p, 'shoulder', 'L')).toBe(STANDING.shoulder)
    p = bendBone(p, 'elbow', 'R', -300)
    expect(bendOf(p, 'elbow', 'R')).toBe(-160)
    p = bendBone(p, 'knee', 'L', 90)
    expect(bendOf(p, 'knee', 'L')).toBe(30)
    // The mirror bends both sides alike.
    const both = bendBone(pose(), 'hip', 'L', 40, true)
    expect([angleOf(both, 'hip', 'L'), angleOf(both, 'hip', 'R')]).toEqual([40, 40])
  })

  it('aims a bone at a place its end is dragged to, from the joint it starts at', () => {
    const sk = skeletonOf(F)
    // The right elbow dragged straight out from the right shoulder: the upper arm swings out 90 degrees; on the left, out is the other way.
    const out = aimBone(pose(), sk, 'shoulder', 'R', [sk.R.shoulder[0] + 50, sk.R.shoulder[1]])
    expect(angleOf(out, 'shoulder', 'R')).toBeCloseTo(90, 1)
    const left = aimBone(pose(), sk, 'shoulder', 'L', [sk.L.shoulder[0] - 50, sk.L.shoulder[1]])
    expect(angleOf(left, 'shoulder', 'L')).toBeCloseTo(90, 1)
    // A knee dragged straight down from the hip: the thigh hangs; the skeleton keeps the bone's length.
    const down = aimBone(pose(), sk, 'hip', 'R', [sk.R.hip[0], sk.R.hip[1] + 300])
    expect(angleOf(down, 'hip', 'R')).toBeCloseTo(0, 1)
    const moved = skeletonOf(F, out)
    expect(Math.hypot(moved.R.elbow[0] - moved.R.shoulder[0], moved.R.elbow[1] - moved.R.shoulder[1])).toBeCloseTo(F.limbs.upperArm.length, 3)
  })

  it('shortens a bone that comes toward the viewer, says what a pose moves, and stands again', () => {
    let p = reachBone(pose(), 'hip', 'R', 0.3, true)
    expect([reachOf(p, 'hip', 'R'), reachOf(p, 'hip', 'L')]).toEqual([0.3, 0.3])
    expect(reachOf(reachBone(p, 'hip', 'R', 5), 'hip', 'R')).toBe(1.2)
    expect(reachBone(p, 'hip', 'R', 1).reach?.hipR).toBeUndefined()
    p = bendBone(p, 'elbow', 'R', -60)
    expect(movedText(p)).toBe('The right forearm, both thighs')
    expect(movedText(pose())).toBe('Nothing: it is standing.')
    expect(standing(p)).toMatchObject({ angles: {}, reach: {} })
    expect(movedText(lib.poses.find(x => x.id === 'pointing') as CreatorPose)).toMatch(/^The right upper arm, the right forearm, the right hand, the right thigh/)
  })

  it('makes a new pose and a copy under free ids', () => {
    expect(newPose(lib)).toMatchObject({ id: 'pose', name: 'New pose', angles: {} })
    const hips = lib.poses.find(p => p.id === 'hips') as CreatorPose
    expect(copyOfPose(lib, hips)).toMatchObject({ id: 'hips.copy', name: 'Hands on hips copy', angles: hips.angles })
  })
})
