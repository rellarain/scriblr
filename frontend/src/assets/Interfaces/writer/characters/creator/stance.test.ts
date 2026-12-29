import { describe, expect, it } from 'vitest'
import type { CreatorPose } from '../../../../../api/types'
import { AVERAGE_BODY, figureOf, skeletonOf, torsoWidth, trunkOf } from './figure'
import { layerOf, overLegsOf, partsOf, renderLook } from './render'
import { standOn } from './stance'
import { starterLibrary } from './starterSet'

// FG5: a pose that tilts the hips or shifts the body has its legs aimed again so the feet stay on the ground; the starter poses use the trunk; and a leg
// brought in front of the body is over the torso and under cloth that hangs over the legs.

const lib = starterLibrary()
const F = figureOf(lib.body)
const stand = skeletonOf(F), ground = stand.R.ankle[1]
const pose = (extra: Partial<CreatorPose> = {}): CreatorPose => ({ id: 'p', name: 'P', angles: {}, ...extra })
const look = (id: string, parts: Record<string, string[]> = {}) => ({ body: AVERAGE_BODY, parts, colours: {}, pose: id, expression: 'neutral' })

describe('standing on the ground (FG5)', () => {
  it('lifts a foot when the hips tilt, and puts both feet down again', () => {
    const tilted = pose({ torso: { hips: 8, shift: 5 } })
    const off = skeletonOf(F, tilted)
    expect(Math.abs(off.R.ankle[1] - off.L.ankle[1])).toBeGreaterThan(5)
    const sk = skeletonOf(F, standOn(tilted, F, 'both'))
    for (const S of ['R', 'L'] as const) {
      expect(sk[S].ankle[1]).toBeCloseTo(ground, 0)
      expect(sk[S].ankle[0]).toBeCloseTo(stand[S].ankle[0], 0)
    }
    // A body that stands square is as it stood.
    const square = skeletonOf(F, standOn(pose(), F, 'both'))
    expect(square.R.knee[0]).toBeCloseTo(skeletonOf(F, pose()).R.knee[0] , -1)
    expect(square.R.ankle[1]).toBeCloseTo(ground, 0)
  })

  it('puts the weight on one leg: that leg straight to a foot under the pit of the neck, the other loose with its foot out', () => {
    for (const on of ['R', 'L'] as const) {
      const k = on === 'R' ? 1 : -1, free = on === 'R' ? 'L' : 'R'
      const start = pose({ torso: { hips: -6.5 * k, shoulders: 4 * k, shift: 6 * k, lean: -2.5 * k } })
      const stood = standOn(start, F, on), sk = skeletonOf(F, stood)
      const plumb = trunkOf(F, stood).at(0, F.neck.base)[0]
      // The weight's foot is on the ground just to its own side of the plumb line; its leg is straight (the shin goes on as the thigh does).
      expect(sk[on].ankle[1]).toBeCloseTo(ground, 0)
      expect(k * (sk[on].ankle[0] - plumb)).toBeGreaterThan(6)
      expect(k * (sk[on].ankle[0] - plumb)).toBeLessThan(18)
      expect(stood.angles[`hip${on}`]).toBe(stood.angles[`knee${on}`])
      // The other foot is out to its side, a little off the ground, its thigh shorter (the knee comes forward) and its knee out of the straight line.
      expect(-k * (sk[free].ankle[0] - plumb)).toBeGreaterThan(25)
      expect(ground - sk[free].ankle[1]).toBeGreaterThan(0)
      expect(ground - sk[free].ankle[1]).toBeLessThan(4)
      expect(stood.reach?.[`hip${free}`]).toBeLessThan(1)
      expect(stood.angles[`hip${free}`]).toBeGreaterThan(stood.angles[`knee${free}`] as number)
      // The trunk, the arms and the hands are left as they were.
      expect(stood.torso).toEqual(start.torso)
    }
  })

  it('is how the starter poses that tilt the hips stand, and every pose keeps its feet near the ground', () => {
    const byId = (id: string) => lib.poses.find(p => p.id === id)!
    expect(lib.poses.filter(p => !p.emotion && Object.keys(p.torso ?? {}).length > 0).map(p => p.id)).toEqual(['walking', 'crossed', 'hips', 'pointing'])
    expect(byId('standing').torso).toBeUndefined()
    expect(byId('hips').torso).toEqual({ hips: -6.5, shoulders: 4, shift: 6, lean: -2.5 })
    for (const id of ['crossed', 'hips']) {
      const sk = skeletonOf(F, byId(id))
      expect(Math.max(sk.R.ankle[1], sk.L.ankle[1])).toBeCloseTo(ground, 0)
      expect(Math.abs(sk.R.ankle[1] - sk.L.ankle[1])).toBeLessThan(3)
      expect(Math.abs(sk.R.ankle[0] - sk.L.ankle[0])).toBeGreaterThan(30)
    }
    // Hands on hips: the hands are at the waist where the trunk has it.
    const T = trunkOf(F, byId('hips')), sk = skeletonOf(F, byId('hips'))
    const waist = F.torso.find(t => t.id === 'waist')!.y
    for (const [S, k] of [['R', 1], ['L', -1]] as const) {
      const side = T.at(k * (torsoWidth(F, waist + 18) + 4), waist + 22)
      expect(Math.hypot(sk[S].wrist[0] - side[0], sk[S].wrist[1] - side[1])).toBeLessThan(2)
    }
  })

  it('sits with the knees in front of the body, and cloth that hangs over the legs over them', () => {
    const sitting = lib.poses.find(p => p.id === 'sitting')!
    expect(sitting.front).toEqual({ armR: true, armL: true, legR: true, legL: true })
    // A leg in front is over the torso and what is worn close on it, and under an arm in front.
    expect(layerOf(2, 'thigh', 1, { legR: true })).toBeGreaterThan(layerOf(30, 'head', 1, { legR: true }))
    expect(layerOf(2, 'thigh', 1, { legR: true })).toBeLessThan(layerOf(12, 'upperArm', 1, { armR: true, legR: true }))
    expect(layerOf(2, 'thigh', -1, { legR: true })).toBe(2)
    const zOf = (d: ReturnType<typeof renderLook>, part: string) => Math.max(...d.shapes.filter(s => s.part === part).map(s => s.z))
    const bare = renderLook(lib, look('sitting'))
    expect(Math.min(...bare.shapes.filter(s => s.part === 'body.thigh').map(s => s.z))).toBeGreaterThan(zOf(bare, 'body.torso'))
    // The knees are out past the hips and no lower than a little under the crotch.
    const sk = bare.skeleton
    expect(sk.R.knee[0] - sk.R.hip[0]).toBeGreaterThan(15)
    expect(sk.R.knee[1]).toBeLessThan(bare.figure.crotch + 30)
    // In trousers and a top, the legs are over both; in a dress, the dress is over the legs (and a jacket still over the dress).
    const dressed = renderLook(lib, look('sitting', { top: ['top.tee'], bottom: ['bottom.trousers'] }))
    // (The top's sleeves are on the arms, which this pose has in front of everything: its torso is what the legs are over.)
    expect(Math.min(...dressed.shapes.filter(s => s.part === 'body.thigh').map(s => s.z))).toBeGreaterThan(Math.max(...dressed.shapes.filter(s => s.part === 'top.tee' && s.z < 50).map(s => s.z)))
    const wears = { dress: ['dress.sundress'], outer: ['outer.blazer'] }
    expect(overLegsOf(partsOf(lib, look('sitting', wears)), sitting.front ?? {})).toBe(10.5)
    expect(overLegsOf(partsOf(lib, look('sitting', { top: ['top.tee'], bottom: ['bottom.trousers'] })), sitting.front ?? {})).toBe(Infinity)
    expect(overLegsOf(partsOf(lib, look('standing', wears)), {})).toBe(Infinity)
    const inDress = renderLook(lib, look('sitting', wears))
    const z = (part: string) => inDress.shapes.filter(s => s.part === part).map(s => s.z)
    expect(Math.min(...z('dress.sundress'))).toBeGreaterThan(Math.max(...z('body.thigh'), ...z('body.shin')))
    expect(Math.max(...z('outer.blazer').filter(v => v > 50 && v < 100))).toBeGreaterThan(Math.min(...z('dress.sundress')))
    // The hands (the arms are in front) stay over everything.
    expect(Math.min(...z('body.hand'))).toBeGreaterThan(Math.max(...z('dress.sundress')))
    // Standing, a dress is where it always was.
    expect(Math.max(...renderLook(lib, look('standing', wears)).shapes.filter(s => s.part === 'dress.sundress').map(s => s.z))).toBeLessThan(11)
  })
})
