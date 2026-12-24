import { describe, expect, it } from 'vitest'
import type { TimeSystem } from '../../../api/types'
import { formatValues, isComplete } from '../../../lib/calendar'
import { TIME_PRESETS, dropAnchorsTo, firstSystem, hasTime, sameMoment, standardSystem } from './timeSystem'

// The calendars a writer starts from, and the small helpers around moments (ST9; the rules themselves are tested in lib/calendar.test.ts).

const preset = (key: string) => TIME_PRESETS.find(p => p.key === key)!.build(key)

describe('the calendars to start from', () => {
  it('builds each with the id it is given, and reads its moments in its pattern', () => {
    expect(TIME_PRESETS.map(p => p.build('x').id)).toEqual(TIME_PRESETS.map(() => 'x'))
    expect(formatValues(preset('weeks'), { week: 3, day: 2 })).toBe('Week 3, Day 2')
    expect(formatValues(preset('seasons'), { year: 12, season: 2, day: 5 })).toBe('Year 12, Autumn, Day 5')
    expect(formatValues(preset('split'), { millennium: 1, century: 9, decade: 9, year: 0, month: 4, day: 2 })).toBe('2 May 1/9/9/0')
  })

  it('has the Gregorian calendar told apart to the day, with its weekdays', () => {
    const s = standardSystem()
    expect(s.units.map(u => u.id)).toEqual(['year', 'month', 'day', 'hour', 'minute'])
    expect(s.precision).toBe('day')
    expect(isComplete(s, { year: 1884, month: 9, day: 12 })).toBe(true)
    expect(formatValues(s, { year: 1884, month: 9, day: 12 })).toBe('Sunday, October 12, 1884')
  })

  it('starts the selector in the project\'s first calendar, or the Gregorian one', () => {
    expect(firstSystem([preset('weeks'), standardSystem()]).id).toBe('weeks')
    expect(firstSystem([]).id).toBe('standard')
  })
})

describe('moments', () => {
  it('knows when one is given', () => {
    expect(hasTime(undefined)).toBe(false)
    expect(hasTime(null)).toBe(false)
    expect(hasTime({ system: 'standard', values: {} })).toBe(false)
    expect(hasTime({ system: 'standard', values: { day: 0 } })).toBe(true)
  })

  it('tells two apart by their calendar and values', () => {
    expect(sameMoment({ system: 'a', values: { year: 1, day: 2 } }, { system: 'a', values: { day: 2, year: 1 } })).toBe(true)
    expect(sameMoment({ system: 'a', values: { year: 1 } }, { system: 'b', values: { year: 1 } })).toBe(false)
    expect(sameMoment({ system: 'a', values: { year: 1 } }, { system: 'a', values: { year: 1, day: 2 } })).toBe(false)
    expect(sameMoment(null, undefined)).toBe(true)
  })

  it('drops the anchors to a calendar that is deleted', () => {
    const systems: TimeSystem[] = [
      { ...preset('weeks'), anchor: { system: 'gone', at: {}, equals: {} } },
      { ...preset('seasons'), anchor: { system: 'weeks', at: {}, equals: {} } },
    ]
    expect(dropAnchorsTo(systems, 'gone').map(s => s.anchor ?? null)).toEqual([null, { system: 'weeks', at: {}, equals: {} }])
  })
})
