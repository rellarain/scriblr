import { describe, expect, it } from 'vitest'
import { emptyDay, type DayTotals } from './facets'
import { addDays } from './projection'
import { paceAmount, spanFor, usualPace, weeklyTotals } from './bookGoals'

const TODAY = '2026-11-27'
// A week of `words` net words (spread over its seven days) and `chapters` chapters made, `weeksAgo` weeks before today.
function activity(weeks: Array<{ words: number; chapters?: number }>): Record<string, DayTotals> {
  const daily: Record<string, DayTotals> = {}
  weeks.forEach((w, i) => {
    for (let d = 0; d < 7; d += 1) {
      const day = addDays(TODAY, -(i * 7 + d))
      daily[day] = { ...emptyDay(), draft: d === 0 ? w.words : 0, kinds: d === 0 && w.chapters ? { chapter: w.chapters } : {} }
    }
  })
  return daily
}

describe('the usual pace', () => {
  it('adds up each of the last eight weeks, never below nothing', () => {
    const daily = activity([{ words: 1500 }, { words: -200 }, { words: 900, chapters: 2 }])
    expect(weeklyTotals(daily, 'words', TODAY)).toEqual([1500, 0, 900, 0, 0, 0, 0, 0])
    expect(weeklyTotals(daily, 'chapter', TODAY)).toEqual([0, 0, 2, 0, 0, 0, 0, 0])
  })

  it('is the slower and the faster of the usual weeks', () => {
    const pace = usualPace([1400, 1500, 1600, 1700, 1800, 1900, 2000, 1450])
    expect(pace?.slower).toBeCloseTo(1487.5)
    expect(pace?.faster).toBeCloseTo(1825)
  })

  it('needs two weeks with any work, and is never nothing for a writer who skips weeks', () => {
    expect(usualPace([1500, 0, 0, 0, 0, 0, 0, 0])).toBeNull()
    const pace = usualPace([0, 0, 0, 0, 0, 0, 500, 800])
    expect(pace?.slower).toBeGreaterThan(0)
    expect(pace?.faster).toBeGreaterThanOrEqual(pace?.slower ?? 0)
  })

  it('is said rounded: words to tens or fifties, nodes to halves', () => {
    expect(paceAmount({ slower: 1437, faster: 1912 }, 'words')).toBe('1,450 to 1,900 words')
    expect(paceAmount({ slower: 412, faster: 418 }, 'words')).toBe('410 to 420 words')
    expect(paceAmount({ slower: 1.8, faster: 2.1 }, 'chapter')).toBe('about 2 chapters')
    expect(paceAmount({ slower: 0.4, faster: 1.6 }, 'scene')).toBe('0.5 to 1.5 scenes')
  })
})

describe('how long the rest would take', () => {
  it('runs from the faster pace to the slower', () => {
    const span = spanFor(4000, { slower: 1000, faster: 2000 }, TODAY)
    expect(span).toEqual({ weeksMin: 2, weeksMax: 4, early: '2026-12-11', late: '2026-12-25' })
  })

})

