import { describe, expect, it } from 'vitest'
import { emptyItem } from '../../api/scheduleApi'
import type { PlanItem } from '../../plan/planTypes'
import type { ScheduleWeek } from '../../support/supportTypes'
import { cardSays, initialsOf, officePlan, planItemOf } from './officePlan'
import { helperBlocksFrom, rolePlan } from './rolePlans'
import { helperEntries } from '../roleCalendar'

const TODAY = '2027-01-13'
const item = (id: string, over: Partial<PlanItem>): PlanItem => ({
  id, nodeId: 'writer', kind: 'task', title: id, notes: '', parentId: null, ordered: true, order: 0, status: 'todo', priority: 'normal', start: null, due: null,
  assignee: null, claimedBy: '', statementIds: [], recurrence: null, createdAt: '2027-01-02T09:00:00Z', doneAt: null, can: { edit: true, status: true, claim: true }, ...over,
})
const NAMES = { person: (id: string) => ({ dana: 'Dana Ruiz', sam: 'Sam Ortiz' } as Record<string, string>)[id] ?? id, assignee: (a: { kind: string; id: string }) => (a.kind === 'team' ? 'Support team' : ({ dana: 'Dana Ruiz', sam: 'Sam Ortiz' } as Record<string, string>)[a.id] ?? a.id) }

describe('the Office\u2019s Project Plan on the Schedule', () => {
  it('makes a procedure a phase in its assignee\u2019s lane, its parts milestones and cards, its SLA its deadline and expected time', () => {
    const view = {
      me: 'dana',
      items: [
        item('release', { kind: 'procedure', title: 'Release the reader', assignee: { kind: 'staff', id: 'dana' }, assignedAt: '2027-01-10T09:00:00Z', sla: { dueAt: '2027-01-17T09:00:00Z', late: false, level: null, to: null } }),
        item('notes', { title: 'Write the notes', parentId: 'release', order: 0, status: 'done', doneAt: '2027-01-12T10:00:00Z' }),
        item('ship', { kind: 'process', title: 'Ship it', parentId: 'release', order: 1, claimedBy: 'sam', status: 'claimed' }),
        item('check', { title: 'Check the build', parentId: 'ship', order: 0 }),
        item('loose', { title: 'Answer the mail', assignee: { kind: 'team', id: 't1' }, due: '2027-01-15' }),
      ],
    }
    const plan = officePlan(view, NAMES, [], TODAY)
    expect(plan.lanes.map(l => [l.id, l.title])).toEqual([['staff:dana', 'Dana Ruiz'], ['team:t1', 'Support team']])
    expect(plan.phases).toHaveLength(1)
    expect(plan.phases[0]).toMatchObject({ id: 'RTR', laneId: 'staff:dana', start: '2027-01-10', deadline: { kind: 'strict', date: '2027-01-17' }, estimate: { hours: 168, basis: 'sla' } })
    expect(plan.phases[0].milestones.map(m => [m.title, m.reached])).toEqual([['Write the notes', '2027-01-12'], ['Ship it', null]])
    expect(plan.items.map(i => [i.id, i.kind, i.title, i.phaseId, i.laneId])).toEqual([
      ['plan:notes', 'task', 'Write the notes \u00b7 done', 'RTR', null],
      ['plan:ship', 'process', 'Ship it \u00b7 SO, claimed', 'RTR', null],
      ['plan:loose', 'task', 'Answer the mail \u00b7 ST, to do', null, 'team:t1'],
    ])
    expect(plan.items[1].steps.map(s => s.text)).toEqual(['Check the build'])
    expect(planItemOf(view, 'plan:ship')?.title).toBe('Ship it')
    expect(initialsOf('Dana Ruiz')).toBe('DR')
    expect(cardSays(view.items[4], NAMES)).toBe('ST, to do')
  })

  it('puts everyone\u2019s helper shifts in their lanes', () => {
    const week = (start: string, blocks: ScheduleWeek['blocks']): ScheduleWeek => ({ start, blocks, hours: 0, own: true })
    const plan = officePlan({ me: 'dana', items: [] }, NAMES, [{ id: 'sam', thisWeek: week('2027-01-11', [{ day: 2, start: 9, hours: 4 }]), nextWeek: week('2027-01-18', []) }], TODAY)
    expect(plan.lanes.map(l => l.title)).toEqual(['Sam Ortiz'])
    expect(plan.items).toMatchObject([{ id: 'shift:sam:this:2', laneId: 'staff:sam', date: '2027-01-13', time: { start: 540, end: 780 }, title: 'Helper shift \u00b7 SO' }])
  })
})

describe('next week\u2019s helper time on the grid', () => {
  const week = (start: string, blocks: ScheduleWeek['blocks']): ScheduleWeek => ({ start, blocks, hours: 0, own: true })
  const THIS = week('2027-01-11', [{ day: 0, start: 9, hours: 4 }])
  const NEXT = week('2027-01-18', [{ day: 1, start: 10, hours: 3 }])
  const before = rolePlan('helper', [], helperEntries([{ week: 'this', value: THIS }, { week: 'next', value: NEXT }], '2027-01-01', '2027-02-01'))

  it('moves, takes out and adds a day of next week, in whole hours, within the allotment', () => {
    const moved = { ...before, items: before.items.map(i => (i.id === 'helper:next:1' ? { ...i, date: '2027-01-21', time: { start: 780, end: 960 } } : i)) }
    expect(helperBlocksFrom(before, moved, NEXT, 10)).toEqual({ blocks: [{ day: 3, start: 13, hours: 3 }] })
    const added = { ...before, items: [...before.items, { ...emptyItem('x', 'task', 'Helper shift'), date: '2027-01-22', time: { start: 540, end: 660 } }] }
    expect(helperBlocksFrom(before, added, NEXT, 10)).toEqual({ blocks: [{ day: 1, start: 10, hours: 3 }, { day: 4, start: 9, hours: 2 }] })
    const gone = { ...before, items: before.items.filter(i => i.id !== 'helper:next:1') }
    expect(helperBlocksFrom(before, gone, NEXT, 10)).toEqual({ blocks: [] })
  })

  it('keeps this week as it is, and next week within the allotment', () => {
    const thisWeek = { ...before, items: before.items.map(i => (i.id === 'helper:this:0' ? { ...i, time: { start: 600, end: 840 } } : i)) }
    expect(helperBlocksFrom(before, thisWeek, NEXT, 10)).toMatchObject({ refused: expect.stringMatching(/^This week/) })
    const tooMuch = { ...before, items: [...before.items, { ...emptyItem('x', 'task', 'More'), date: '2027-01-19', time: { start: 540, end: 1080 } }] }
    expect(helperBlocksFrom(before, tooMuch, NEXT, 10)).toMatchObject({ refused: expect.stringMatching(/That day already/) })
    const over = { ...before, items: [...before.items, { ...emptyItem('y', 'task', 'More'), date: '2027-01-20', time: { start: 540, end: 1080 } }] }
    expect(helperBlocksFrom(before, over, NEXT, 10)).toEqual({ refused: 'Next week holds 10 helper hours, the Office\u2019s allotment.' })
    const outside = { ...before, items: [...before.items, { ...emptyItem('z', 'task', 'Later'), date: '2027-02-02', time: { start: 540, end: 600 } }] }
    expect(helperBlocksFrom(before, outside, NEXT, 10)).toEqual({ refused: 'Helper time is set for next week, from Monday to Sunday.' })
  })
})
