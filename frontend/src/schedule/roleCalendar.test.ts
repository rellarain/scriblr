import { describe, expect, it } from 'vitest'
import { emptyPlanner, type Shift } from '../lib/facets'
import type { PlanItem } from '../plan/planTypes'
import {
  blockEntries, editBlock, helperEntries, hoursOf, lanesOf, mondayOf, planEntries, readingDues, removeBlock, slotOfTime, timeOfSlot, weekDays, weeklyOn,
  writingEntries, type Entry, type RoleBlock,
} from './roleCalendar'

const block = (patch: Partial<RoleBlock> = {}): RoleBlock => ({
  id: 'b1', role: 'reading', kind: 'club', title: 'Book club', date: '2026-12-03', startSlot: 114, endSlot: 120, allDay: false,
  recurrence: null, pauses: [], skipped: [], overrides: {}, note: '', ...patch,
})
const weekly = block({ recurrence: weeklyOn([3], '2026-12-03') })
const shift: Shift = { id: 's1', title: 'Chapter 12', facet: 'draft', date: '2026-11-30', startSlot: 54, endSlot: 66, targetNodeId: null, targetTree: null, target: null, recurrence: weeklyOn([0, 2], '2026-11-30'), pauses: [], skipped: [], overrides: {} }

describe('the Schedule calendar (UUI U5)', () => {
  it('works out weeks and times', () => {
    expect(mondayOf('2026-12-05')).toBe('2026-11-30')
    expect(weekDays('2026-11-30')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect([slotOfTime('09:30'), slotOfTime('19:00'), timeOfSlot(57), timeOfSlot(0)]).toEqual([57, 114, '09:30', '00:00'])
  })

  it("lists a block on each of its days, a deadline for the whole day, and a writing shift under its project's name", () => {
    const deadline = block({ id: 'b2', role: 'learning', kind: 'deadline', title: 'Quiz due', date: '2026-12-05', allDay: true, startSlot: 0, endSlot: 144 })
    const entries = blockEntries([weekly, deadline], '2026-11-30', '2026-12-13')
    expect(entries.map(e => [e.id, e.allDay, e.sub])).toEqual([
      ['block:b1:2026-12-03', false, 'Book club · 19:00–20:00 · repeats'],
      ['block:b1:2026-12-10', false, 'Book club · 19:00–20:00 · repeats'],
      ['block:b2:2026-12-05', true, 'Deadline'],
    ])
    const writing = writingEntries([{ id: 'p1', label: 'Harbour Lights', planner: { ...emptyPlanner(), shifts: [shift] } }], '2026-11-30', '2026-12-06')
    expect(writing.map(e => [e.date, e.title, e.sub, e.role])).toEqual([
      ['2026-11-30', 'Chapter 12', 'Harbour Lights · 09:00–11:00 · repeats', 'writing'],
      ['2026-12-02', 'Chapter 12', 'Harbour Lights · 09:00–11:00 · repeats', 'writing'],
    ])
  })

  it('changes a repeating block on one day, from a day on, or on every day, and removes it a day or wholly', () => {
    let n = 0
    const id = () => `new${++n}`
    const one = editBlock([weekly], 'b1', '2026-12-10', { startSlot: 108 }, 'this', id)
    expect(one).toHaveLength(1)
    expect(one[0].overrides['2026-12-10']).toEqual({ startSlot: 108 })
    expect(blockEntries(one, '2026-12-10', '2026-12-10')[0].startSlot).toBe(108)
    const split = editBlock([weekly], 'b1', '2026-12-10', { title: 'Club (new room)' }, 'following', id)
    expect(split.map(b => [b.id, b.title, b.recurrence?.until ?? null, b.role, b.kind])).toEqual([
      ['b1', 'Book club', '2026-12-09', 'reading', 'club'], ['new1', 'Club (new room)', null, 'reading', 'club'],
    ])
    expect(editBlock([weekly], 'b1', '2026-12-10', { endSlot: 126 }, 'all', id)[0].endSlot).toBe(126)
    expect(removeBlock([weekly], 'b1', '2026-12-10')[0].skipped).toEqual(['2026-12-10'])
    expect(removeBlock([weekly], 'b1', null)).toEqual([])
    expect(weeklyOn([], '2026-12-03')).toBeNull()
  })

  it('puts helper weeks, books due back and Project Plan dates on their days', () => {
    const helper = helperEntries([
      { week: 'this', value: { start: '2026-11-30', blocks: [{ day: 0, start: 13, hours: 4 }], hours: 4, own: true } },
      { week: 'next', value: { start: '2026-12-07', blocks: [{ day: 1, start: 9, hours: 2 }], hours: 2, own: true } },
    ], '2026-11-30', '2026-12-13')
    expect(helper.map(e => [e.date, e.startSlot, e.endSlot, e.sub])).toEqual([
      ['2026-11-30', 78, 102, '13:00–17:00 · this week, fixed'], ['2026-12-08', 54, 66, '9:00–11:00 · next week'],
    ])
    const holdings = [
      { id: 'h1', bookId: 'salt', kind: 'borrowed', status: 'active', startedAt: '', dueAt: '2026-12-06T23:59:00Z', endedAt: null, credits: 1, opened: true, openedAt: null, lentTo: null, lentUntil: null },
      { id: 'h2', bookId: 'old', kind: 'borrowed', status: 'returned', startedAt: '', dueAt: '2026-12-04T00:00:00Z', endedAt: null, credits: 1, opened: true, openedAt: null, lentTo: null, lentUntil: null },
    ] as const
    expect(readingDues([...holdings], id => (id === 'salt' ? 'The Salt Road' : id), '2026-11-30', '2026-12-06').map(e => [e.title, e.date, e.allDay])).toEqual([['Due back: The Salt Road', '2026-12-06', true]])
    const item = (patch: Partial<PlanItem>): PlanItem => ({
      id: 'i1', nodeId: 'n', kind: 'task', title: 'Shelf limits copy', notes: '', parentId: null, ordered: false, order: 0, status: 'todo', priority: 'normal',
      start: '2026-12-01', due: '2026-12-02', assignee: { kind: 'staff', id: 'owner' }, claimedBy: '', statementIds: [], recurrence: null, createdAt: '', doneAt: null,
      can: { edit: true, status: true, claim: false }, ...patch,
    })
    const plan = planEntries([item({}), item({ id: 'i2', assignee: { kind: 'staff', id: 'someone' } }), item({ id: 'i3', status: 'done' })], 'owner', '2026-11-30', '2026-12-06')
    expect(plan.map(e => [e.title, e.date])).toEqual([['Plan item starts: Shelf limits copy', '2026-12-01'], ['Plan item due: Shelf limits copy', '2026-12-02']])
  })

  it('puts overlapping blocks side by side, and widens the hours to fit', () => {
    const e = (id: string, startSlot: number, endSlot: number): Entry => ({ id, role: 'admin', title: id, sub: '', date: 'd', startSlot, endSlot, allDay: false, source: { kind: 'block', blockId: id, repeats: false } })
    const lanes = lanesOf([e('a', 54, 66), e('b', 60, 72), e('c', 66, 78), e('d', 90, 96)])
    expect(Object.fromEntries([...lanes].map(([k, v]) => [k, [v.lane, v.lanes]]))).toEqual({ a: [0, 2], b: [1, 2], c: [0, 2], d: [0, 1] })
    expect(hoursOf([e('early', 36, 42), e('late', 126, 132)])).toEqual({ from: 6, to: 22 })
    expect(hoursOf([])).toEqual({ from: 8, to: 20 })
  })
})
