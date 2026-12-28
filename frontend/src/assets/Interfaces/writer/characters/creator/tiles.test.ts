import { describe, expect, it } from 'vitest'
import type { CreatorLook } from '../../../../../api/types'
import { choose, defaultLook } from './look'
import { starterLibrary } from './starterSet'
import { CLOSE_CLOTHES, bodyTileLook } from './tiles'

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
