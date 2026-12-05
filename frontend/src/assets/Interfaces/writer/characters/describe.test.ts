import { describe, expect, it } from 'vitest'
import { APPEARANCE_FIELDS, appearanceText, colourName, emptyAppearanceFields, writeFromWords } from './describe'
import { emptyProfile } from './story'

describe('colours in words', () => {
  it('name skin by how light it is', () => {
    expect(colourName('#2b1a12', 'skin')).toBe('deep brown')
    expect(colourName('#8d5a3b', 'skin')).toBe('brown')
    expect(colourName('#e0b08a', 'skin')).toBe('light')
    expect(colourName('#efcdb4', 'skin')).toBe('fair')
  })

  it('name hair, eyes and cloth in the words an author would use', () => {
    expect(colourName('#111111', 'hair')).toBe('black')
    expect(colourName('#c9a063', 'hair')).toBe('golden')
    expect(colourName('#c0301c', 'hair')).toBe('red')
    expect(colourName('#cccccc', 'hair')).toBe('silver')
    expect(colourName('#eeece8', 'hair')).toBe('white')
    expect(colourName('#ecd9a6', 'hair')).toBe('blond')
    expect(colourName('#3e6b5a', 'eye')).toBe('green')
    expect(colourName('#2f4a7a', 'eye')).toBe('blue')
    expect(colourName('#802020', 'cloth')).toBe('red')
    expect(colourName('not a colour', 'cloth')).toBeTruthy()
  })
})

describe('the appearance text of a profile', () => {
  it('is the paragraph, or the pieces joined into sentences, or nothing', () => {
    const p = emptyProfile()
    expect(appearanceText(p)).toBe('')
    expect(appearanceText({ ...p, hair: 'Black, cropped', eyes: 'Grey.' })).toBe('Black, cropped. Grey.')
    expect(appearanceText({ ...p, appearance: '  A tall woman.  ', hair: 'Black' })).toBe('A tall woman.')
  })

  it('lists the empty fields, and writes only the asked-for ones from some words, leaving what is written and what the words leave empty', () => {
    const p = { ...emptyProfile(), hair: 'My own words' }
    expect(emptyAppearanceFields(p)).toEqual(APPEARANCE_FIELDS.map(f => f.key).filter(k => k !== 'hair'))
    const words = Object.fromEntries(APPEARANCE_FIELDS.map(f => [f.key, f.key === 'voice' ? '' : `Words for ${f.key}`])) as Record<(typeof APPEARANCE_FIELDS)[number]['key'], string>
    const next = writeFromWords(p, words, emptyAppearanceFields(p))
    expect(next.hair).toBe('My own words')
    expect(next.eyes).toBe('Words for eyes')
    expect(next.voice).toBe('') // the words have nothing to say about a voice
    expect(p.eyes).toBe('')
    expect(writeFromWords(p, words, ['hair']).hair).toBe('Words for hair')
  })
})
