import { describe, expect, it } from 'vitest'
import { emptyItem, emptyRepeat, type Item, type Occurrence } from '../../api/scheduleApi'
import { activityGrid, completion, doneGrid, mergeDaily, rates, streak } from './tracking'

const TODAY = '2027-01-13' // a Wednesday
const weekdays: Item = { ...emptyItem('words', 'routine', 'Morning words'), addedOn: '2026-12-01', repeat: { ...emptyRepeat('regular'), days: [0, 1, 2, 3, 4] } }
const occ = (date: string, status: Occurrence['status'] = 'done', steps: string[] = []): Occurrence => ({ itemId: 'words', date, status, doneOn: status === 'done' ? date : null, movedTo: null, time: null, steps, minutes: null })
const totals = (draft: number) => ({ outline: 0, plot: 0, draft, revision: 0, project: 0 })

describe('tracking a routine', () => {
  it('counts a streak back from today, today counting once it is done', () => {
    const done = ['2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12'].map(d => occ(d))
    expect(streak(weekdays, { today: TODAY, occurrences: done })).toBe(4) // the weekend is not due
    expect(streak(weekdays, { today: TODAY, occurrences: [...done, occ(TODAY)] })).toBe(5)
    expect(streak(weekdays, { today: TODAY, occurrences: done.filter(o => o.date !== '2027-01-08') })).toBe(2)
  })

  it('leaves a skipped time out of the streak and the rate', () => {
    const o = [occ('2027-01-11'), occ('2027-01-12', 'skipped')]
    expect(streak(weekdays, { today: TODAY, occurrences: o })).toBe(1)
    expect(completion(weekdays, '2027-01-11', '2027-01-17', { today: TODAY, occurrences: o })).toEqual([1, 1])
  })

  it('rates the week and the month to today, not what is still to come', () => {
    const o = [occ('2027-01-04'), occ('2027-01-05'), occ('2027-01-11'), occ(TODAY)]
    expect(rates(weekdays, '2027-01-11', { today: TODAY, occurrences: o })).toEqual({ week: [2, 3], month: [4, 9] })
  })

  it('grids each day’s share of its tasks done, and nothing on a day it was not due', () => {
    const steps = [{ id: 'a', text: 'Warm up', done: false, doneOn: null, date: null, time: null, estimateMinutes: null }, { id: 'b', text: 'Words', done: false, doneOn: null, date: null, time: null, estimateMinutes: null }]
    const routine = { ...weekdays, steps }
    const grid = doneGrid(routine, { today: TODAY, occurrences: [occ('2027-01-11'), occ('2027-01-12', 'started', ['a'])] }, 1)
    expect(grid.map(g => [g.day.slice(8), g.level])).toEqual([['07', 0], ['08', 0], ['09', null], ['10', null], ['11', 3], ['12', 2], ['13', 0]])
  })

  it('grids each day’s activity against the usual', () => {
    const daily = { '2027-01-11': totals(400), '2027-01-12': totals(900), '2027-01-13': totals(100), '2027-01-10': totals(500) }
    const grid = activityGrid(daily, TODAY, 'draft', 1)
    expect(grid.map(g => g.level)).toEqual([0, 0, 0, 2, 2, 3, 1])
  })

  it('adds the projects’ activity together', () => {
    expect(mergeDaily([{ d: totals(10) }, { d: totals(5), e: totals(1) }])).toEqual({ d: totals(15), e: totals(1) })
  })
})
