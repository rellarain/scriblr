import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, type Phase, type SchedulePlan } from '../../api/scheduleApi'
import {
  addLane, addMilestone, addPhase, copyPhase, deletePhase, linkAfter, moveItemToPhase, moveMilestone, movePhase, refused, removeMilestone,
  renamePhaseId, setPhaseEnd, shareMilestone, suggestPhaseId, swapPhase, waitsFor, type Edit,
} from './planEdits'

const TODAY = '2027-01-13'
const ph = (id: string, over: Partial<Phase>): Phase => ({ ...emptyPhase(id, over.title ?? id), ...over })
const ms = (n: number, title = '') => ({ n, title, at: null, date: null, locked: false, reached: null, conditions: [] })

function plan(): SchedulePlan {
  const p = emptyPlan()
  p.lanes = [
    { id: 'main', title: 'The book', hue: null, separate: false, order: 0 },
    { id: 'market', title: 'The marketing', hue: 40, separate: false, order: 1 },
    { id: 'ongoing', title: 'Ongoing', hue: null, separate: true, order: 2 },
  ]
  p.phases = [
    ph('OU', { title: 'Outlining', laneId: 'main', order: 0, start: '2027-01-04', deadline: { kind: 'strict', date: '2027-01-31', review: null }, milestones: [ms(1, 'Done')] }),
    ph('DR', { title: 'Drafting', laneId: 'main', order: 1, after: ['OU01'], deadline: { kind: 'loose', date: '2027-04-30', review: '2027-04-25' }, milestones: [ms(1, 'Act one'), ms(2, 'Done')] }),
    ph('RV', { title: 'Revising', laneId: 'main', order: 2, after: ['DR02'], milestones: [ms(1, 'Done')] }),
    ph('LA', { title: 'Launch', laneId: 'market', order: 0, start: '2027-03-01', deadline: { kind: 'strict', date: '2027-05-01', review: null }, milestones: [ms(1, 'Done')] }),
  ]
  p.items = [{ ...emptyItem('beats', 'process', 'Beat sheet'), phaseId: 'OU', row: 0 }, { ...emptyItem('backup', 'routine', 'Backup'), laneId: 'ongoing' }]
  return p
}
const ok = (e: Edit): SchedulePlan => { if (refused(e)) throw new Error(e.refused); return e }
const byId = (p: SchedulePlan) => Object.fromEntries(p.phases.map(x => [x.id, x]))

describe('ids', () => {
  it('suggests a phase id from its title and keeps it unique', () => {
    expect(suggestPhaseId('Drafting', [])).toBe('DR')
    expect(suggestPhaseId('Drafting', ['DR'])).toBe('DA')
    expect(suggestPhaseId('Cut the adverbs', [])).toBe('CTA')
    expect(suggestPhaseId('', [])).toBe('PA')
  })

  it('renames an id and every milestone key that names it', () => {
    const p = ok(renamePhaseId(plan(), 'DR', 'dft'))
    expect(byId(p).DFT).toBeTruthy()
    expect(byId(p).RV.after).toEqual(['DFT02'])
    expect(refused(renamePhaseId(plan(), 'DR', 'OU'))).toBe(true)
    expect(refused(renamePhaseId(plan(), 'DR', 'ABCD'))).toBe(true)
  })
})

describe('moving and resizing', () => {
  it('moves a phase with its deadline and review', () => {
    const p = ok(movePhase(plan(), 'OU', 7))
    expect(byId(p).OU).toMatchObject({ start: '2027-01-11', deadline: { date: '2027-02-07' } })
    const d = ok(movePhase(plan(), 'DR', -5))
    expect(byId(d).DR).toMatchObject({ start: null, deadline: { date: '2027-04-25', review: '2027-04-20' } })
  })

  it('will not move a free phase that follows another, nor a phase that is done', () => {
    const p = plan()
    p.phases[2] = { ...p.phases[2], deadline: { kind: 'free', date: null, review: null } }
    expect(refused(movePhase(p, 'RV', 3))).toBe(true)
    p.phases[0] = { ...p.phases[0], done: '2027-01-10' }
    expect(refused(movePhase(p, 'OU', 3))).toBe(true)
  })

  it('drags an end no nearer than a week to the start, and keeps the review before it', () => {
    expect(byId(ok(setPhaseEnd(plan(), 'OU', '2027-01-06', '2027-01-04'))).OU.deadline.date).toBe('2027-01-11')
    expect(byId(ok(setPhaseEnd(plan(), 'DR', '2027-04-10', '2027-02-01'))).DR.deadline).toMatchObject({ date: '2027-04-10', review: '2027-04-07' })
  })

  it('moves a milestone along its phase, never off its ends', () => {
    const p = ok(moveMilestone(plan(), 'DR', 1, 0.99))
    expect(byId(p).DR.milestones[0].at).toBe(0.95)
  })
})

describe('sharing and linking', () => {
  it('shares a milestone with a phase in another lane', () => {
    const p = ok(shareMilestone(plan(), 'DR01', 'LA'))
    expect(byId(p).LA.shareEnd).toBe('DR01')
  })

  it('refuses one in the same lane, one reached, and a loop', () => {
    expect(refused(shareMilestone(plan(), 'OU01', 'RV'))).toBe(true)
    const reached = plan()
    reached.phases[1] = { ...reached.phases[1], milestones: [{ ...ms(1), reached: '2027-01-10' }, ms(2)] }
    expect(refused(shareMilestone(reached, 'DR01', 'LA'))).toBe(true)
    const loop = plan()
    loop.phases[0] = { ...loop.phases[0], after: ['LA01'], start: null }
    expect(waitsFor(loop, 'DR')).toEqual(new Set(['OU', 'LA']))
    expect(refused(shareMilestone(loop, 'DR01', 'LA'))).toBe(true)
  })

  it('makes a phase start after a milestone, unless that would make a loop', () => {
    const p = ok(linkAfter(plan(), 'LA01', 'RV'))
    expect(byId(p).RV).toMatchObject({ after: ['LA01'], start: null })
    expect(refused(linkAfter(plan(), 'RV01', 'OU'))).toBe(true)
  })
})

describe('items, lanes and phases', () => {
  it('moves an item into a phase on a row of its own', () => {
    const p = ok(moveItemToPhase(plan(), 'backup', 'OU'))
    expect(p.items[1]).toMatchObject({ phaseId: 'OU', laneId: null, row: 1 })
  })

  it('adds a lane, and a phase after the last of its lane', () => {
    const { plan: p, lane } = addLane(plan(), 'Research')
    expect(lane).toMatchObject({ id: 'lane_research', order: 3 })
    expect(addLane(p, 'Research').lane.id).toBe('lane_research_2')
    const { phase } = addPhase(plan(), 'main', 'Polishing', TODAY)
    expect(phase).toMatchObject({ id: 'PO', order: 3, after: ['RV01'], start: null })
    expect(addPhase(p, 'lane_research', 'Reading', TODAY).phase).toMatchObject({ start: TODAY, after: [] })
  })

  it('copies a phase after its last round, fresh, with a free deadline', () => {
    const p = plan()
    p.items[0] = { ...p.items[0], done: '2027-01-08', steps: [{ id: 's1', text: 'One', done: true, doneOn: '2027-01-08', date: null, time: null, estimateMinutes: null }] }
    const span = { id: 'OU', start: '2027-01-04', end: '2027-01-31', len: 27, started: true, rlo: '', rhi: '', late: false, prog: 1, leftHours: 0, weekly: [1, 2] as [number, number], ms: [], rounds: [] }
    const made = copyPhase(p, 'OU', span, TODAY)
    if ('refused' in made) throw new Error(made.refused)
    expect(made.phase).toMatchObject({ id: 'OT', start: '2027-02-01', deadline: { kind: 'free' }, order: 1 })
    const copied = made.plan.items.find(i => i.phaseId === 'OT')!
    expect(copied).toMatchObject({ done: null, steps: [{ done: false, doneOn: null }] })
    expect(byId(made.plan).DR.order).toBe(2)
  })

  it('swaps a phase with the next in its chain, and what followed the pair follows the new last', () => {
    const p = ok(swapPhase(plan(), 'DR', 1, () => false))
    const q = byId(p)
    expect([q.RV.order, q.DR.order]).toEqual([1, 2])
    expect(q.RV.after).toEqual(['OU01'])
    expect(q.DR.after).toEqual(['RV01'])
    expect(refused(swapPhase(plan(), 'OU', 1, id => id === 'OU'))).toBe(true)
    expect(refused(swapPhase(plan(), 'OU', -1, () => false))).toBe(true)
  })

  it('takes a phase out: its items stay in its lane, and what waited for it opens', () => {
    const p = deletePhase(plan(), 'OU')
    expect(p.items[0]).toMatchObject({ phaseId: null, laneId: 'main' })
    expect(byId(p).DR.after).toEqual([])
  })

  it('adds a milestone before the last, and keeps the last', () => {
    const p = addMilestone(plan(), 'DR', 'Midpoint')
    expect(byId(p).DR.milestones.map(m => [m.n, m.title])).toEqual([[1, 'Act one'], [3, 'Midpoint'], [2, 'Done']])
    expect(refused(removeMilestone(plan(), 'OU', 1))).toBe(true)
    expect(refused(removeMilestone(plan(), 'DR', 2))).toBe(true) // RV waits for DR02
    expect(byId(ok(removeMilestone(plan(), 'DR', 1))).DR.milestones.map(m => m.n)).toEqual([2])
  })
})
