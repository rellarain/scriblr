import { describe, expect, it } from 'vitest'
import type { TimeSystem } from '../api/types'
import {
  choicesOf, compareMoments, countTo, fitValues, formatMoment, formatValues, isComplete, parseValues, patternOf, positionOf, sampleValues, weekdayOf,
} from './calendar'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const gregorian = (over: Partial<TimeSystem> = {}): TimeSystem => ({
  id: 'standard', name: 'Standard date & time',
  units: [
    { id: 'year', label: 'Year', kind: 'number', names: [], holds: 12, start: 1 },
    { id: 'month', label: 'Month', kind: 'named', names: MONTHS, holds: 30, lengths: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], start: 1 },
    { id: 'day', label: 'Day', kind: 'number', names: [], holds: 24, start: 1 },
    { id: 'hour', label: 'Hour', kind: 'number', names: [], holds: 60, start: 0 },
    { id: 'minute', label: 'Minute', kind: 'number', names: [], start: 0 },
  ],
  baseLength: 1 / 60, precision: 'day', pattern: '',
  leaps: [{ unit: 'month', name: 1, add: 1, per: 'year', every: 4, skip: 100, keep: 400 }],
  cycle: { unit: 'day', names: WEEKDAYS, at: { year: 2000, month: 0, day: 1 }, index: 5 },
  ...over,
})
const day = (year: number, month: number, d: number) => ({ year, month: month - 1, day: d })

describe('a calendar of uneven months and leap years', () => {
  const g = gregorian()
  it('counts the days between moments, a leap day every 4 years but not every 100, though every 400', () => {
    const days = (a: ReturnType<typeof day>, b: ReturnType<typeof day>) => countTo(g, b, 2) - countTo(g, a, 2)
    expect(days(day(2000, 1, 1), day(2001, 1, 1))).toBe(366)
    expect(days(day(1900, 1, 1), day(1901, 1, 1))).toBe(365)
    expect(days(day(2100, 1, 1), day(2101, 1, 1))).toBe(365)
    expect(days(day(2024, 1, 1), day(2025, 1, 1))).toBe(366)
    expect(days(day(1, 1, 1), day(1884, 10, 12))).toBe(688036)
    // Before the epoch too: years go negative.
    expect(days(day(-1900, 1, 1), day(1884, 10, 12))).toBeGreaterThan(days(day(1, 1, 1), day(1884, 10, 12)))
  })

  it('offers only the days a month has', () => {
    expect(choicesOf(g, 2, day(2000, 2, 1))).toEqual({ from: 1, to: 29 })
    expect(choicesOf(g, 2, day(1900, 2, 1))).toEqual({ from: 1, to: 28 })
    expect(choicesOf(g, 2, day(1884, 10, 1))).toEqual({ from: 1, to: 31 })
    expect(choicesOf(g, 1, {})).toEqual({ names: MONTHS })
    expect(choicesOf(g, 0, {})).toBeNull()
    expect(choicesOf(g, 3, day(1884, 10, 12))).toEqual({ from: 0, to: 23 })
    expect(fitValues(g, day(1900, 2, 30))).toEqual(day(1900, 2, 28))
    expect(isComplete(g, { year: 1884, month: 9 })).toBe(false)
    expect(isComplete(g, day(1884, 10, 12))).toBe(true)
  })

  it('works out the weekday from one known day', () => {
    const name = (v: ReturnType<typeof day>) => WEEKDAYS[weekdayOf(g, v)!]
    expect(name(day(1884, 10, 12))).toBe('Sunday')
    expect(name(day(1900, 3, 1))).toBe('Thursday')
    expect(name(day(2024, 2, 29))).toBe('Thursday')
    expect(name(day(1, 1, 1))).toBe('Monday')
    expect(weekdayOf(g, { year: 1884, month: 9 })).toBeNull()
  })
})

describe('writing and reading a moment', () => {
  const g = gregorian()
  it('writes it in the system\u2019s pattern, or one made from its units', () => {
    expect(patternOf(g)).toBe('{weekday}, {month} {day}, {year}')
    expect(formatValues(g, day(1884, 10, 12))).toBe('Sunday, October 12, 1884')
    expect(formatValues(g, { year: 1884, month: 9 })).toBe('October 1884')
    expect(formatValues(gregorian({ precision: 'minute' }), { ...day(1884, 10, 12), hour: 17, minute: 5 })).toBe('Sunday, October 12, 1884 · 5:05 PM')
    expect(formatValues(g, { ...day(1884, 10, 12), hour: 17 }, '{day}/{month:#}/{year}/{hour:12}{hour:ampm}')).toBe('12/10/1884/5PM')
    expect(formatValues(g, day(1884, 10, 12), '{weekday:abbr} {day:00}.{month:abbr}')).toBe('Sun 12.Oct')
    const weeks: TimeSystem = { id: 'w', name: 'Weeks', units: [{ id: 'week', label: 'Week', kind: 'number', names: [], holds: 7 }, { id: 'day', label: 'Day', kind: 'number', names: [] }] }
    expect(formatValues(weeks, { week: 3, day: 2 })).toBe('Week 3, Day 2')
    expect(formatMoment([g], { system: 'gone', values: { year: 1 } })).toBe('A time in a calendar that is gone')
  })

  it('reads one typed in the pattern, with or without its weekday, and says what is wrong', () => {
    expect(parseValues(g, 'October 12, 1884')).toEqual({ values: day(1884, 10, 12) })
    expect(parseValues(g, 'sunday, oct 12 , 1884')).toEqual({ values: day(1884, 10, 12) })
    expect(parseValues(g, 'October 12, -1900')).toEqual({ values: day(-1900, 10, 12) })
    expect(parseValues(g, 'February 30, 1900')).toEqual({ problem: 'Day goes from 1 to 28 there' })
    expect(parseValues(g, 'Brumaire 12, 1884')).toHaveProperty('problem')
    expect(parseValues(g, '12/10/1884/5PM', '{day}/{month:#}/{year}/{hour:12}{hour:ampm}')).toEqual({ values: day(1884, 10, 12) })
    expect(parseValues(gregorian({ precision: 'hour' }), '12/10/1884/5PM', '{day}/{month:#}/{year}/{hour:12}{hour:ampm}')).toEqual({ values: { ...day(1884, 10, 12), hour: 17 } })
    expect(formatValues(g, sampleValues(g))).toBe('Sunday, October 12, 1884')
  })

  it('reads a year split into millennia, centuries, decades and years as one number (1990) or in pieces (1/9/9/0)', () => {
    const split: TimeSystem = {
      id: 'split', name: 'Split',
      units: [
        { id: 'millennium', label: 'Millennium', kind: 'number', names: [], holds: 10, start: 0 },
        { id: 'century', label: 'Century', kind: 'number', names: [], holds: 10, start: 0 },
        { id: 'decade', label: 'Decade', kind: 'number', names: [], holds: 10, start: 0 },
        { id: 'year', label: 'Year', kind: 'number', names: [], holds: 12, start: 0 },
        { id: 'month', label: 'Month', kind: 'named', names: MONTHS, holds: 30, lengths: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] },
        { id: 'day', label: 'Day', kind: 'number', names: [] },
      ],
      leaps: [{ unit: 'month', name: 1, add: 1, per: 'year', every: 4, skip: 100, keep: 400 }],
      pattern: '{day} {month} {millennium}{century}{decade}{year}',
    }
    const v = { millennium: 1, century: 9, decade: 9, year: 0, month: 1, day: 1 }
    expect(formatValues(split, v)).toBe('1 February 1990')
    expect(formatValues(split, v, '{millennium}/{century}/{decade}/{year}')).toBe('1/9/9/0')
    expect(parseValues(split, '1 February 1990')).toEqual({ values: v })
    // The leap year goes by the whole year: 2000 has a 29 February, 1900 has not.
    expect(choicesOf(split, 5, { millennium: 2, century: 0, decade: 0, year: 0, month: 1 })).toEqual({ from: 1, to: 29 })
    expect(choicesOf(split, 5, { millennium: 1, century: 9, decade: 0, year: 0, month: 1 })).toEqual({ from: 1, to: 28 })
  })
})

describe('systems side by side', () => {
  const earth = gregorian()
  // Venus: days of 2802 hours, two to a year; its year 1, day 1 is Earth's 4 March 1884.
  const venus: TimeSystem = {
    id: 'venus', name: 'Venus',
    units: [{ id: 'year', label: 'Year', kind: 'number', names: [], holds: 2, start: 1 }, { id: 'day', label: 'Day', kind: 'number', names: [], start: 1 }],
    baseLength: 2802, anchor: { system: 'standard', at: { year: 1, day: 1 }, equals: day(1884, 3, 4) },
  }
  const systems = [earth, venus]
  it('meets another at its anchor, and the lengths of their units do the rest', () => {
    const e = (v: ReturnType<typeof day>) => ({ system: 'standard', values: v })
    const vm = (year: number, d: number) => ({ system: 'venus', values: { year, day: d } })
    expect(positionOf(systems, vm(1, 1))).toBeCloseTo(positionOf(systems, e(day(1884, 3, 4))), 6)
    // A Venus day later is 2802 hours (116.75 Earth days) later.
    expect(positionOf(systems, vm(1, 2)) - positionOf(systems, vm(1, 1))).toBeCloseTo(2802, 6)
    expect(compareMoments(systems, vm(1, 2), e(day(1884, 6, 28)))).toBe(1)
    expect(compareMoments(systems, vm(1, 2), e(day(1884, 6, 30)))).toBe(-1)
    expect(compareMoments(systems, e(day(-1900, 1, 1)), e(day(1884, 1, 1)))).toBe(-1)
    // A moment in a system that is gone sorts after any other.
    expect(compareMoments(systems, { system: 'gone', values: { year: 1 } }, vm(1, 1))).toBe(1)
  })

  it('anchors that go round each other place nothing', () => {
    const a: TimeSystem = { ...venus, id: 'a', anchor: { system: 'b', at: {}, equals: {} } }
    const b: TimeSystem = { ...venus, id: 'b', anchor: { system: 'a', at: {}, equals: {} } }
    expect(Number.isNaN(positionOf([a, b], { system: 'a', values: { year: 1, day: 1 } }))).toBe(true)
  })
})
