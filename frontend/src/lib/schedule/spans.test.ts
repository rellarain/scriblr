import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, type Item, type Phase, type SchedulePlan } from '../../api/scheduleApi'
import { addDays } from './dates'
import { computeSpans, itemWindow, progressOf, stageOf } from './spans'

const TODAY = '2027-01-13'
const phase = (id: string, patch: Partial<Phase>): Phase => ({ ...emptyPhase(id, id), laneId: 'book', ...patch })
const ms = (n: number, patch: Partial<Phase['milestones'][number]> = {}) => ({ n, title: `m${n}`, at: null, date: null, locked: false, reached: null, conditions: [], ...patch })
const item = (id: string, patch: Partial<Item>): Item => ({ ...emptyItem(id, 'task', id), ...patch })

function plan(): SchedulePlan {
  return {
    ...emptyPlan(),
    lanes: [{ id: 'book', title: 'Book one', hue: null, separate: false, order: 0 }, { id: 'res', title: 'Research', hue: null, separate: false, order: 1 }],
    phases: [
      phase('PL', { start: '2026-11-09', deadline: { kind: 'loose', date: '2027-01-18', review: '2027-01-13' }, estimate: { hours: 40, basis: 'goals' },
        milestones: [ms(1, { reached: '2027-01-04' }), ms(2)] }),
      phase('DR', { after: ['PL02'], deadline: { kind: 'strict', date: '2027-04-30', review: null }, estimate: { hours: 110, basis: 'goals' },
        milestones: [ms(1, { at: 0.3 }), ms(2, { at: 0.62 }), ms(3)] }),
      phase('RS', { laneId: 'res', start: '2026-12-02', shareEnd: 'DR01', estimate: { hours: 20, basis: 'logged' }, milestones: [ms(1, { at: 0.55 })] }),
      phase('RV', { after: ['DR03'], estimate: { hours: 30, basis: 'goals' }, repeat: { mode: 'count', rounds: 2, until: 'open', round: 1 }, milestones: [ms(1, { at: 0.5 }), ms(2)] }),
      phase('OU', { estimate: { hours: 10, basis: 'goals' } }),
    ],
    items: [
      item('pass', { kind: 'process', phaseId: 'PL', estimateMinutes: 600, steps: [1, 2, 3, 4].map(k => ({ id: `s${k}`, text: '', done: k <= 3, doneOn: null, date: null, time: null, estimateMinutes: null })) }),
      item('lt', { phaseId: 'PL', estimateMinutes: 200, done: '2027-01-10' }),
      item('goal', { kind: 'goal', phaseId: 'PL', estimateMinutes: 200 }),
      item('sprints', { kind: 'routine', phaseId: 'PL', at: [0.5, 1] }),
    ],
  }
}

const spans = (p = plan()) => computeSpans(p, { today: TODAY, weekly: () => [7, 10], goalShare: i => (i.id === 'goal' ? 0.5 : 0) })

describe('spans', () => {
  it('an open phase from its start, to its date; a sequential one the day after its milestone', () => {
    const { byId } = spans()
    expect(byId.PL).toMatchObject({ start: '2026-11-09', end: '2027-01-18', started: true })
    expect(byId.PL.ms.map(m => [m.key, m.date])).toEqual([['PL01', '2027-01-04'], ['PL02', '2027-01-18']])
    expect(byId.DR).toMatchObject({ start: '2027-01-19', end: '2027-04-30', started: false })
    expect(byId.DR.ms[0].date).toBe('2027-02-18')
  })
  it('progress is weighted by expected time, and a measured goal counts its share', () => {
    expect(progressOf(plan().items, 'PL', i => (i.id === 'goal' ? 0.5 : 0))).toBeCloseTo((600 * 0.75 + 200 + 200 * 0.5) / 1000)
    expect(progressOf([item('a', { phaseId: 'X', done: '2027-01-01' }), item('b', { phaseId: 'X' })], 'X')).toBe(0.5)
  })
  it('the estimate range is the hours left on the weekly hours; a strict phase is late when the range runs past its date', () => {
    const { byId } = spans()
    expect([byId.DR.rlo, byId.DR.rhi]).toEqual(['2027-04-06', '2027-05-09']) // 110 hours at 10 and at 7 a week, from 19 Jan
    expect(byId.DR.late).toBe(true)
    expect(byId.OU).toMatchObject({ start: TODAY, started: false })
    expect([byId.OU.rlo, byId.OU.rhi, byId.OU.end]).toEqual(['2027-01-20', '2027-01-23', '2027-01-22']) // free: the middle of its range
  })
  it('a phase that ends at a shared milestone ends on its date, and its owner knows', () => {
    const { byId } = spans()
    expect(byId.RS.end).toBe(byId.DR.ms[0].date)
    expect(byId.RS.ms.map(m => [m.key, m.shared])).toEqual([['RS01', false], ['DR01', true]])
    expect(byId.DR.ms[0].sharedBy).toEqual(['RS'])
  })
  it('a repeating phase has its later rounds after it, each as long, its milestones carried on and fresh', () => {
    const { byId } = spans()
    const rv = byId.RV
    expect(rv.start).toBe('2027-05-01')
    expect(rv.rounds).toHaveLength(1)
    const two = rv.rounds[0]
    expect(rv.end).toBe('2027-05-27')
    expect(two).toMatchObject({ r: 2, n: 2, ghost: false, start: addDays(rv.end, 1), len: rv.len })
    expect(two.ms.map(m => m.key)).toEqual(['RV03', 'RV04'])
    const until = spans({ ...plan(), phases: plan().phases.map(p => (p.id === 'RV' ? { ...p, repeat: { mode: 'until' as const, rounds: 2, until: 'open', round: 1 } } : p)) })
    expect(until.byId.RV.rounds[0].ghost).toBe(true)
    const after = spans({ ...plan(), phases: [...plan().phases, phase('ED', { after: ['RV04'] })] })
    expect(after.byId.ED.start > after.byId.RV.rounds[0].end).toBe(true)
  })
  it('an item has its stretch of its phase and the milestone it comes before', () => {
    const { byId } = spans()
    const sprints = plan().items.find(i => i.id === 'sprints')!
    expect(itemWindow(sprints, byId.PL)).toEqual(['2026-12-14', '2027-01-18'])
    expect(stageOf(sprints, byId.PL)?.key).toBe('PL02')
  })
  it('a loop of phases waiting on each other does not hang', () => {
    const loop = { ...emptyPlan(), phases: [phase('A', { after: ['B01'] }), phase('B', { after: ['A01'] })] }
    const { byId } = computeSpans(loop, { today: TODAY, weekly: () => [5, 5] })
    expect(Object.keys(byId).sort()).toEqual(['A', 'B'])
  })
})
