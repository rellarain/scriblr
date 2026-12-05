import { describe, expect, it } from 'vitest'
import type { CreatorLook } from '../../../../../api/types'
import { choose, defaultLook, setColour, setPartColour } from './look'
import { starterLibrary } from './starterSet'
import { describeLook, heightWords, lookDiff } from './words'

const lib = starterLibrary()
// Mara, as the C1 mockup has her: a young adult, slim and a little tall, with brown skin, dark brown almond eyes, curls to the shoulders, a rust cropped jacket over an
// olive tank top, and a belt and a bag.
function mara(): CreatorLook {
  let look: CreatorLook = { ...defaultLook(), body: { ...defaultLook().body, age: 'young', build: -0.5, height: 0.3 } }
  look = setColour(setColour(setColour(look, 'skin', '#8d5a3b'), 'eyes', '#2a1a10'), 'hair', '#1f1a1a')
  for (const [cat, id] of [['brows', 'brows.thick'], ['nose', 'nose.broad'], ['mouth', 'mouth.full'], ['hair', 'hair.shouldercurly'], ['top', 'top.tank'], ['outer', 'outer.cropped'], ['accessory', 'accessory.belt'], ['accessory', 'accessory.bag']] as const) {
    look = choose(look, cat, id)
  }
  return setPartColour(setPartColour(look, 'top.tank', '#7b8440'), 'outer.cropped', '#a5492f')
}

describe('a look in words', () => {
  it('writes each field from the look, and a paragraph that starts with the name', () => {
    const words = describeLook(lib, mara(), 'Mara')
    expect(words.height).toBe('A little taller than most, about 174 cm')
    expect(words.build).toBe('Slim build')
    expect(words.skin).toBe('Brown skin')
    expect(words.eyes).toBe('Dark brown, almond eyes')
    expect(words.hair).toBe('Shoulder-length curly black hair, with a side part')
    expect(words.face).toBe('An oval face with thick straight brows, a broad nose and a full mouth')
    expect(words.style).toMatch(/^Wears a rust cropped jacket over an olive tank top, .* trousers and .* sneakers, with .* belt and .* shoulder bag$/)
    expect(words.voice).toBe('')
    expect(words.appearance).toMatch(/^Mara is a young adult, slim and a little taller than most, with brown skin, dark brown, almond eyes and shoulder-length curly black hair, with a side part\. Wears a rust cropped jacket/)
  })

  it('starts with the age when there is no name, and says what is not there', () => {
    const plain = describeLook(lib, defaultLook())
    expect(plain.appearance).toMatch(/^An adult, with /)
    expect(plain.height).toBe('Of average height, about 170 cm')
    expect(describeLook(lib, choose(defaultLook(), 'hair', null)).hair).toBe('Bald')
    expect(describeLook(lib, choose(choose(defaultLook(), 'hair', null), 'facialHair', 'facial.full')).hair).toMatch(/^Bald; a full beard$/i)
    // a child has no beard in words either; an older face is lined
    const child: CreatorLook = { ...choose(defaultLook(), 'facialHair', 'facial.full'), body: { ...defaultLook().body, age: 'child' } }
    expect(describeLook(lib, child).hair).not.toMatch(/beard/i)
    expect(describeLook(lib, { ...defaultLook(), body: { ...defaultLook().body, age: 'elderly' } }).skin).toMatch(/lined with age$/)
    // nothing worn, nothing said
    const bare = ['top', 'bottom', 'shoes'].reduce((l, c) => choose(l, c as 'top', null), defaultLook())
    expect(describeLook(lib, bare).style).toBe('')
  })

  it('says the marks, the build\'s widths and the height in words', () => {
    const marked = choose(choose(defaultLook(), 'marks', 'marks.freckles'), 'marks', 'marks.scar')
    expect(describeLook(lib, marked).marks).toBe('Freckles and a scar')
    expect(describeLook(lib, marked).appearance).toMatch(/Freckles and a scar\.$/)
    const broad: CreatorLook = { ...defaultLook(), body: { ...defaultLook().body, shoulders: 1.2, neck: 1.2, build: 0.4 } }
    expect(describeLook(lib, broad).build).toBe('Solid build, with wide shoulders and a thick neck')
    expect(heightWords({ ...defaultLook(), body: { ...defaultLook().body, height: 1 } })).toBe('Tall, about 182 cm')
    expect(heightWords({ ...defaultLook(), body: { ...defaultLook().body, height: -1 } })).toBe('Short, about 158 cm')
  })
})

describe('what differs between two looks', () => {
  it('lists the parts that are another choice, a part of several put on or taken off, and nothing for the same look', () => {
    const before = mara()
    let after = choose(choose(before, 'hair', 'hair.shortcurly'), 'marks', 'marks.scar')
    after = choose(choose(after, 'outer', null), 'accessory', 'accessory.bag')
    expect(lookDiff(lib, before, after)).toEqual(['Marks: + scar', 'Hair: Shoulder curls > Short curls', 'Outer: Cropped jacket > none', 'Accessories: − shoulder bag'])
    expect(lookDiff(lib, before, before)).toEqual([])
  })

  it('says the body, the colours and the expression, and leaves out the pose and the tile', () => {
    const a = mara()
    const b: CreatorLook = {
      ...setColour(setPartColour(a, 'top.tank', '#2f4a5a'), 'hair', '#9a958f'), body: { ...a.body, age: 'older', waist: 1.1 }, expression: 'sad', pose: 'walking', tile: '#cfe0dc',
    }
    const lines = lookDiff(lib, a, b)
    expect(lines).toContain('Age: Young adult > Older')
    expect(lines).toContain('Waist: Average > +10 %')
    expect(lines).toContain('Tank top colour: olive > blue')
    expect(lines).toContain('Hair colour: black > grey')
    expect(lines).toContain('Expression: Neutral > Sad')
    expect(lines.some(l => /pose|tile|walking/i.test(l))).toBe(false)
    // the lips: natural (following the skin) and chosen
    expect(lookDiff(lib, a, setColour(a, 'lips', '#a5525a'))).toEqual([expect.stringMatching(/^Lips: natural > /)])
  })
})
