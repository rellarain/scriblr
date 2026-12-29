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
    expect(heightWords({ ...defaultLook(), body: { ...defaultLook().body, height: -1 } })).toBe('Short, about 159 cm')
  })

  it('FG6: says where the weight sits, long or short legs, a pregnancy and short stature', () => {
    const body = (patch: Partial<CreatorLook['body']>): CreatorLook => ({ ...defaultLook(), body: { ...defaultLook().body, ...patch } })
    expect(describeLook(lib, body({ weight: 0.9, sits: 'middle' })).build).toBe('Heavy build, carried in the middle')
    expect(describeLook(lib, body({ weight: 0.6, sits: 'hips', hips: 1.15 })).build).toBe('Solid build, carried on the hips and thighs, with wide hips')
    // (an average body carries none to place)
    expect(describeLook(lib, body({ sits: 'middle' })).build).toBe('Average build')
    expect(describeLook(lib, body({ legs: 1.08 })).build).toBe('Average build, with long legs')
    expect(describeLook(lib, body({ legs: 0.92, muscle: 0.6 })).build).toBe('Average build, muscular, with short legs')
    expect(describeLook(lib, body({ pregnant: 0.34 })).build).toBe('Average build; in early pregnancy')
    expect(describeLook(lib, body({ pregnant: 0.34 }), 'Ada').appearance).toMatch(/^Ada is an adult, with /)
    expect(describeLook(lib, body({ pregnant: 0.67 }), 'Ada').appearance).toMatch(/^Ada is an adult, pregnant, with /)
    expect(describeLook(lib, body({ pregnant: 1, weight: -0.5, cm: 185 }), 'Ada').appearance).toMatch(/^Ada is an adult, slim, tall and heavily pregnant, with /)
    expect(describeLook(lib, body({ pregnant: 1, age: 'child' })).build).toBe('Average build')
    expect(heightWords(body({ stature: 'shortLimbed', cm: 128 }))).toBe('Of short stature, about 128 cm')
    expect(describeLook(lib, body({ stature: 'small', cm: 132 }), 'Ada').appearance).toMatch(/^Ada is an adult, of short stature, with /)
    // a child's stature is its age's own
    expect(heightWords(body({ stature: 'small', age: 'child', cm: 127 }))).toBe('Of average height, about 127 cm')
  })

  it('FG7: says a limb that ends, by the character\'s own left and right, and what is in its place', () => {
    const body = (patch: Partial<CreatorLook['body']>): CreatorLook => ({ ...defaultLook(), body: { ...defaultLook().body, ...patch } })
    const one = describeLook(lib, body({ limbs: { armR: { at: 'below', device: 'hook' } } }), 'Ada')
    expect(one.build).toBe('Average build; the left arm ends below the elbow, a split hook in its place')
    expect(one.appearance).toMatch(/^Ada is an adult, with [^.]*\. The left arm ends below the elbow, a split hook in its place\. Wears /)
    const two = describeLook(lib, body({ weight: 0.9, limbs: { legL: { at: 'above' }, armL: { at: 'root', device: 'mechanical', colour: '#a8322d' } } }))
    expect(two.build).toBe('Heavy build; the right arm ends at the shoulder, a mechanical arm in its place; the right leg ends above the knee')
    expect(two.appearance).toMatch(/\. The right arm ends at the shoulder, a mechanical arm in its place; the right leg ends above the knee\. Wears /)
    // nothing said of a whole body, or of a limb that ends nowhere
    expect(describeLook(lib, body({ limbs: {} })).build).toBe('Average build')
    expect(describeLook(lib, body({ limbs: { armR: { at: 'nowhere' as 'end' } } })).appearance).toBe(describeLook(lib, defaultLook()).appearance)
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
    expect(lines).toContain('Waist: Average > Wider')
    expect(lines).toContain('Tank top colour: olive > blue')
    expect(lines).toContain('Hair colour: black > grey')
    expect(lines).toContain('Expression: Neutral > Sad')
    expect(lines.some(l => /pose|tile|walking/i.test(l))).toBe(false)
    // the lips: natural (following the skin) and chosen
    expect(lookDiff(lib, a, setColour(a, 'lips', '#a5525a'))).toEqual([expect.stringMatching(/^Lips: natural > /)])
  })

  it('FG6: says the body\'s other lines as the Body tab says them', () => {
    const a = defaultLook()
    const body = (patch: Partial<CreatorLook['body']>): CreatorLook => ({ ...a, body: { ...a.body, ...patch } })
    expect(lookDiff(lib, a, body({ muscle: 0.8 }))).toEqual(['Muscle: Soft > Very muscular'])
    expect(lookDiff(lib, a, body({ legs: 1.08 }))).toEqual(['Legs: Average > Much longer'])
    expect(lookDiff(lib, a, body({ pregnant: 0.67 }))).toEqual(['Pregnancy: Not pregnant > Midway'])
    expect(lookDiff(lib, a, body({ stature: 'shortLimbed', cm: 128 }))).toEqual(['Height: 170 cm (5 ft 7 in) > 128 cm (4 ft 2 in)', 'Stature: Average > Short stature, short-limbed'])
    // Where the weight sits is said only when one of the two carries some.
    expect(lookDiff(lib, a, body({ sits: 'middle' }))).toEqual([])
    expect(lookDiff(lib, body({ weight: 0.9 }), body({ weight: 0.9, sits: 'middle' }))).toEqual(['Weight sits: Evenly > Middle'])
    // A width in its slider's word; two widths of one word by how far each is from the average.
    expect(lookDiff(lib, a, body({ shoulders: 1.2 }))).toEqual(['Shoulders: Average > Much wider'])
    expect(lookDiff(lib, body({ thighs: 1.05 }), body({ thighs: 1.12 }))).toEqual(['Thighs: +5 % > +12 %'])
  })

  it('FG7: says a limb that ends, and what else of it is another', () => {
    const a = defaultLook()
    const limbs = (l: NonNullable<CreatorLook['body']['limbs']>): CreatorLook => ({ ...a, body: { ...a.body, limbs: l } })
    expect(lookDiff(lib, a, limbs({ armR: { at: 'below' } }))).toEqual(['Left arm: whole > ends below the elbow'])
    expect(lookDiff(lib, limbs({ armR: { at: 'below' } }), a)).toEqual(['Left arm: ends below the elbow > whole'])
    expect(lookDiff(lib, limbs({ armR: { at: 'below' } }), limbs({ armR: { at: 'below', device: 'hook' }, legL: { at: 'joint', device: 'peg' } }))).toEqual([
      'Left arm: ends below the elbow > ends below the elbow, a split hook in its place', 'Right leg: whole > ends at the knee, a peg in its place',
    ])
    // where it ends and what is in its place the same: its cloth, its end, or the device's colour
    expect(lookDiff(lib, limbs({ armR: { at: 'below' } }), limbs({ armR: { at: 'below', cloth: 'pinned', end: 'scar' } }))).toEqual(['Left arm, its sleeve: Shortened > Pinned up', 'Left arm, its end: Plain > A scar line'])
    expect(lookDiff(lib, limbs({ legR: { at: 'above', cloth: 'knotted' } }), limbs({ legR: { at: 'above', cloth: 'hanging' } }))).toEqual(['Left leg, its trouser leg: Knotted > Left hanging'])
    expect(lookDiff(lib, limbs({ legR: { at: 'above', device: 'mechanical' } }), limbs({ legR: { at: 'above', device: 'mechanical', colour: '#a8322d' } }))).toEqual([expect.stringMatching(/^Left leg, its colour: .+ > .+$/)])
    // (under a device the cloth and the end are not seen, so they are not said)
    expect(lookDiff(lib, limbs({ armR: { at: 'below', device: 'hook' } }), limbs({ armR: { at: 'below', device: 'hook', cloth: 'pinned', end: 'nubs' } }))).toEqual([])
    expect(lookDiff(lib, limbs({ armR: { at: 'below' } }), limbs({ armR: { at: 'below' } }))).toEqual([])
  })
})
