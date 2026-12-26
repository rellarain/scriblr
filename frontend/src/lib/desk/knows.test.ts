import { describe, expect, it } from 'vitest'
import { hollow, knownTo, knows, setKnows, whatTheyKnow } from './knows'

const placed = (over: object = {}) => ({ id: 'a', targetId: 's1', paragraphIndex: null, awareness: null, ...over })

describe('who knows of a placed plotpoint', () => {
  it('reads the old stages as the two switches, as the upgrade does', () => {
    expect(knows({ awareness: 'front' })).toEqual({ reader: true, characters: true })
    expect(knows({ awareness: 'back' })).toEqual({ reader: true, characters: false })
    expect(knows({ awareness: 'mid' })).toEqual({ reader: false, characters: true })
    expect(knows({ awareness: 'off' })).toEqual({ reader: false, characters: false })
    expect(knows({})).toEqual({ reader: true, characters: true })
  })

  it('keeps what is said outright over the old stage', () => {
    expect(knows({ awareness: 'off', readerKnows: true })).toEqual({ reader: true, characters: false })
    expect(knows({ awareness: 'front', charactersKnow: false })).toEqual({ reader: true, characters: false })
    expect(knows({ readerKnows: null, charactersKnow: null, awareness: 'mid' })).toEqual({ reader: false, characters: true })
  })

  it('draws a plotpoint the reader does not know hollow', () => {
    expect(hollow({ awareness: 'mid' })).toBe(true)
    expect(hollow({ readerKnows: false })).toBe(true)
    expect(hollow({})).toBe(false)
  })

  it('says a switch in the desk’s words and lets the old stage go', () => {
    const next = setKnows(placed({ awareness: 'back', knownBy: ['mara'] }), { characters: true })
    expect(next).toMatchObject({ awareness: null, readerKnows: true, charactersKnow: true, knownBy: ['mara'] })
    // Nobody is named while the characters do not know.
    expect(setKnows(next, { characters: false })).toMatchObject({ charactersKnow: false, knownBy: [] })
    expect(setKnows(placed(), { reader: false })).toMatchObject({ readerKnows: false, charactersKnow: true, knownBy: [] })
  })

  it('knows by the pick, or by who is named when nobody is picked', () => {
    expect(knownTo({ knownBy: ['mara'] }, 'mara')).toBe(true)
    expect(knownTo({ knownBy: ['mara'] }, 'factor', ['factor'])).toBe(false)
    expect(knownTo({}, 'factor', ['factor'])).toBe(true)
    expect(knownTo({}, 'factor')).toBe(false)
    expect(knownTo({ charactersKnow: false, knownBy: ['mara'] }, 'mara')).toBe(false)
  })

  it('lists what a character knows by each chapter, at the first they learn it', () => {
    const points = [
      { id: 'gap', placements: [placed({ targetId: 's3', knownBy: ['mara'] }), placed({ id: 'b', targetId: 's1', knownBy: ['factor'] })] },
      { id: 'seal', placements: [placed({ targetId: 's2', knownBy: ['mara'] }), placed({ id: 'b', targetId: 's1', readerKnows: true, charactersKnow: false })] },
      { id: 'coat', placements: [placed({ targetId: 's1' })] },
      { id: 'debt', placements: [placed({ targetId: 'gone', knownBy: ['mara'] })] },
      { id: 'bare' },
    ]
    const chapterOf = (id: string) => ({ s1: 'ch1', s2: 'ch1', s3: 'ch2' } as Record<string, string>)[id] ?? null
    const namedIn = (id: string) => (id === 's1' ? ['mara'] : [])

    expect(whatTheyKnow('mara', points, ['ch1', 'ch2'], chapterOf, namedIn)).toEqual([
      { pointId: 'seal', chapterId: 'ch1', targetId: 's2' },
      { pointId: 'coat', chapterId: 'ch1', targetId: 's1' },
      { pointId: 'gap', chapterId: 'ch2', targetId: 's3' },
    ])
    expect(whatTheyKnow('factor', points, ['ch1', 'ch2'], chapterOf, namedIn)).toEqual([{ pointId: 'gap', chapterId: 'ch1', targetId: 's1' }])
  })
})
