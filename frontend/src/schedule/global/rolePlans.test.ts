import { describe, expect, it } from 'vitest'
import { emptyItem, type SchedulePlan } from '../../api/scheduleApi'
import { buildBoard } from './board'
import type { Entry, RoleBlock } from '../roleCalendar'
import { blocksFrom, repeatOf, recurrenceOf, roleId, roleOf, rolePlan, roleRef } from './rolePlans'

const TODAY = '2027-01-13' // a Wednesday
const block = (over: Partial<RoleBlock>): RoleBlock => ({
  id: 'b1', role: 'reading', kind: 'club', title: 'Book club', date: '2027-01-07', startSlot: 114, endSlot: 120, allDay: false,
  recurrence: null, pauses: [], skipped: [], overrides: {}, note: '', ...over,
})
const weekly = (days: number[], anchor = '2027-01-07') => ({ kind: 'weekly' as const, every: 1, unit: 'week' as const, days, rangeMax: null, anchor, until: null })
const CLUB = block({ recurrence: weekly([3]), skipped: ['2027-01-14'], done: ['2027-01-07'], overrides: { '2027-01-21': { startSlot: 108 } } })
const DEADLINE = block({ id: 'b2', role: 'learning', kind: 'deadline', title: 'Quiz due', date: '2027-01-15', allDay: true, startSlot: 0, endSlot: 144 })
const DUE: Entry = { id: 'due:book:h1', role: 'reading', title: 'Due back: Salt', sub: 'Borrowed', date: '2027-01-16', startSlot: 0, endSlot: 144, allDay: true, source: { kind: 'due', page: 'reader', label: 'Open the Reader' } }
let n = 0
const newId = () => `new${(n += 1)}`

describe('the roles on the global Schedule', () => {
  it('names a role as a project of its own', () => {
    expect(roleId('reading')).toBe('role:reading')
    expect(roleOf('role:admin')).toBe('admin')
    expect(roleOf('prj-1')).toBeNull()
    expect(roleRef('learning')).toMatchObject({ id: 'role:learning', title: 'Learning' })
  })

  it('makes a role\u2019s plan of its blocks and what falls due', () => {
    const plan = rolePlan('reading', [CLUB, DEADLINE], [DUE])
    expect(plan.lanes).toMatchObject([{ id: 'reading', title: 'Reading', separate: true }])
    expect(plan.items.map(i => [i.id, i.kind, i.laneId, i.date, i.time])).toEqual([
      ['b1', 'routine', 'reading', null, { start: 1140, end: 1200 }],
      ['due:book:h1', 'task', 'reading', '2027-01-16', null],
    ])
    expect(plan.items[0].repeat).toMatchObject({ type: 'regular', days: [3], start: '2027-01-07' })
    expect(plan.occurrences.map(o => [o.date, o.status, o.time?.start ?? null])).toEqual([
      ['2027-01-21', 'moved', 1080], ['2027-01-07', 'done', null], ['2027-01-14', 'skipped', null],
    ])
    const learning = rolePlan('learning', [CLUB, DEADLINE])
    expect(learning.items).toMatchObject([{ id: 'b2', kind: 'task', date: '2027-01-15', time: null }])
  })

  it('shows them on the board as the projects\u2019 items are', () => {
    const plan = rolePlan('reading', [CLUB])
    const board = buildBoard({ today: TODAY, projects: [roleRef('reading')], plans: { 'role:reading': plan }, writer: null })
    expect(board.entriesOn('2027-01-21').map(e => [e.title, e.time?.start])).toEqual([['Book club', 1080]])
    expect(board.entriesOn('2027-01-14').map(e => e.status)).toEqual(['skipped'])
  })

  it('takes a change on the Schedule back to the blocks', () => {
    const before = rolePlan('reading', [CLUB, DEADLINE], [DUE])
    const after: SchedulePlan = {
      ...before,
      items: [
        { ...before.items[0], title: 'The book club', time: { start: 1110, end: 1200 } },
        before.items[1],
        { ...emptyItem('x', 'task', 'Finish Salt'), laneId: 'reading', date: '2027-01-18', time: { start: 600, end: 660 } },
        { ...emptyItem('y', 'task', 'Choose the next book'), laneId: 'reading', date: '2027-01-19' },
      ],
      occurrences: [
        ...before.occurrences.filter(o => o.date !== '2027-01-14'),
        { itemId: 'b1', date: '2027-01-28', status: 'done', doneOn: '2027-01-28', movedTo: null, time: null, steps: [], minutes: 60 },
        { itemId: 'b1', date: '2027-02-04', status: 'moved', doneOn: null, movedTo: '2027-02-05', time: { start: 1140, end: 1200 }, steps: [], minutes: null },
      ],
    }
    n = 0
    const blocks = blocksFrom('reading', [CLUB, DEADLINE], before, after, newId, TODAY)
    expect(blocks.map(b => b.id)).toEqual(['b1', 'b2', 'new2', 'new3', 'new1'])
    const club = blocks[0]
    expect([club.title, club.startSlot, club.endSlot, club.recurrence?.days]).toEqual(['The book club', 111, 120, [3]])
    expect(club.skipped).toEqual(['2027-02-04'])
    expect(club.done).toEqual(['2027-01-07', '2027-01-28'])
    expect(club.overrides).toEqual({ '2027-01-21': { startSlot: 108 } })
    expect(blocks[1]).toBe(DEADLINE)
    expect(blocks.slice(2).map(b => [b.title, b.kind, b.date, b.allDay, b.startSlot, b.recurrence])).toEqual([
      ['Finish Salt', 'session', '2027-01-18', false, 60, null],
      ['Choose the next book', 'session', '2027-01-19', true, 0, null],
      ['The book club', 'club', '2027-02-05', false, 114, null],
    ])
  })

  it('takes an item out with its block, and makes a learning deadline of an item with no time', () => {
    const before = rolePlan('learning', [CLUB, DEADLINE])
    const after = { ...before, items: [{ ...emptyItem('z', 'task', 'Essay due'), laneId: 'learning', date: '2027-01-29' }] }
    n = 0
    expect(blocksFrom('learning', [CLUB, DEADLINE], before, after, newId, TODAY).map(b => [b.id, b.role, b.kind])).toEqual([['b1', 'reading', 'club'], ['new1', 'learning', 'deadline']])
  })

  it('reads a block\u2019s repeat as the Schedule\u2019s, and back', () => {
    expect(repeatOf(weekly([0, 2, 4]), '2027-01-04')).toMatchObject({ type: 'regular', days: [0, 2, 4] })
    expect(repeatOf({ ...weekly([4]), every: 2 }, '2027-01-04')).toMatchObject({ type: 'irregular', every: 2, unit: 'week', countFrom: 'start', start: '2027-01-08' })
    expect(repeatOf({ kind: 'daily', every: 1, unit: 'day', days: [], rangeMax: null, anchor: '2027-01-04', until: '2027-02-01' }, '2027-01-04')).toMatchObject({ type: 'regular', days: [0, 1, 2, 3, 4, 5, 6], ends: { on: '2027-02-01' } })
    expect(repeatOf({ kind: 'interval', every: 3, unit: 'day', days: [], rangeMax: null, anchor: '2027-01-04', until: null }, '2027-01-04')).toMatchObject({ type: 'irregular', every: 3, unit: 'day' })
    expect(recurrenceOf(repeatOf(weekly([1, 3]), '2027-01-05'), '2027-01-05')).toMatchObject({ kind: 'weekly', days: [1, 3], anchor: '2027-01-05' })
    expect(recurrenceOf(null, '2027-01-05')).toBeNull()
  })
})
