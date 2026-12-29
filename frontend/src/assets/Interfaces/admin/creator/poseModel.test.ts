import { describe, expect, it } from 'vitest'
import type { CreatorPose } from '../../../../api/types'
import { STANDING, skeletonOf, figureOf } from '../../writer/characters/creator/figure'
import { starterLibrary } from '../../writer/characters/creator/starterSet'
import { trunkOf } from '../../writer/characters/creator/figure'
import {
  FRONT_LIMBS, TRUNK_MOVES, aimBone, angleOf, bendBone, bendOf, copyOfPose, dragTrunk, handOf, headFollows, inFront, movedText, newPose, reachBone, reachOf, setFront, setHand, setTrunk,
  squareTrunk, standOn, standing, trunkHandles, trunkMove,
} from './poseModel'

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

describe('a pose’s trunk, its limbs in front and its hands (FG5)', () => {
  it('moves the trunk within what the library keeps, and lets the head follow or hold its own tilt', () => {
    let p = setTrunk(pose(), 'shoulders', 12.34)
    expect(trunkMove(p, 'shoulders')).toBe(12.3)
    expect(setTrunk(p, 'hips', -99).torso).toEqual({ shoulders: 12.3, hips: -30 })
    expect(setTrunk(p, 'shift', 500).torso?.shift).toBe(60)
    // A move of nothing is left out; the head's own tilt of nothing is kept (it holds the head upright), and none lets it follow again.
    expect(setTrunk(p, 'shoulders', 0).torso).toEqual({})
    expect(headFollows(p)).toBe(true)
    p = setTrunk(p, 'head', 0)
    expect(p.torso).toEqual({ shoulders: 12.3, head: 0 })
    expect(headFollows(p)).toBe(false)
    expect(trunkOf(F, p).headTilt).toBe(0)
    expect(trunkOf(F, setTrunk(p, 'head', null)).headTilt).not.toBe(0)
    expect(headFollows(setTrunk(p, 'head', null))).toBe(true)
    expect(squareTrunk(p).torso).toEqual({})
    expect(TRUNK_MOVES.map(m => m.id)).toEqual(['shoulders', 'hips', 'lean', 'shift', 'raise', 'head'])
    expect(movedText(setTrunk(pose(), 'lean', 5))).toBe('The trunk')
    expect(movedText(setTrunk(bendBone(pose(), 'shoulder', 'R', 60), 'hips', 4))).toBe('The right upper arm, the trunk')
  })

  it('drags the trunk by its handles: a shoulder, a hip, the pit of the neck, the crown', () => {
    const handles = trunkHandles(pose(), F)
    expect(handles.map(h => h.name.split(' (')[0])).toEqual(['Shoulder, the right', 'Shoulder, the left', 'Hip, the right', 'Hip, the left', 'Pit of the neck', 'Crown'])
    const at = (p: CreatorPose, i: number) => trunkHandles(p, F)[i].at
    // The right shoulder's end dragged down lowers the right of the shoulders' line; the left one dragged down lowers the left.
    const sr = handles[0].at, sl = handles[1].at
    const down = dragTrunk(pose(), F, handles[0].handle, [sr[0], sr[1] + 10])
    expect(trunkMove(down, 'shoulders')).toBeGreaterThan(5)
    expect(at(down, 0)[1]).toBeGreaterThan(sr[1] + 5)
    expect(trunkMove(dragTrunk(pose(), F, handles[1].handle, [sl[0], sl[1] + 10]), 'shoulders')).toBeLessThan(-5)
    // A hip's end: up and down tilts the hips, sideways shifts the body; the handle is under the pointer.
    const hr = handles[2].at
    const hip = dragTrunk(pose(), F, handles[2].handle, [hr[0] + 8, hr[1] + 3])
    expect(trunkMove(hip, 'hips')).toBeGreaterThan(2)
    expect(trunkMove(hip, 'shift')).toBeGreaterThan(6)
    expect(at(hip, 2)[0]).toBeCloseTo(hr[0] + 8, 0)
    expect(at(hip, 2)[1]).toBeCloseTo(hr[1] + 3, 0)
    // The pit of the neck leans the trunk until it is under the pointer; the crown tilts the head.
    const neck = handles[4].at
    const lean = dragTrunk(pose(), F, handles[4].handle, [neck[0] + 15, neck[1]])
    expect(trunkMove(lean, 'lean')).toBeGreaterThan(3)
    expect(at(lean, 4)[0]).toBeCloseTo(neck[0] + 15, 0)
    const crown = handles[5].at
    const tilt = dragTrunk(pose(), F, handles[5].handle, [crown[0] + 12, crown[1]])
    expect(trunkMove(tilt, 'head')).toBeGreaterThan(5)
    expect(headFollows(tilt)).toBe(false)
    expect(trunkMove(dragTrunk(pose(), F, handles[5].handle, [crown[0] - 12, crown[1]]), 'head')).toBeLessThan(-5)
  })

  it('brings a limb in front of the body, and sets each hand: its shape, its turn, its tip, tucked under', () => {
    expect(FRONT_LIMBS.map(l => l.id)).toEqual(['armR', 'armL', 'legR', 'legL'])
    let p = setFront(pose(), 'armR', true)
    expect([inFront(p, 'armR'), inFront(p, 'legL')]).toEqual([true, false])
    expect(setFront(p, 'armR', false).front).toEqual({})
    // A hand left out is at rest.
    expect(handOf(pose(), 'R')).toEqual({ shape: 'relaxed' })
    p = setHand(pose(), 'R', { shape: 'fist' })
    expect(p.hands).toEqual({ R: { shape: 'fist' } })
    p = setHand(p, 'R', { turn: 400, tip: -200 })
    expect(p.hands?.R).toEqual({ shape: 'fist', turn: 180, tip: -85 })
    // No turn of its own: it turns as its arm lies. A tip of nothing and not tucked are left out.
    expect(setHand(p, 'R', { turn: null, tip: 0, under: false }).hands?.R).toEqual({ shape: 'fist' })
    expect(setHand(p, 'R', { under: true }).hands?.R).toMatchObject({ under: true })
    // With the mirror, both hands; a hand put at rest with nothing else said is left out again.
    expect(setHand(pose(), 'L', { shape: 'open', turn: 0 }, true).hands).toEqual({ L: { shape: 'open', turn: 0 }, R: { shape: 'open', turn: 0 } })
    expect(setHand(setHand(pose(), 'L', { shape: 'open' }), 'L', { shape: 'relaxed' }).hands).toEqual({})
    // Standing again lets all of it go; a copy keeps it.
    const full = setHand(setFront(setTrunk(pose(), 'lean', 4), 'legR', true), 'R', { shape: 'fist' })
    expect(standing(full)).toMatchObject({ torso: {}, front: {}, hands: {} })
    expect(copyOfPose(lib, { ...full, id: 'standing' })).toMatchObject({ torso: { lean: 4 }, front: { legR: true }, hands: { R: { shape: 'fist' } } })
    // The legs aimed again after the hips tilt (stance.ts) leave the trunk and the arms alone.
    const stood = standOn(setTrunk(full, 'hips', 6), F, 'L')
    expect(stood.torso).toEqual({ lean: 4, hips: 6 })
    expect(stood.hands).toEqual(full.hands)
    expect(stood.angles.hipL).toBe(stood.angles.kneeL)
  })
})
