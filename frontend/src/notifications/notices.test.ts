import { describe, expect, it } from 'vitest'
import { FACETS, type RibbonData } from '../lib/facets'
import type { GoalProgress } from '../lib/projection'
import type { ShiftOccurrence } from '../lib/recurrence'
import { goalNotices, scheduleNotices } from './notices'

const shift = (id: string, start: number, end: number, title = 'Chapter 12'): ShiftOccurrence =>
  ({ shiftId: id, date: '2026-12-05', title, startSlot: start, endSlot: end, facet: 'draft', target: null, repeats: false })
const ribbon = (active: number[] = []): RibbonData => {
  const today = Object.fromEntries(FACETS.map(f => [f, Array.from({ length: 144 }, () => 0)])) as RibbonData['today']
  for (const s of active) today.draft[s] = 120
  return { date: '2026-12-05', today, average: today }
}

describe('schedule notices (UUI U4)', () => {
  it('says a session starts within the lead time, once it is that near', () => {
    const now = 80 // 1:20 PM
    expect(scheduleNotices([shift('a', 81, 90)], ribbon(), now).map(n => n.text)).toEqual(['Draft session “Chapter 12” starts at 1:30 PM.'])
    expect(scheduleNotices([shift('a', 82, 90)], ribbon(), now)).toEqual([])
    expect(scheduleNotices([shift('a', 82, 90)], ribbon(), now, 20)[0]).toMatchObject({ key: 'schedule:soon:a:2026-12-05:82', kind: 'schedule', open: { page: 'writer', label: 'Open the schedule' } })
    expect(scheduleNotices([shift('a', 80, 90)], ribbon(), now)).toEqual([]) // already started
  })

  it('says a session that went by with nothing done was missed', () => {
    const missed = scheduleNotices([shift('b', 60, 66, '')], ribbon(), 80)
    expect(missed).toEqual([{ key: 'schedule:missed:b:2026-12-05:60', kind: 'schedule', text: 'Missed: Draft session at 10:00 AM. Move it or let it go.', open: { page: 'writer', target: 'schedule', label: 'Open the schedule' } }])
    expect(scheduleNotices([shift('b', 60, 66)], ribbon([63]), 80)).toEqual([])
    expect(scheduleNotices([shift('b', 60, 66)], ribbon(), 64)).toEqual([]) // not over yet
    expect(scheduleNotices([shift('b', 60, 66)], { ...ribbon(), date: '2026-12-04' }, 80)).toEqual([])
  })
})

const progress = (patch: Partial<GoalProgress> & { goal?: Partial<GoalProgress['goal']> }): GoalProgress => ({
  current: 40_000, pct: 50, today: 0, week: 0, pace: 500, deadline: null, daysLeft: null, needed: null, finishes: null, status: null,
  ...patch,
  goal: { id: 'g1', facet: 'draft', scope: 'project', nodeId: null, kind: null, daily: null, weekly: null, total: 80_000, deadline: null, ...patch.goal },
})
const o = { today: '2026-12-05', week: '2026-11-30', streak: 0, todayActive: true, hour: 12 }

describe('goal and streak notices (UUI U4)', () => {
  it('says a goal was reached, whose it is', () => {
    expect(goalNotices([{ owner: 'Harbour Lights', ownerId: 'p1', p: progress({ current: 80_000, status: 'done' }) }], o)).toEqual([{
      key: 'goals:reached:p1:g1', kind: 'goals', text: 'Goal reached: Harbour Lights’s draft goal (80,000 of 80,000).', open: { page: 'writer', target: 'goals', label: 'Open the goals' },
    }])
    expect(goalNotices([{ owner: null, ownerId: 'account', p: progress({ status: 'done' }) }], o)[0].text).toMatch(/^Goal reached: Your draft goal/)
  })

  it('says a deadline is near, and an estimate slips past it once a week', () => {
    const near = progress({ deadline: '2026-12-07', daysLeft: 2, status: 'behind', finishes: '2027-01-30' })
    expect(goalNotices([{ owner: 'Salt', ownerId: 'p2', p: near }], o).map(n => [n.key, n.text])).toEqual([
      ['goals:deadline:p2:g1:2026-12-07', 'Deadline in 2 days: Salt’s draft goal (40,000 of 80,000).'],
      ['goals:slipping:p2:g1:2026-11-30', 'Behind: at this pace Salt’s draft goal finishes on 2027-01-30, after its deadline (2026-12-07).'],
    ])
    expect(goalNotices([{ owner: 'Salt', ownerId: 'p2', p: progress({ deadline: '2027-03-01', daysLeft: 86, status: 'track', finishes: '2027-02-01' }) }], o)).toEqual([])
  })

  it('says a streak is at risk only in the evening, while today is still empty', () => {
    expect(goalNotices([], { ...o, streak: 12, todayActive: false, hour: 19 }).map(n => n.text)).toEqual(['Streak at risk: a little work today keeps your 12-day streak.'])
    expect(goalNotices([], { ...o, streak: 12, todayActive: false, hour: 17 })).toEqual([])
    expect(goalNotices([], { ...o, streak: 12, todayActive: true, hour: 19 })).toEqual([])
    expect(goalNotices([], { ...o, streak: 1, todayActive: false, hour: 19 })).toEqual([])
  })
})
