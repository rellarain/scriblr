import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { CreatorPart } from '../../src/api/types'
import { mix, shade } from '../../src/assets/Interfaces/writer/characters/portrait/colour'
import { baseBody } from '../../src/assets/Interfaces/writer/characters/creator/starterSet'
import { KEYS, classify, convertOption, headFrame, other, portraitOptions, portraitParts, type Input } from './fromPortrait'

const here = path.dirname(fileURLToPath(import.meta.url))
const base: Record<Input, string> = { skin: '#d9a07a', hairColor: '#3a2a20', browColor: '#33241a', facialHairColor: '#3a2a20', lipColor: '#b4645f', eyeColor: '#5a3a24' }
// A colour the drawing makes from the inputs, classified as the converter does: drawn with the base inputs and with each one changed.
const sort = (make: (c: Record<Input, string>) => string, opacity = 1) =>
  classify(make(base), opacity, base, Object.fromEntries(KEYS.map(k => [k, make({ ...base, [k]: other(base[k]) })])) as Record<Input, string>)

describe('the colours of the portrait in the creator\'s slots', () => {
  it('puts an input in its slot, and anything darker that follows it in its shadow', () => {
    expect(sort(c => c.skin)).toEqual({ slot: 'skin', tone: 'base' })
    expect(sort(c => shade(c.skin, 0.07))).toEqual({ slot: 'skin', tone: 'shadow' })
    expect(sort(c => shade(c.lipColor, 0.13))).toEqual({ slot: 'lips', tone: 'shadow' })
    expect(sort(c => c.eyeColor)).toEqual({ slot: 'eyes', tone: 'base' })
    // The brows are the hair's shadow, the facial hair the hair itself.
    expect(sort(c => c.browColor)).toEqual({ slot: 'hair', tone: 'shadow' })
    expect(sort(c => c.facialHairColor)).toEqual({ slot: 'hair', tone: 'base' })
  })

  it('gives a colour that barely follows an input the white or the dark slot', () => {
    expect(sort(c => mix('#f7f2ec', c.skin, 0.1))).toEqual({ slot: 'white', tone: 'base' })
    expect(sort(c => mix('#1d1513', c.browColor, 0.25))).toEqual({ slot: 'dark', tone: 'base' })
    expect(sort(() => '#16100e')).toEqual({ slot: 'dark', tone: 'base' })
  })

  it('makes a faint wash the skin\'s shadow, a blend the shadow of the one it is darker than, and leaves a highlight out', () => {
    expect(sort(c => c.facialHairColor, 0.13)).toEqual({ slot: 'skin', tone: 'shadow' })
    expect(sort(c => mix(c.hairColor, c.skin, 0.42))).toEqual({ slot: 'skin', tone: 'shadow' })
    expect(sort(c => mix(c.skin, c.hairColor, 0.28))).toEqual({ slot: 'skin', tone: 'shadow' })
    expect(sort(c => mix(c.hairColor, '#ffffff', 0.3))).toBeNull()
  })
})

describe('the parts taken from the portrait builder', () => {
  const options = portraitOptions()
  const option = (id: string, category: string) => options.find(o => o.id === id && o.category === category)!

  it('are in the head\'s frame of the base body', () => {
    const body = baseBody()
    const frame = headFrame()
    expect(frame.top).toBe(body.head.top)
    expect(frame.top + frame.H).toBeCloseTo(body.head.chin, 6)
    expect(frame.W).toBe(body.head.half)
    const head = convertOption(option('oval', 'head'))
    const xs = head.shapes[0].points.map(p => p[0]), ys = head.shapes[0].points.map(p => p[1])
    expect(Math.max(...xs)).toBeCloseTo(1, 1)
    expect(Math.min(...xs)).toBeCloseTo(-1, 1)
    expect(Math.min(...ys)).toBeCloseTo(0, 2)
    expect(Math.max(...ys)).toBeCloseTo(1, 2)
  })

  it('keep a paired part\'s right side once when the left is its mirror, and a shape to its side when it is not', () => {
    const ears = convertOption(option('average', 'ears'))
    expect(ears).toMatchObject({ id: 'ears.average', category: 'ears', area: 'head', paired: true, z: 19, slot: 'skin' })
    expect(ears.shapes.map(s => [s.tone, s.side])).toEqual([['base', undefined], ['shadow', undefined]])
    expect(ears.shapes.every(s => s.points.every(p => p[0] > 0))).toBe(true)
    // The light on each eye comes from the same side, so the left eye's catch light is not the right one's mirror.
    const eyes = convertOption(option('almond', 'eyes'))
    expect(eyes.slot).toBe('eyes')
    expect(eyes.shapes.filter(s => s.slot === 'white' && s.side).map(s => s.side)).toEqual(['R', 'L'])
  })

  it('layer a part from several drawings (the beard under the mouth, the moustache over it; hair behind the body and in front of the face)', () => {
    const beard = convertOption(option('vandyke', 'facialHair'))
    expect(beard.id).toBe('facial.vandyke')
    expect(new Set(beard.shapes.map(s => s.z ?? beard.z))).toEqual(new Set([25, 27]))
    const hair = convertOption(option('verylong', 'hair'))
    expect(hair.z).toBe(1)
    expect(new Set(hair.shapes.map(s => s.z ?? hair.z))).toEqual(new Set([1, 30]))
    // Long hair is drawn whole, below the portrait's tile.
    expect(Math.max(...hair.shapes.flatMap(s => s.points.map(p => p[1])))).toBeGreaterThan(3)
  })

  it('are what starterFace.json holds (run `npm run creator-portrait` after changing the converter)', () => {
    const file = JSON.parse(readFileSync(path.resolve(here, '../../src/assets/Interfaces/writer/characters/creator/starterFace.json'), 'utf-8')) as CreatorPart[]
    expect(file).toEqual(portraitParts())
  }, 30000)
})
