import { describe, expect, it } from 'vitest'
import { fromLegacy, shareAt, statusCounts, sumStatus, unitStatus } from './unitStatus'

const open = { resolvedAt: null }, closed = { resolvedAt: '2026-01-02T00:00:00Z' }

describe('a unit’s status, read from the work', () => {
  it('is empty until there is something, and sketched with a summary or a plotpoint', () => {
    expect(unitStatus({})).toEqual({ status: 'empty', byHand: false })
    expect(unitStatus({ summary: '   ' }).status).toBe('empty')
    expect(unitStatus({ summary: 'She counts them twice.' }).status).toBe('sketched')
    expect(unitStatus({ points: 1 }).status).toBe('sketched')
  })

  it('is drafted with text, and revised once every note on it is resolved', () => {
    expect(unitStatus({ words: 12 }).status).toBe('drafted')
    expect(unitStatus({ words: 12, notes: [closed, open] }).status).toBe('drafted')
    expect(unitStatus({ words: 12, notes: [closed, closed] }).status).toBe('revised')
    // Notes on a unit with no text do not make it revised.
    expect(unitStatus({ summary: 'A plan', notes: [closed] }).status).toBe('sketched')
  })

  it('is never done unless the writer says so, and what is said by hand holds', () => {
    expect(unitStatus({ words: 900, notes: [closed] }).status).not.toBe('done')
    expect(unitStatus({ byHand: 'done' })).toEqual({ status: 'done', byHand: true })
    expect(unitStatus({ byHand: 'empty', words: 900 })).toEqual({ status: 'empty', byHand: true })
  })

  it('reads the bookcase’s words as the desk’s', () => {
    expect(unitStatus({ byHand: 'idea', words: 40 })).toEqual({ status: 'empty', byHand: true })
    expect(unitStatus({ byHand: 'outlined' })).toEqual({ status: 'sketched', byHand: true })
    expect([fromLegacy('drafted'), fromLegacy('revised'), fromLegacy(null), fromLegacy(undefined)]).toEqual(['drafted', 'revised', null, null])
  })
})

describe('a chapter’s and a book’s status, from what is inside', () => {
  it('counts each', () => {
    expect(statusCounts(['empty', 'drafted', 'drafted', 'done'])).toEqual({ empty: 1, sketched: 0, drafted: 2, revised: 0, done: 1 })
  })

  it('is as far as the least far, and begun as soon as one is', () => {
    expect(sumStatus([])).toBeNull()
    expect(sumStatus(['empty', 'empty'])).toBe('empty')
    expect(sumStatus(['empty', 'drafted'])).toBe('sketched')
    expect(sumStatus(['sketched', 'done'])).toBe('sketched')
    expect(sumStatus(['drafted', 'revised', 'done'])).toBe('drafted')
    expect(sumStatus(['revised', 'done'])).toBe('revised')
    expect(sumStatus(['done', 'done'])).toBe('done')
  })

  it('says the share that is at least so far', () => {
    expect(shareAt([], 'drafted')).toBe(0)
    expect(shareAt(['empty', 'sketched', 'drafted', 'done'], 'drafted')).toBe(0.5)
    expect(shareAt(['empty', 'sketched', 'drafted', 'done'], 'empty')).toBe(1)
  })
})
