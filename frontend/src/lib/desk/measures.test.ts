import { describe, expect, it } from 'vitest'
import { measureOf, sittingLog, trendOf, trendSays, workOf } from './measures'

const counts = (over: Partial<Record<'empty' | 'sketched' | 'drafted' | 'revised' | 'done', number>>) => ({ empty: 0, sketched: 0, drafted: 0, revised: 0, done: 0, ...over })
const day = (draft: number, flagsResolved = 0) => ({ draft, flagsResolved })
const TODAY = '2026-12-26'

describe('how the work is measured', () => {
  it('follows the work: drafting while a scene is still to draft, revising once every scene is drafted', () => {
    expect(workOf(counts({}))).toBe('drafting')
    expect(workOf(counts({ empty: 1, drafted: 5 }))).toBe('drafting')
    expect(workOf(counts({ sketched: 1, revised: 5 }))).toBe('drafting')
    expect(workOf(counts({ drafted: 3, revised: 2 }))).toBe('revising')
  })

  it('measures words against the word goal while drafting', () => {
    expect(measureOf(counts({ empty: 2, drafted: 1 }), 12_000, 80_000)).toEqual({ work: 'drafting', unit: 'words', done: 12_000, of: 80_000, share: 0.15 })
    expect(measureOf(counts({ empty: 2 }), 300, null)).toEqual({ work: 'drafting', unit: 'words', done: 300, of: null, share: null })
    expect(measureOf(counts({ empty: 1 }), 90_000, 80_000).share).toBe(1)
  })

  it('measures scenes revised while revising', () => {
    expect(measureOf(counts({ drafted: 6, revised: 1, done: 1 }), 70_000, 80_000)).toEqual({ work: 'revising', unit: 'scenes', done: 2, of: 8, share: 0.25 })
  })

  it('totals the last seven days and the seven before, and a usual week of the six before those', () => {
    const daily = { '2026-12-26': day(500), '2026-12-24': day(700), '2026-12-22': day(-2000), '2026-12-18': day(900), '2026-12-10': day(400), '2026-12-01': day(600) }
    const t = trendOf(daily, TODAY, 'drafting')
    // Words taken out do not make a week a debt.
    expect(t).toEqual({ thisWeek: 0, lastWeek: 900, usual: 500, days: 2 })
    expect(trendOf({ '2026-12-26': day(500), '2026-12-25': day(250) }, TODAY, 'drafting')).toEqual({ thisWeek: 750, lastWeek: 0, usual: null, days: 2 })
  })

  it('counts notes resolved while revising', () => {
    expect(trendOf({ '2026-12-26': day(0, 3), '2026-12-19': day(40, 1) }, TODAY, 'revising')).toEqual({ thisWeek: 3, lastWeek: 1, usual: null, days: 1 })
  })

  it('says the trend against the week before, and never what was missed', () => {
    expect(trendSays({ thisWeek: 1200, lastWeek: 900, usual: 800, days: 3 }, 'drafting')).toBe('1,200 words in the last seven days over 3 days, more than the seven before (900).')
    expect(trendSays({ thisWeek: 880, lastWeek: 900, usual: null, days: 1 }, 'drafting')).toBe('880 words in the last seven days over 1 day, about the same as the seven before (900).')
    expect(trendSays({ thisWeek: 300, lastWeek: 900, usual: null, days: 2 }, 'drafting')).toBe('300 words in the last seven days over 2 days, fewer than the seven before (900).')
    expect(trendSays({ thisWeek: 1, lastWeek: 0, usual: null, days: 1 }, 'revising')).toBe('1 note resolved in the last seven days over 1 day.')
    const quiet = trendSays({ thisWeek: 0, lastWeek: 0, usual: null, days: 0 }, 'drafting')
    expect(quiet).toMatch(/It will be here when you are back/)
    for (const said of [quiet, trendSays({ thisWeek: 0, lastWeek: 900, usual: 900, days: 0 }, 'drafting')]) expect(said).not.toMatch(/streak|broke|missed|behind/i)
  })

  it('logs the days something was done, the newest first, with no gaps', () => {
    const daily = { '2026-12-26': day(500), '2026-12-23': day(0, 2), '2026-12-20': day(-40), '2026-11-01': day(900) }
    expect(sittingLog(daily, { '2026-12-26': 2, '2026-12-21': 1 }, TODAY)).toEqual([
      { day: '2026-12-26', words: 500, sittings: 2, resolved: 0 },
      { day: '2026-12-23', words: 0, sittings: 0, resolved: 2 },
      { day: '2026-12-21', words: 0, sittings: 1, resolved: 0 },
      { day: '2026-12-20', words: -40, sittings: 0, resolved: 0 },
    ])
    expect(sittingLog(daily, undefined, TODAY, 28, 1)).toHaveLength(1)
  })
})
