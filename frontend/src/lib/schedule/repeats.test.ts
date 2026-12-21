import { describe, expect, it } from 'vitest'
import { emptyRepeat, type Repeat } from '../../api/scheduleApi'
import { addDays, daysInMonth, isLastOfMonth, weekStartOf, weekdayOf } from './dates'
import { daysOf, fallsOn, nextDue, overdueSince, repeatLong, repeatShort } from './repeats'

// Wednesday 13 January 2027 is "today" throughout.
const TODAY = '2027-01-13'
const rep = (patch: Partial<Repeat>): Repeat => ({ ...emptyRepeat('regular'), ...patch })

describe('days', () => {
  it('counts weekdays from Monday and starts weeks where the writer says', () => {
    expect(weekdayOf(TODAY)).toBe(2)
    expect(weekStartOf(TODAY, { kind: 'weekday', weekday: 0 })).toBe('2027-01-11')
    expect(weekStartOf(TODAY, { kind: 'weekday', weekday: 3 })).toBe('2027-01-07')
    expect(weekStartOf('2027-01-20', { kind: 'today' }, TODAY)).toBe('2027-01-20')
    expect(weekStartOf('2027-01-19', { kind: 'today' }, TODAY)).toBe('2027-01-13')
    expect(weekStartOf(TODAY, { kind: 'ago', days: 2 }, TODAY)).toBe('2027-01-11')
    expect(daysInMonth('2028-02-03')).toBe(29)
    expect(isLastOfMonth('2027-02-28')).toBe(true)
  })
})

describe('regular repeats', () => {
  const at = { today: TODAY }
  it('falls on its weekdays, its day of the month, the nth weekday and the last day', () => {
    expect(daysOf(rep({ days: [0, 2, 4] }), '2027-01-11', '2027-01-17', at)).toEqual(['2027-01-11', '2027-01-13', '2027-01-15'])
    expect(fallsOn(rep({ monthDay: 31 }), '2027-02-28', at)).toBe(true)
    expect(fallsOn(rep({ monthDay: 31 }), '2027-01-30', at)).toBe(false)
    expect(daysOf(rep({ nth: { n: 2, weekday: 1 } }), '2027-01-01', '2027-02-28', at)).toEqual(['2027-01-12', '2027-02-09'])
    expect(daysOf(rep({ nth: { n: 5, weekday: 4 } }), '2027-01-01', '2027-01-31', at)).toEqual(['2027-01-29'])
    expect(daysOf(rep({ lastDay: true }), '2027-01-01', '2027-03-31', at)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
  })
  it('keeps to its first and last day, its phase stretch, its number of times and the rest days', () => {
    const daily = rep({ days: [0, 1, 2, 3, 4, 5, 6], start: '2027-01-10', ends: { on: '2027-01-20', times: null, withPhase: false } })
    expect(fallsOn(daily, '2027-01-09', at)).toBe(false)
    expect(fallsOn(daily, '2027-01-21', at)).toBe(false)
    expect(daysOf({ ...daily, ends: { on: null, times: 3, withPhase: false } }, '2027-01-01', '2027-01-31', at)).toEqual(['2027-01-10', '2027-01-11', '2027-01-12'])
    expect(daysOf(daily, '2027-01-01', '2027-01-31', { ...at, window: ['2027-01-14', '2027-01-15'] })).toEqual(['2027-01-14', '2027-01-15'])
    expect(fallsOn(daily, '2027-01-12', { ...at, rest: [{ id: 'r', start: '2027-01-12', end: '2027-01-12', label: '' }] })).toBe(false)
  })
})

describe('irregular repeats', () => {
  it('counted from its first day', () => {
    const r = rep({ type: 'irregular', every: 3, countFrom: 'start', start: '2027-01-01' })
    expect(daysOf(r, TODAY, '2027-01-22', { today: TODAY })).toEqual(['2027-01-13', '2027-01-16', '2027-01-19', '2027-01-22'])
  })
  it('counted from when it was last done, due today once that day has passed, and on past days only when done', () => {
    const r = rep({ type: 'irregular', every: 3, countFrom: 'done', start: '2026-12-01' })
    const at = { today: TODAY, done: ['2027-01-10'] }
    expect(nextDue(r, at)).toBe(TODAY)
    expect(daysOf(r, '2027-01-08', '2027-01-20', at)).toEqual(['2027-01-10', '2027-01-13', '2027-01-16', '2027-01-19'])
    const late = { today: TODAY, done: ['2027-01-05'] }
    expect(nextDue(r, late)).toBe(TODAY)
    expect(overdueSince(r, late)).toBe('2027-01-08')
    expect(overdueSince(r, { today: TODAY, done: ['2027-01-05', TODAY] })).toBeNull()
    expect(fallsOn(r, '2027-01-08', late)).toBe(false)
    expect(nextDue(r, { today: TODAY, done: ['2027-01-12'] })).toBe('2027-01-15')
    expect(addDays('2027-01-12', 3)).toBe('2027-01-15')
  })
  it('weeks are seven days', () => {
    const r = rep({ type: 'irregular', every: 2, unit: 'week', countFrom: 'start', start: '2027-01-04' })
    expect(daysOf(r, TODAY, '2027-02-10', { today: TODAY })).toEqual(['2027-01-18', '2027-02-01'])
    expect(overdueSince(r, { today: TODAY })).toBe('2027-01-04') // its first time went by undone: it is carried to today
    expect(overdueSince(r, { today: TODAY, done: ['2027-01-05'] })).toBeNull()
  })
})

describe('said in words', () => {
  it('short and long', () => {
    expect(repeatShort(rep({ days: [0, 1, 2, 3, 4] }))).toBe('weekdays')
    expect(repeatShort(rep({ days: [0, 2, 4] }))).toBe('Mo We Fr')
    expect(repeatShort(rep({ nth: { n: 1, weekday: 0 } }))).toBe('first Mon')
    expect(repeatLong(rep({ type: 'irregular', every: 3 }))).toBe('Irregular: every 3 days, counted from when it was last done')
    expect(repeatLong(emptyRepeat('eventual'))).toBe('Eventual: once, then kept as a template')
  })
})
