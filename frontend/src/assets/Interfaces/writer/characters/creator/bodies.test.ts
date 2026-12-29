import { describe, expect, it } from 'vitest'
import type { CreatorBodySliders } from '../../../../../api/types'
import { AGES, AVERAGE_BODY, AVERAGE_CM, STANDING, cmOf, figureOf, heightRange, skeletonOf, torsoWidth, weightOf, widthAt, type Figure } from './figure'
import { BODY_PRESETS, presetBody } from './look'
import { layoutOf, renderLook } from './render'
import { baseBody, starterLibrary } from './starterSet'

// FG2: a body varies along its real lines. On the starter set's base body.

const body = baseBody()
const fig = (s: Partial<CreatorBodySliders> = {}) => figureOf(body, s)
const half = (F: Figure, id: string) => F.torso.find(t => t.id === id)!.half
const sole = (F: Figure) => F.head.chin + F.below
const arm = (F: Figure, v = 0.3) => widthAt(F.limbs.upperArm.widths, v)
const thigh = (F: Figure, v = 0.3) => widthAt(F.limbs.thigh.widths, v)
const average = fig()

describe('the average adult', () => {
  it('is the base body, 170 cm and seven and a half heads tall, standing as it stood', () => {
    expect(average.cm).toBeCloseTo(AVERAGE_CM)
    expect((average.below + 92) / 92).toBeCloseTo(7.5)
    expect(average.torso.map(t => t.half)).toEqual(body.torso.map(t => t.half))
    expect(average.limbs.thigh.length).toBeCloseTo(body.limbs.thigh.length)
    expect(average.limbs.foreArm.length).toBeCloseTo(body.limbs.foreArm.length)
    expect(average.hang).toMatchObject(STANDING)
    expect(average.jaw).toBe(0)
    // A unit is a quarter of a centimetre, near enough.
    expect(average.unit).toBeCloseTo(22.7 / 92)
  })
})

describe('height', () => {
  it('is mostly in the legs: the head keeps its size, the trunk grows a third as much as the body', () => {
    const tall = fig({ cm: 194 }), short = fig({ cm: 152 })
    expect(tall.head).toEqual(average.head)
    expect(sole(tall) * tall.unit).toBeCloseTo(194 + average.head.top * tall.unit, 0)
    const grew = sole(tall) - sole(average), trunk = tall.crotch - average.crotch
    expect(trunk / grew).toBeCloseTo(0.35, 1)
    expect(tall.limbs.thigh.length + tall.limbs.shin.length).toBeGreaterThan(average.limbs.thigh.length + average.limbs.shin.length + grew * 0.55)
    // A tall body is more heads tall, a short one fewer.
    expect((tall.below + 92) / 92).toBeGreaterThan(8.4)
    expect((short.below + 92) / 92).toBeLessThan(6.8)
    // And its bones are a little broader, less than in step.
    expect(half(tall, 'shoulders') / half(average, 'shoulders')).toBeGreaterThan(1.05)
    expect(half(tall, 'shoulders') / half(average, 'shoulders')).toBeLessThan(194 / 170)
  })

  it('is read in centimetres, within what an age allows; a look from before keeps the height it had', () => {
    expect(cmOf({ ...AVERAGE_BODY })).toBeCloseTo(170.25)
    expect(cmOf({ ...AVERAGE_BODY, height: 1 })).toBeCloseTo(8 * 22.7)
    expect(cmOf({ ...AVERAGE_BODY, height: -1 })).toBeCloseTo(7 * 22.7)
    expect(cmOf({ ...AVERAGE_BODY, cm: 183 })).toBe(183)
    expect(heightRange({ age: 'adult' })).toMatchObject({ min: 140, max: 205 })
    expect(cmOf({ ...AVERAGE_BODY, cm: 400 })).toBe(205)
    // A toddler is never an adult's height, whatever the look says.
    expect(cmOf({ ...AVERAGE_BODY, age: 'toddler', cm: 170 })).toBeLessThan(110)
    expect(fig({ legs: 1.05 }).crotch).toBeLessThan(average.crotch)
  })
})

describe('weight', () => {
  it('fills the face, the neck, the upper arms and the thighs as well as the middle', () => {
    const heavy = fig({ weight: 1.2 })
    expect(half(heavy, 'waist')).toBeGreaterThan(half(average, 'waist') + 15)
    expect(heavy.neck.half).toBeGreaterThan(average.neck.half + 4)
    expect(arm(heavy)).toBeGreaterThan(arm(average) * 1.3)
    expect(thigh(heavy)).toBeGreaterThan(thigh(average) * 1.2)
    expect(heavy.jaw).toBeGreaterThan(1)
    // The waist is no longer a pinch over the belly.
    expect(half(heavy, 'waist')).toBeGreaterThan(half(heavy, 'ribs') * 0.9)
    // A slight body loses less at its bones than in its middle.
    const slight = fig({ weight: -0.8 })
    expect(half(average, 'belly') - half(slight, 'belly')).toBeGreaterThan(half(average, 'shoulders') - half(slight, 'shoulders'))
    expect(slight.jaw).toBe(0)
  })

  it('sits where the body carries it', () => {
    const at = (sits: CreatorBodySliders['sits']) => fig({ weight: 0.7, sits })
    const even = at('even'), middle = at('middle'), hips = at('hips'), both = at('chestHips'), top = at('top')
    expect(half(middle, 'belly')).toBeGreaterThan(half(even, 'belly'))
    expect(half(middle, 'hips')).toBeLessThan(half(even, 'hips'))
    expect(half(hips, 'hips')).toBeGreaterThan(half(even, 'hips'))
    expect(thigh(hips)).toBeGreaterThan(thigh(even))
    expect(half(hips, 'waist')).toBeLessThan(half(even, 'waist'))
    expect(half(both, 'bust')).toBeGreaterThan(half(even, 'bust'))
    expect(half(both, 'waist')).toBeLessThan(half(even, 'waist'))
    expect(half(top, 'shoulders')).toBeGreaterThan(half(even, 'shoulders'))
    expect(arm(top)).toBeGreaterThan(arm(even))
    // A very heavy body is heavy everywhere: where it sits matters less.
    const share = (w: number) => (half(fig({ weight: w, sits: 'hips' }), 'waist') - half(average, 'waist')) / (half(fig({ weight: w }), 'waist') - half(average, 'waist'))
    expect(share(1.9)).toBeGreaterThan(share(0.7))
  })

  it('keeps the thighs from passing through each other, and hangs the arms beside the body, not inside it', () => {
    for (const p of BODY_PRESETS) {
      const s = presetBody(p, AVERAGE_BODY), F = fig(s), sk = skeletonOf(F)
      // The inside of each thigh stops at the body's middle.
      for (const v of [0, 0.25, 0.5, 0.75, 1]) {
        const x = lerpX(sk.R.hip[0], sk.R.knee[0], v) - widthAt(F.limbs.thigh.widths, v, -1)
        expect(x).toBeGreaterThan(99)
      }
      // The inside of the elbow is clear of the torso there (or as far out as an arm hangs).
      const inner = sk.R.elbow[0] - widthAt(F.limbs.upperArm.widths, 1, -1)
      expect(inner - (100 + torsoWidth(F, sk.R.elbow[1]) - 4.5) >= 0 || F.hang.shoulder >= 31.5).toBe(true)
      expect(F.hang.shoulder).toBeGreaterThanOrEqual(STANDING.shoulder)
    }
    // A heavy body's arms hang further out than a slight one's.
    expect(fig({ weight: 1.9, sits: 'middle' }).hang.shoulder).toBeGreaterThan(fig({ weight: -0.7 }).hang.shoulder)
    // A pose set on the average body is carried out by as much where the arm hangs, and left as it is where the arm is raised.
    const heavy = fig({ weight: 1.9, sits: 'middle' })
    const walk = { id: 'p', name: 'P', angles: { shoulderR: 13, shoulderL: 120 } }
    const sk = skeletonOf(heavy, walk), flat = skeletonOf(average, walk)
    expect(sk.R.elbow[0] - sk.R.shoulder[0]).toBeGreaterThan(flat.R.elbow[0] - flat.R.shoulder[0])
    expect(Math.atan2(sk.L.elbow[0] - sk.L.shoulder[0], sk.L.elbow[1] - sk.L.shoulder[1])).toBeCloseTo(Math.atan2(flat.L.elbow[0] - flat.L.shoulder[0], flat.L.elbow[1] - flat.L.shoulder[1]), 5)
  })
})
const lerpX = (a: number, b: number, t: number) => a + (b - a) * t

describe('muscle and the frame', () => {
  it('are their own lines: muscle broadens the shoulders and the limbs more than the waist; the frame is the shoulders\' and the hips\' breadth', () => {
    const strong = fig({ muscle: 1 })
    expect(half(strong, 'shoulders') - half(average, 'shoulders')).toBeGreaterThan(half(strong, 'waist') - half(average, 'waist'))
    expect(arm(strong)).toBeGreaterThan(arm(average) * 1.2)
    expect(half(strong, 'belly')).toBe(half(average, 'belly'))
    const broad = fig({ shoulders: 1.1, hips: 0.95 })
    expect(half(broad, 'shoulders')).toBeCloseTo(half(average, 'shoulders') * 1.1)
    expect(half(broad, 'hips')).toBeCloseTo(half(average, 'hips') * 0.95)
    expect(broad.shoulder[0]).toBeGreaterThan(average.shoulder[0])
  })
})

describe('age', () => {
  it('gives a child a child\'s own proportions at each age: fewer heads tall, short legs, a trunk with no waist', () => {
    const heads = (F: Figure) => (F.below + 92) / 92
    const legs = (F: Figure) => (sole(F) - F.crotch) / (F.below + 92)
    const of = (age: string) => fig({ age })
    const ages = ['infant', 'toddler', 'child', 'teen', 'adult'].map(of)
    for (let i = 1; i < ages.length; i += 1) {
      expect(heads(ages[i])).toBeGreaterThan(heads(ages[i - 1]))
      expect(legs(ages[i])).toBeGreaterThan(legs(ages[i - 1]))
      expect(ages[i].cm).toBeGreaterThan(ages[i - 1].cm)
    }
    expect(heads(of('toddler'))).toBeLessThan(5)
    // A small child has no waist: it is as wide as the chest. An adult's is much narrower.
    expect(half(of('toddler'), 'waist') / half(of('toddler'), 'chest')).toBeGreaterThan(0.95)
    expect(half(average, 'waist') / half(average, 'chest')).toBeLessThan(0.8)
    // A child's head is smaller than an adult's, so the child has more units to a centimetre.
    expect(of('child').unit).toBeLessThan(average.unit)
    expect(AGES.map(a => a.id)).toEqual(['infant', 'toddler', 'child', 'teen', 'young', 'adult', 'middle', 'older', 'elderly'])
  })

  it('shortens and bends an old body: the head lower on narrower shoulders, the weight in the middle, the limbs thinner', () => {
    const old = fig({ age: 'elderly' })
    expect(old.cm).toBeLessThan(average.cm)
    expect(old.neck.base).toBeLessThan(average.neck.base)
    expect(half(old, 'shoulders')).toBeLessThan(half(average, 'shoulders') * 0.95)
    expect(arm(old)).toBeLessThan(arm(average))
    const heavyOld = fig({ age: 'elderly', weight: 0.6 }), heavy = fig({ weight: 0.6, cm: heavyOld.cm })
    expect(half(heavyOld, 'belly') - half(old, 'belly')).toBeGreaterThan(half(heavy, 'belly') - half(fig({ cm: heavyOld.cm }), 'belly'))
  })
})

describe('short stature and pregnancy', () => {
  it('draws short stature as an adult: short-limbed with a trunk and head of nearly full size, or small in every measure', () => {
    const limbs = fig({ stature: 'shortLimbed' }), small = fig({ stature: 'small' })
    expect(limbs.cm).toBe(128)
    expect(small.cm).toBe(132)
    // Short-limbed: the trunk nearly an adult's, the limbs short, the upper arm and the thigh most.
    expect((limbs.crotch - limbs.neck.base) * limbs.unit).toBeGreaterThan((average.crotch - average.neck.base) * average.unit * 0.85)
    expect(limbs.limbs.upperArm.length * limbs.unit).toBeLessThan(average.limbs.upperArm.length * average.unit * 0.6)
    expect(limbs.limbs.upperArm.length / limbs.limbs.foreArm.length).toBeLessThan(average.limbs.upperArm.length / average.limbs.foreArm.length)
    // In proportion: every part smaller by about as much.
    const ratio = (a: number, b: number) => a / b
    expect(ratio((small.crotch - small.neck.base) * small.unit, (average.crotch - average.neck.base) * average.unit)).toBeCloseTo(ratio(small.limbs.upperArm.length * small.unit, average.limbs.upperArm.length * average.unit), 0)
    // A child's age has no stature.
    expect(fig({ age: 'child', stature: 'shortLimbed' }).cm).toBe(fig({ age: 'child' }).cm)
  })

  it('carries a pregnancy in front: the belly and the waist full, the shoulders as they were', () => {
    const p = fig({ pregnant: 1 })
    expect(half(p, 'belly')).toBeGreaterThan(half(average, 'belly') + 15)
    expect(half(p, 'waist')).toBeGreaterThan(half(average, 'waist') + 12)
    expect(half(p, 'shoulders')).toBe(half(average, 'shoulders'))
    expect(half(fig({ pregnant: 0.5 }), 'belly')).toBeLessThan(half(p, 'belly'))
  })
})

describe('a look from before FG2', () => {
  it('is read as the new body: its build as a weight, its widths as they were', () => {
    expect(weightOf({ ...AVERAGE_BODY, build: 1 })).toBeCloseTo(1.1)
    expect(weightOf({ ...AVERAGE_BODY, build: -1 })).toBeCloseTo(-0.85)
    expect(weightOf({ ...AVERAGE_BODY, build: 1, weight: 0.2 })).toBe(0.2)
    const before = fig({ build: 0.8, waist: 1.1, thighs: 1.05 })
    expect(half(before, 'waist')).toBeCloseTo((half(average, 'waist') + 15 * 0.88) * 1.1)
    expect(thigh(before)).toBeGreaterThan(thigh(average) * 1.05)
  })
})

describe('every starting body', () => {
  const lib = starterLibrary()
  it('is drawn whole in every pose, dressed, and can be told from the others', () => {
    const seen = new Set<string>()
    for (const p of BODY_PRESETS) {
      const sliders = { ...AVERAGE_BODY, ...presetBody(p, AVERAGE_BODY) }
      const F = figureOf(lib.body, sliders)
      seen.add([Math.round(F.cm), Math.round(half(F, 'shoulders')), Math.round(half(F, 'waist')), Math.round(half(F, 'hips'))].join(' '))
      for (const pose of lib.poses.filter(p => !p.emotion)) {
        const d = renderLook(lib, { body: sliders, parts: { top: ['top.tee'], bottom: ['bottom.jeans'] }, colours: {}, pose: pose.id, expression: 'neutral' })
        expect(d.shapes.every(s => !/NaN|Infinity/.test(s.d))).toBe(true)
      }
    }
    expect(seen.size).toBe(14)
  })

  it('has a fuller face with weight, which the Designer\'s pointer can still find a place on', () => {
    const heavy = { ...AVERAGE_BODY, weight: 1.5 }
    const layout = layoutOf(lib, { body: heavy, pose: 'standing', expression: 'neutral' })
    const plain = layoutOf(lib, { body: AVERAGE_BODY, pose: 'standing', expression: 'neutral' })
    // The jaw is wider; the brow is where it was.
    expect(layout.frame('head', 1)(1, 0.88)[0]).toBeGreaterThan(plain.frame('head', 1)(1, 0.88)[0] + 3)
    expect(layout.frame('head', 1)(1, 0.3)).toEqual(plain.frame('head', 1)(1, 0.3))
    const at = layout.frame('head', 1)(0.6, 0.8)
    const [u, v] = layout.unframe('head', 1)(at[0], at[1])
    expect(u).toBeCloseTo(0.6, 4)
    expect(v).toBeCloseTo(0.8, 4)
  })
})
