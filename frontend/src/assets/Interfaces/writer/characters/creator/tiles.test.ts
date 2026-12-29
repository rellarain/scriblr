import { describe, expect, it } from 'vitest'
import type { CreatorLook } from '../../../../../api/types'
import { choose, defaultLook } from './look'
import { renderLook } from './render'
import { starterLibrary } from './starterSet'
import { CLOSE_CLOTHES, LONG_CLOTHES, bodyTileLook, limbBox, limbClothLook } from './tiles'

const lib = starterLibrary()

describe('a picture of a body on the Body tab (FG6)', () => {
  it('is the character standing in close clothes, with what is on the head kept and the rest of the look as it is', () => {
    let look: CreatorLook = { ...defaultLook(), pose: 'sitting', expression: 'happy' }
    for (const [cat, id] of [['outer', 'outer.blazer'], ['accessory', 'accessory.roundglasses'], ['accessory', 'accessory.belt'], ['shoes', 'shoes.boots']] as const) look = choose(look, cat, id)
    const pic = bodyTileLook(lib, look)
    expect(pic.pose).toBe('standing')
    expect(pic.parts).toMatchObject({ top: [CLOSE_CLOTHES.top], bottom: [CLOSE_CLOTHES.bottom], dress: [], outer: [], shoes: [], accessory: ['accessory.roundglasses'] })
    expect(lib.parts.some(p => p.id === CLOSE_CLOTHES.top) && lib.parts.some(p => p.id === CLOSE_CLOTHES.bottom)).toBe(true)
    // the face, the hair, the colours, the body and the expression are the character's own
    expect(pic.parts.hair).toEqual(look.parts.hair)
    expect(pic.colours).toEqual(look.colours)
    expect(pic.body).toEqual(look.body)
    expect(pic.expression).toBe('happy')
    // a dress comes off too
    expect(bodyTileLook(lib, choose(look, 'dress', lib.parts.find(p => p.category === 'dress')!.id)).parts.dress).toEqual([])
  })

  it('keeps the look\'s own clothes when the library has lost one of the two', () => {
    const without = { parts: lib.parts.filter(p => p.id !== CLOSE_CLOTHES.bottom) }
    const look: CreatorLook = { ...defaultLook(), pose: 'walking' }
    expect(bodyTileLook(without, look)).toEqual({ ...look, pose: 'standing' })
  })
})

describe('a picture of one limb (FG7)', () => {
  it('is one box for a limb wherever it ends: five wide to eight tall, the whole limb in it, toward its own side', () => {
    const whole = renderLook(lib, bodyTileLook(lib, defaultLook()))
    for (const id of ['armR', 'armL', 'legR', 'legL'] as const) {
      const box = limbBox(whole, id), s = id.endsWith('R') ? whole.skeleton.R : whole.skeleton.L
      const joints = id.startsWith('arm') ? [s.shoulder, s.elbow, s.wrist, s.fingertips] : [s.hip, s.knee, s.ankle, s.toe]
      expect(box.w / box.h, id).toBeCloseTo(5 / 8)
      for (const p of joints) {
        expect(p[0], id).toBeGreaterThan(box.x + 20)
        expect(p[0], id).toBeLessThan(box.x + box.w - 20)
        expect(p[1], id).toBeGreaterThan(box.y + 10)
        expect(p[1], id).toBeLessThan(box.y + box.h - 10)
      }
      // the same box when the limb ends: it is the skeleton's, which does not
      const ended = renderLook(lib, { ...bodyTileLook(lib, defaultLook()), body: { ...defaultLook().body, limbs: { [id]: { at: 'above' } } } })
      expect(limbBox(ended, id), id).toEqual(box)
    }
    // (the body is beside the limb in its picture: a right limb's box reaches further toward the middle than away from it)
    const arm = limbBox(whole, 'armR'), wrist = whole.skeleton.R.wrist
    expect(wrist[0] - arm.x).toBeGreaterThan(arm.x + arm.w - wrist[0])
  })

  it('wears a long sleeve or trousers for what is done with the cloth, where the library has them', () => {
    const look = bodyTileLook(lib, defaultLook())
    expect(limbClothLook(lib, look, 'armL').parts).toMatchObject({ top: [LONG_CLOTHES.arm[1]], bottom: [CLOSE_CLOTHES.bottom] })
    expect(limbClothLook(lib, look, 'legR').parts).toMatchObject({ top: [CLOSE_CLOTHES.top], bottom: [LONG_CLOTHES.leg[1]] })
    expect(lib.parts.some(p => p.id === LONG_CLOTHES.arm[1]) && lib.parts.some(p => p.id === LONG_CLOTHES.leg[1])).toBe(true)
    expect(limbClothLook({ parts: lib.parts.filter(p => p.id !== LONG_CLOTHES.arm[1]) }, look, 'armL')).toBe(look)
  })
})
