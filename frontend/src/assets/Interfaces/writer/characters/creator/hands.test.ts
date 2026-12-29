import { describe, expect, it } from 'vitest'
import type { CharacterLibrary, CreatorBodySliders, CreatorLook } from '../../../../../api/types'
import { drawHand, handBones, handShapeOf, handTurn, HAND_CM, RESTING, type HandView } from './hand'
import { defaultLook } from './look'
import { handViewOf, layoutOf, renderLook } from './render'
import { starterLibrary } from './starterSet'

// FG3: the hand is a palm and five fingers, made from a hand shape and turned to the viewer; a pose carries its hands.

const lib = starterLibrary()
const shape = (id: string) => lib.hands.find(h => h.id === id)!
// A hand pointing up the picture from (0, 0), a centimetre to a unit, seen from the back.
const up: HandView = { wrist: [0, 0], toward: [0, -100], k: 1, scale: 1, turn: 0 }
const look = (pose: string, body: Partial<CreatorBodySliders> = {}): CreatorLook => ({ ...defaultLook(), pose, body: { ...defaultLook().body, ...body } })
const handsOf = (library: CharacterLibrary, pose: string) => renderLook(library, look(pose)).shapes.filter(s => s.part === 'body.hand')

describe('the hand\'s skeleton', () => {
  it('is a thumb and four fingers of three bones each, joined end to end', () => {
    const bones = handBones(shape('open'))
    expect(bones.map(b => b.digit)).toEqual(['thumb', 'index', 'middle', 'ring', 'little'].flatMap(d => [d, d, d]))
    for (let d = 0; d < 5; d += 1) for (let i = 1; i < 3; i += 1) expect(bones[d * 3 + i].a).toEqual(bones[d * 3 + i - 1].b)
  })

  it('is as long as a hand when it is open: the longest finger ends at its length', () => {
    const tip = handBones(shape('open'))[8]
    expect(tip.b[1] + tip.rb).toBeGreaterThan(HAND_CM - 0.4)
    expect(tip.b[1] + tip.rb).toBeLessThanOrEqual(HAND_CM + 0.05)
  })

  it('curls its fingers: a fist\'s fingertips come back to the palm, out of its plane', () => {
    const open = handBones(shape('open')), fist = handBones(shape('fist'))
    for (const tip of [5, 8, 11, 14]) {
      expect(fist[tip].b[1]).toBeLessThan(open[tip].b[1] - 8)
      expect(fist[tip].b[2]).toBeGreaterThan(1)
    }
  })

  it('points with the first finger only', () => {
    const bones = handBones(shape('pointing'))
    expect(bones[5].b[1]).toBeGreaterThan(16)
    for (const tip of [8, 11, 14]) expect(bones[tip].b[1]).toBeLessThan(9)
  })

  it('spreads its fingers apart from where they lie when the hand is flat', () => {
    const flat = handBones(shape('flat')), spread = handBones(shape('spread'))
    expect(spread[14].b[0] - spread[5].b[0]).toBeGreaterThan((flat[14].b[0] - flat[5].b[0]) * 1.8)
  })

  it('brings the thumb round to face the fingers when it grips', () => {
    const open = handBones(shape('open')), grip = handBones(shape('gripping'))
    // Open, the thumb's end is out to the side of the palm; gripping, it is over the palm, well out of its plane.
    expect(open[2].b[0]).toBeLessThan(-6)
    expect(grip[2].b[0]).toBeGreaterThan(-3.5)
    expect(grip[2].b[2]).toBeGreaterThan(4)
  })
})

describe('the hand drawn flat', () => {
  it('is flat shapes of straight lines, each in the base tone or the shadow, from every side', () => {
    for (const h of lib.hands) for (const turn of [0, 62, 90, 180, -90]) {
      const drawn = drawHand(h, { ...up, turn })
      expect(drawn.pieces.length).toBeGreaterThanOrEqual(6)
      for (const p of drawn.pieces) {
        expect(p.d.length).toBeGreaterThan(10)
        expect(p.d.replace(/-?\d+(\.\d)? -?\d+(\.\d)?/g, 'p').replace(/MpLp(Lp)+Z/g, '')).toBe('')
        expect(['base', 'shadow']).toContain(p.tone)
      }
      expect(drawn.box.every(Number.isFinite)).toBe(true)
    }
  })

  it('draws each form in the shadow tone and over it what the light reaches', () => {
    const tones = drawHand(shape('open'), up).pieces.filter(p => !p.nail).map(p => p.tone)
    // The palm and five digits: a shadow and a base each, the shadow first.
    expect(tones).toEqual(Array.from({ length: 6 }, () => ['shadow', 'base']).flat())
  })

  it('shows its nails from the back and none from the palm', () => {
    const nails = (turn: number) => drawHand(shape('open'), { ...up, turn }).pieces.filter(p => p.nail).length
    expect(nails(0)).toBe(5)
    expect(nails(180)).toBe(0)
  })

  it('is the same hand mirrored on the left side', () => {
    const r = drawHand(RESTING, { ...up, turn: 62 }).box, l = drawHand(RESTING, { ...up, turn: 62, k: -1 }).box
    expect(l[0]).toBeCloseTo(-r[2])
    expect(l[2]).toBeCloseTo(-r[0])
    expect(l[1]).toBeCloseTo(r[1])
    expect(l[3]).toBeCloseTo(r[3])
  })

  it('is narrower from its side, and shorter with its fingertips toward the viewer', () => {
    const box = (v: Partial<HandView>) => drawHand(shape('flat'), { ...up, ...v }).box
    const across = (b: number[]) => b[2] - b[0], along = (b: number[]) => b[3] - b[1]
    expect(across(box({ turn: 90 }))).toBeLessThan(across(box({})) * 0.75)
    expect(along(box({ tip: 60 }))).toBeLessThan(along(box({})) * 0.7)
    expect(along(box({}))).toBeGreaterThan(HAND_CM)
  })

  it('is as large as its scale, and broader by `wide` across only', () => {
    const one = drawHand(shape('flat'), up).box, two = drawHand(shape('flat'), { ...up, scale: 2 }).box, broad = drawHand(shape('flat'), { ...up, wide: 1.3 }).box
    expect(two[3] - two[1]).toBeCloseTo((one[3] - one[1]) * 2, 0)
    expect(broad[2] - broad[0]).toBeGreaterThan((one[2] - one[0]) * 1.2)
    expect(Math.abs((broad[3] - broad[1]) - (one[3] - one[1]))).toBeLessThan(1)
  })

  it('turns as its arm lies when its pose does not say: hanging, from the thumb\'s side; held out or raised, from the back', () => {
    expect(handTurn([0, 0], [0, 10])).toBe(62)
    expect(handTurn([0, 0], [10, 0])).toBe(18)
    expect(handTurn([0, 0], [0, -10])).toBe(18)
  })
})

describe('the hand on the figure', () => {
  it('is made by the renderer: the hand part has no shapes of its own, and each side draws a hand', () => {
    const part = lib.parts.find(p => p.id === 'body.hand')!
    expect(part.made).toBe('hand')
    expect(part.shapes).toEqual([])
    expect(handsOf(lib, 'standing').length).toBeGreaterThanOrEqual(24)
    // A hand part that is not made (an older library's, the admin's own drawing) draws only its own shapes.
    const plain = { ...lib, parts: lib.parts.map(p => (p.id === 'body.hand' ? { ...p, made: null } : p)) }
    expect(handsOf(plain, 'standing')).toEqual([])
  })

  it('is in the skin\'s colour, its shadow and a paler nail', () => {
    const fills = new Set(handsOf(lib, 'standing').map(s => s.fill))
    const skin = renderLook(lib, look('standing')).shapes.find(s => s.part === 'body.torso' && s.tone === 'base')!.fill
    expect(fills.has(skin)).toBe(true)
    expect(fills.size).toBe(3)
  })

  it('takes its shape from its pose, and is at rest where the pose names none', () => {
    const hands = (pose: string) => layoutOf(lib, look(pose)).hands
    expect(handShapeOf(lib.hands, hands('pointing').R).id).toBe('pointing')
    expect(handShapeOf(lib.hands, hands('pointing').L).id).toBe('relaxed')
    expect(hands('standing')).toEqual({})
    expect(handShapeOf(lib.hands, { shape: 'gone' }).id).toBe('relaxed')
    expect(handShapeOf([], { shape: 'fist' })).toBe(RESTING)
    expect(handShapeOf(undefined, undefined)).toBe(RESTING)
    expect(handsOf(lib, 'pointing').map(s => s.d).join('')).not.toBe(handsOf(lib, 'standing').map(s => s.d).join(''))
  })

  it('has the eight starter hand shapes, and every starter pose names one of them', () => {
    expect(lib.hands.map(h => h.id)).toEqual(['relaxed', 'open', 'fist', 'pointing', 'gripping', 'flat', 'curled', 'spread'])
    expect(lib.hands[0]).toBe(RESTING)
    const ids = new Set(lib.hands.map(h => h.id))
    for (const pose of lib.poses) for (const hand of Object.values(pose.hands ?? {})) expect(ids.has(hand!.shape)).toBe(true)
    expect(lib.poses.filter(p => !p.emotion && p.hands).map(p => p.id)).toEqual(['sitting', 'crossed', 'hips', 'pointing'])
  })

  it('keeps its own length whatever its pose\'s reach, and is broader for its length on a child and a heavy body', () => {
    const view = (pose: string, body: Partial<CreatorBodySliders> = {}) => {
      const L = layoutOf(lib, look(pose, body))
      return { v: handViewOf(lib.body, L.figure, L.skeleton.R, 1, L.hands.R), F: L.figure }
    }
    const adult = view('standing')
    expect(adult.v.scale).toBeCloseTo(adult.F.limbs.hand.length / HAND_CM)
    expect(adult.v.wide).toBeCloseTo(1, 2)
    expect(adult.v.turn).toBeGreaterThan(55)
    expect(view('sitting').v.scale).toBeCloseTo(adult.v.scale)
    expect(view('sitting').v).toMatchObject({ turn: 8, tip: 20 })
    expect(view('standing', { age: 'child', cm: null, height: 0 }).v.wide).toBeGreaterThan(1.1)
    expect(view('standing', { weight: 1.9 }).v.wide).toBeGreaterThan(1.08)
    expect(view('standing', { age: 'child', cm: null, height: 0 }).v.scale).toBeLessThan(adult.v.scale * 0.85)
  })

  it('is drawn over the body, and under the arms in front when its pose tucks it there', () => {
    const order = (pose: string) => renderLook(lib, look(pose)).shapes.map(s => s.part)
    const standing = order('standing')
    expect(standing.indexOf('body.hand')).toBeGreaterThan(standing.lastIndexOf('body.torso'))
    // Arms crossed: the right hand is tucked under both arms, the left one lies over them.
    const crossed = order('crossed')
    expect(crossed.indexOf('body.hand')).toBeLessThan(crossed.indexOf('body.foreArm'))
    expect(crossed.indexOf('body.hand')).toBeGreaterThan(crossed.lastIndexOf('body.torso'))
    expect(crossed.lastIndexOf('body.hand')).toBeGreaterThan(crossed.lastIndexOf('body.foreArm'))
  })

  it('is inside the figure\'s box', () => {
    // (The pointing finger is the first one, a little shorter than the hand.)
    const d = renderLook(lib, look('pointing')), s = d.skeleton.R
    expect(d.box.x + d.box.w).toBeGreaterThan(s.wrist[0] + (s.fingertips[0] - s.wrist[0]) * 0.9)
    expect(d.box.x + d.box.w).toBeLessThan(s.fingertips[0] + 8)
    expect(d.box.x).toBeLessThan(d.skeleton.L.wrist[0] - 4)
  })
})
