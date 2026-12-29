import { describe, expect, it } from 'vitest'
import type { CreatorLook } from '../../../../../api/types'
import { AGES } from './figure'
import { HAIRSTYLES } from './hairstyles'
import {
  BODY_GROUPS, BODY_PRESETS, DEFAULT_TILE, OLD_PORTRAIT, PREGNANCY, SITS, STATURES, ageText, bodyOf, buildText, chestText, choose, chosenIn, clothesSwatches, defaultLook,
  hairOfPortrait, heightText, legsText, lookOfPortrait, muscleText, pregnancyOf, presetOf, readOldPortrait, rollLook, setColour, setPartColour, sitsOf, sitsShows, startingLook,
  statureId, weightText, widthText, widthWord, withAge, withPreset, withStature, withWorn,
} from './look'
import { starterLibrary } from './starterSet'

const lib = starterLibrary()
const ids = (cat: string) => new Set(lib.parts.filter(p => p.category === cat).map(p => p.id))

describe('the look a character starts with', () => {
  it('names parts the starter set has, in every category a figure needs, and lets the lips follow the skin', () => {
    const look = defaultLook()
    for (const [cat, chosen] of Object.entries(look.parts)) for (const id of chosen ?? []) expect(ids(cat).has(id), id).toBe(true)
    expect(Object.keys(look.parts).sort()).toEqual(['bottom', 'brows', 'ears', 'eyes', 'hair', 'head', 'mouth', 'nose', 'shoes', 'top'])
    expect(look.colours.lips).toBeUndefined()
    expect(look.tile).toBe(DEFAULT_TILE)
  })

  it('reads what is chosen in a category: the look\'s, else the first of a part of the face, else none', () => {
    const look: CreatorLook = { ...defaultLook(), parts: { hair: ['hair.afro'] } }
    expect(chosenIn(lib, look, 'hair')).toEqual(['hair.afro'])
    expect(chosenIn(lib, look, 'eyes')).toEqual([lib.parts.find(p => p.category === 'eyes')!.id])
    expect(chosenIn(lib, look, 'top')).toEqual([])
  })
})

describe('choosing a part', () => {
  it('puts one of a kind on, or none; and a part of a category of several on or off', () => {
    let look = choose(defaultLook(), 'hair', 'hair.afro')
    expect(look.parts.hair).toEqual(['hair.afro'])
    expect(choose(look, 'hair', null).parts.hair).toEqual([])
    look = choose(look, 'accessory', 'accessory.belt')
    look = choose(look, 'accessory', 'accessory.bag')
    expect(look.parts.accessory).toEqual(['accessory.belt', 'accessory.bag'])
    expect(choose(look, 'accessory', 'accessory.belt').parts.accessory).toEqual(['accessory.bag'])
    expect(choose(look, 'marks', null).parts.marks).toEqual([])
  })

  it('takes off the top and bottoms for a dress, and the dress for a top or bottoms', () => {
    const dressed = choose(defaultLook(), 'dress', 'dress.sundress')
    expect(dressed.parts).toMatchObject({ dress: ['dress.sundress'], top: [], bottom: [] })
    expect(choose(dressed, 'top', 'top.tank').parts).toMatchObject({ top: ['top.tank'], dress: [] })
    expect(choose(dressed, 'bottom', 'bottom.slim').parts).toMatchObject({ bottom: ['bottom.slim'], dress: [] })
    // none of a dress leaves the rest as it is
    expect(choose(dressed, 'dress', null).parts).toMatchObject({ dress: [], top: [], bottom: [] })
  })

  it('gives a garment the colour of the one of its kind it replaces, and keeps the colours of the rest', () => {
    let look = setPartColour(defaultLook(), 'top.tee', '#a5492f')
    look = setPartColour(look, 'shoes.sneakers', '#2f2c2b')
    look = choose(look, 'top', 'top.tank')
    expect(look.partColours).toEqual({ 'top.tank': '#a5492f', 'shoes.sneakers': '#2f2c2b' })
    // a garment that has its own colour keeps it; none takes the colour off
    expect(choose(setPartColour(look, 'top.shirt', '#e9dfc8'), 'top', 'top.shirt').partColours?.['top.shirt']).toBe('#a5492f')
    expect(setPartColour(look, 'top.tank', null).partColours).toEqual({ 'shoes.sneakers': '#2f2c2b' })
  })

  it('sets a slot\'s colour, and none takes it out', () => {
    const look = setColour(defaultLook(), 'lips', '#a5525a')
    expect(look.colours.lips).toBe('#a5525a')
    expect(setColour(look, 'lips', null).colours).not.toHaveProperty('lips')
  })

  it('offers a garment the clothes\' colours, its own slot\'s first, each once', () => {
    const list = clothesSwatches(lib, 'cloth3')
    expect(list.slice(0, 4)).toEqual(lib.palettes.find(p => p.slot === 'cloth3')!.swatches.map(s => s.color))
    expect(new Set(list).size).toBe(list.length)
    expect(list.length).toBeGreaterThan(15)
  })
})

describe('the body', () => {
  it('starts from one of fourteen bodies, none of them the default: it sets the height, the weight, the frame and the chest, and keeps the age', () => {
    const look: CreatorLook = { ...defaultLook(), body: { ...defaultLook().body, age: 'older' } }
    expect(BODY_PRESETS).toHaveLength(14)
    expect(BODY_PRESETS.map(p => p.name)).toEqual(['Slight', 'Lean', 'Wiry', 'Athletic', 'Sturdy', 'Soft', 'Curvy', 'Full hips', 'Round middle', 'Broad top', 'Heavy', 'Very heavy', 'Stocky', 'Tall'])
    expect(presetOf(defaultLook())).toBeNull()
    for (const p of BODY_PRESETS) {
      const next = withPreset(look, p.id)
      expect(presetOf(next)).toBe(p.id)
      expect(bodyOf(next)).toMatchObject({ age: 'older', weight: p.weight, sits: p.sits ?? 'even', muscle: p.muscle ?? 0, shoulders: p.shoulders ?? 1, chest: p.chest ?? 0 })
    }
    // Its height is an adult's; a child takes it as a share of its own.
    expect(bodyOf(withPreset(defaultLook(), 'tall')).cm).toBe(194)
    expect(bodyOf(withPreset(defaultLook(), 'slight')).cm).toBe(158)
    const child = bodyOf(withPreset({ ...defaultLook(), body: { ...defaultLook().body, age: 'child' } }, 'tall')).cm!
    expect(child).toBeGreaterThan(127)
    expect(child).toBeLessThan(160)
    const curvy = withPreset(look, 'curvy')
    expect(presetOf({ ...curvy, body: { ...bodyOf(curvy), waist: 1.27 } })).toBeNull()
    // A new character starts on any one of them.
    expect(presetOf(startingLook(() => 0))).toBe('slight')
    expect(presetOf(startingLook(() => 0.999))).toBe('tall')
    expect(startingLook(() => 0.5).parts).toEqual(defaultLook().parts)
    // Another age keeps how tall the body is for its age.
    const tall = bodyOf(withPreset(defaultLook(), 'tall'))
    expect(withAge(tall, 'child').cm).toBe(Math.round(127 * 194 / 170.25))
    expect(withAge(tall, 'child').weight).toBe(tall.weight)
  })

  it('says the sliders in words', () => {
    expect(heightText(bodyOf(defaultLook()))).toBe('170 cm (5 ft 7 in)')
    expect(heightText({ ...bodyOf(defaultLook()), height: 1 })).toBe('182 cm (6 ft 0 in)')
    expect(heightText({ ...bodyOf(defaultLook()), cm: 158 })).toBe('158 cm (5 ft 2 in)')
    expect(heightText({ ...bodyOf(defaultLook()), age: 'infant' })).toBe('70 cm (2 ft 4 in)')
    expect([weightText(-1), weightText(-0.4), weightText(0), weightText(0.5), weightText(1), weightText(1.9)]).toEqual(['Very slight', 'Slim', 'Average', 'Solid', 'Heavy', 'Very heavy'])
    expect([buildText(-1), buildText(-0.4), buildText(0), buildText(0.4), buildText(1)]).toEqual(['Very slight', 'Slim', 'Average', 'Solid', 'Heavy'])
    expect([widthText(1), widthText(1.04), widthText(0.9)]).toEqual(['Average', '+4 %', '−10 %'])
    expect([chestText(-1), chestText(-0.3), chestText(0), chestText(0.3), chestText(0.6), chestText(1)]).toEqual(['Pecs', 'Light pecs', 'Flat', 'Small breasts', 'Breasts', 'Full breasts'])
    expect(AGES.map(a => ageText(a.id))).toEqual(AGES.map(a => a.name))
    // FG6: every slider says a word. A width is narrower or wider (a neck, a thigh and a calf thinner or thicker), the legs shorter or longer.
    expect([muscleText(0), muscleText(0.3), muscleText(0.45), muscleText(0.8)]).toEqual(['Soft', 'Toned', 'Muscular', 'Very muscular'])
    expect([0.7, 0.9, 0.98, 1, 1.03, 1.1, 1.3].map(v => widthWord('shoulders', v))).toEqual(['Much narrower', 'Narrower', 'Average', 'Average', 'Average', 'Wider', 'Much wider'])
    expect([widthWord('neck', 0.85), widthWord('thighs', 1.2), widthWord('calves', 1.1), widthWord('waist', 0.8), widthWord('hips', 1.05)]).toEqual(['Thinner', 'Much thicker', 'Thicker', 'Much narrower', 'Wider'])
    expect([0.9, 0.96, 1, 1.01, 1.04, 1.1].map(legsText)).toEqual(['Much shorter', 'Shorter', 'Average', 'Average', 'Longer', 'Much longer'])
  })

  it('FG6: the fourteen are under four headings, each body once', () => {
    expect(BODY_GROUPS.map(g => [g.name, g.bodies.length])).toEqual([['Lighter', 4], ['Muscular', 3], ['Fuller', 3], ['Heavier', 4]])
    expect(BODY_GROUPS.flatMap(g => g.bodies).sort()).toEqual(BODY_PRESETS.map(p => p.id).sort())
  })

  it('FG6: where the weight sits is one of five, and shows only on a body that carries more than average weight', () => {
    const b = bodyOf(defaultLook())
    expect(SITS.map(s => s.name)).toEqual(['Evenly', 'Middle', 'Hips and thighs', 'Chest and hips', 'Chest and shoulders'])
    expect(sitsOf(b)).toBe('even')
    expect(sitsOf({ ...b, sits: 'hips' })).toBe('hips')
    expect(sitsOf({ ...b, sits: 'elsewhere' as 'hips' })).toBe('even')
    expect([sitsShows(b), sitsShows({ ...b, weight: -0.5 }), sitsShows({ ...b, weight: 0.25 }), sitsShows({ ...b, weight: 0.3 }), sitsShows({ ...b, build: 0.5 })]).toEqual([false, false, false, true, true])
  })

  it('FG6: a pregnancy is at one of four steps, and a stature is an adult body\'s: neither is on a child or a teenager', () => {
    const b = bodyOf(defaultLook())
    expect(PREGNANCY.map(p => p.name)).toEqual(['Not pregnant', 'Early', 'Midway', 'Late'])
    expect([0, 0.2, 0.34, 0.6, 0.9, 1].map(v => pregnancyOf({ ...b, pregnant: v }))).toEqual([0, 1, 1, 2, 3, 3])
    expect(pregnancyOf({ ...b, pregnant: 1, age: 'child' })).toBe(0)
    expect(pregnancyOf({ ...b, pregnant: 1, age: 'teen' })).toBe(0)
    expect(pregnancyOf({ ...b, pregnant: 1, age: 'young' })).toBe(3)
    expect(STATURES.map(s => s.name)).toEqual(['Average', 'Short stature, short-limbed', 'Short stature, in proportion'])
    expect(statureId(b)).toBe('average')
    expect(statureId({ ...b, stature: 'small' })).toBe('small')
    expect(statureId({ ...b, stature: 'small', age: 'child' })).toBe('average')
  })

  it('FG6: another stature keeps how tall the body is for its stature, and the body it started from', () => {
    const tall = bodyOf(withPreset(defaultLook(), 'tall'))
    const short = withStature(tall, 'shortLimbed')
    expect(short.stature).toBe('shortLimbed')
    expect(short.cm).toBe(Math.round(128 * 194 / 170.25))
    expect(withStature(short, 'small').cm).toBe(Math.round(132 * short.cm! / 128))
    expect(withStature(short, 'average').cm).toBeGreaterThan(192)
    // The starting body stays the one picked, through another stature and another age and back.
    for (const p of BODY_PRESETS) {
      const look = withPreset(defaultLook(), p.id)
      const moved = { ...look, body: withStature(bodyOf(look), 'small') }
      expect(presetOf(moved), p.id).toBe(p.id)
      expect(presetOf({ ...moved, body: withStature(bodyOf(moved), 'average') }), p.id).toBe(p.id)
      expect(presetOf({ ...look, body: withAge(withAge(bodyOf(look), 'teen'), 'adult') }), p.id).toBe(p.id)
      // (FG7) A starting body leaves the limbs as they are, and is still the one picked with a limb that ends.
      const limbs = { legR: { at: 'below' as const, device: 'blade' as const } }
      const ended = withPreset({ ...defaultLook(), body: { ...bodyOf(defaultLook()), limbs } }, p.id)
      expect(bodyOf(ended).limbs, p.id).toEqual(limbs)
      expect(presetOf(ended), p.id).toBe(p.id)
    }
  })
})

describe('a roll of the dice', () => {
  it('makes a whole look of the library\'s parts and colours, and keeps the body and the tile', () => {
    let seed = 7
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
    const start: CreatorLook = { ...defaultLook(), body: { ...defaultLook().body, age: 'child' }, tile: '#cfe0dc', colours: { ...defaultLook().colours, lips: '#a5525a' } }
    // (FG6: the body is the writer's own to set, so the dice leaves all of it.)
    const set: CreatorLook = {
      ...withPreset(defaultLook(), 'curvy'),
      body: { ...bodyOf(withPreset(defaultLook(), 'curvy')), pregnant: 0.67, muscle: 0.3, legs: 1.05, chest: 0.6, limbs: { armR: { at: 'below', device: 'hook', colour: '#a8322d' }, legL: { at: 'above', cloth: 'knotted' } } },
    }
    expect(rollLook(lib, set, rnd).body).toEqual(set.body)
    for (let i = 0; i < 30; i += 1) {
      const look = rollLook(lib, start, rnd)
      expect(look.body).toEqual(start.body)
      expect(look.tile).toBe('#cfe0dc')
      // a child has no beard; the lips follow the new skin
      expect(look.parts.facialHair).toEqual([])
      expect(look.colours.lips).toBeUndefined()
      for (const cat of ['head', 'ears', 'eyes', 'nose', 'mouth', 'shoes'] as const) expect(look.parts[cat]?.length, cat).toBe(1)
      for (const [cat, chosen] of Object.entries(look.parts)) for (const id of chosen ?? []) expect(ids(cat).has(id), id).toBe(true)
      // a dress or a top and bottoms, never both
      expect((look.parts.dress?.length ?? 0) > 0).toBe((look.parts.top?.length ?? 0) === 0 && (look.parts.bottom?.length ?? 0) === 0)
      expect(lib.palettes.find(p => p.slot === 'skin')!.swatches.map(s => s.color)).toContain(look.colours.skin)
    }
  })
})

describe('an old portrait as a look', () => {
  it('takes the face, the build, the age and the colours the portrait chose', () => {
    const p = { ...OLD_PORTRAIT, age: 'older', build: 'broad', headShape: 'heart', ears: 'large', eyes: 'monolid', brows: 'bushy', nose: 'roman', mouth: 'thin', facialHair: 'goatee', skin: '#8d5524', hairColor: '#9a958f', eyeColor: '#3f6b9a', lipColor: null, tileColor: '#d9d0ec', shoulderWidth: 1.1 }
    const look = lookOfPortrait(p)
    expect(look.parts).toMatchObject({ head: ['head.heart'], ears: ['ears.large'], eyes: ['eyes.monolid'], brows: ['brows.bushy'], nose: ['nose.roman'], mouth: ['mouth.thin'], facialHair: ['facial.goatee'] })
    for (const [cat, chosen] of Object.entries(look.parts)) for (const id of chosen ?? []) expect(ids(cat).has(id), id).toBe(true)
    expect(look.body).toMatchObject({ age: 'older', build: 0.2 })
    expect(look.body.shoulders).toBeCloseTo(1.265)
    expect(look.colours).toEqual({ skin: '#8d5524', hair: '#9a958f', eyes: '#3f6b9a' })
    expect(look.tile).toBe('#d9d0ec')
    expect(lookOfPortrait({ ...p, brows: 'none', facialHair: 'none', lipColor: '#a5525a' })).toMatchObject({ parts: { brows: [], facialHair: [] }, colours: { lips: '#a5525a' } })
  })

  it('dresses it in the top of the portrait\'s neckline, in its colour, with trousers and shoes', () => {
    const look = lookOfPortrait({ ...OLD_PORTRAIT, top: 'turtle', topColor: '#2f4a5a' })
    expect(look.parts).toMatchObject({ top: ['top.turtleneck'], bottom: ['bottom.trousers'], shoes: ['shoes.sneakers'] })
    expect(look.partColours).toEqual({ 'top.turtleneck': '#2f4a5a' })
    expect(lookOfPortrait({ ...OLD_PORTRAIT, top: 'sweetheart' }).parts.top).toEqual(['top.scoop'])
  })

  it('reads an old portrait as it was, an id or a colour that is not one as the default', () => {
    expect(readOldPortrait(undefined)).toEqual(OLD_PORTRAIT)
    expect(readOldPortrait({ skin: 'red', hairColor: '#ABCDEF', eyes: 'x'.repeat(60), age: 3, shoulderWidth: 9, lipColor: 'no' })).toMatchObject({
      skin: OLD_PORTRAIT.skin, hairColor: '#abcdef', eyes: OLD_PORTRAIT.eyes, age: 'adult', shoulderWidth: 1.5, lipColor: null,
    })
    // the look an empty portrait becomes is a whole face with the usual clothes
    expect(lookOfPortrait({}).parts).toMatchObject({ head: ['head.oval'], eyes: ['eyes.almond'], hair: ['hair.crop'], top: ['top.tee'] })
  })

  it('finds the nearest hairstyle: each of the starter set as itself, bald as none', () => {
    for (const [id, , h] of HAIRSTYLES) {
      expect(hairOfPortrait({ hairStyle: 'plain', hairFront: 'none', hairline: 'rounded', ...h }), id).toBe(`hair.${id}`)
    }
    expect(hairOfPortrait({ ...OLD_PORTRAIT, hairLength: 'bald' })).toBeNull()
    expect(hairOfPortrait({ ...OLD_PORTRAIT })).toBe('hair.crop')
    // a length the starter set does not have takes the nearest
    expect(hairOfPortrait({ ...OLD_PORTRAIT, hairLength: 'knee', hairTexture: '1A' })).toBe('hair.verylong')
  })
})

describe('worn items', () => {
  it('wears the parts of the items they have, in the item colour, and takes off those of items they do not have', () => {
    const look = choose(defaultLook(), 'accessory', 'accessory.bag')
    expect(withWorn(lib, look, [{ part: 'accessory.bag', held: false, colour: '' }]).parts.accessory).toEqual([])
    const worn = withWorn(lib, choose(defaultLook(), 'outer', 'outer.blazer'), [{ part: 'accessory.bag', held: true, colour: '#4a3121' }, { part: 'outer.longcoat', held: true, colour: '' }])
    expect(worn.parts.accessory).toEqual(['accessory.bag'])
    expect(worn.parts.outer).toEqual(['outer.longcoat'])
    expect(worn.partColours?.['accessory.bag']).toBe('#4a3121')
    // a part two items are tied to is worn while either is had
    expect(withWorn(lib, look, [{ part: 'accessory.bag', held: false, colour: '' }, { part: 'accessory.bag', held: true, colour: '' }]).parts.accessory).toEqual(['accessory.bag'])
    expect(withWorn(lib, look, [])).toBe(look)
  })
})
