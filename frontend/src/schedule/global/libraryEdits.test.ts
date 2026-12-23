import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, emptyRepeat, type Item, type LibraryEntry, type SchedulePlan } from '../../api/scheduleApi'
import { copyIntoPlan, itemEntry, phaseEntry, renameEntry, usedIn } from './libraryEdits'

const TODAY = '2027-01-13'
const item = (id: string, over: Partial<Item>): Item => ({ ...emptyItem(id, over.kind ?? 'task', over.title ?? id), ...over })

function plan(): SchedulePlan {
  const p = emptyPlan()
  p.lanes = [{ id: 'main', title: 'The book', hue: null, separate: false, order: 0 }, { id: 'ongoing', title: 'Ongoing', hue: null, separate: false, order: 1 }]
  p.phases = [
    { ...emptyPhase('OU', 'Outlining'), laneId: 'main', order: 0, start: '2027-01-04' },
    { ...emptyPhase('DR', 'Drafting'), laneId: 'main', order: 1, after: ['OU01'], milestones: [{ n: 1, title: 'Act one', at: null, date: null, locked: false, reached: null, conditions: [] }, { n: 2, title: 'Done', at: null, date: null, locked: false, reached: null, conditions: [] }] },
  ]
  p.items = [
    item('sprint', { kind: 'routine', title: 'Morning sprint', phaseId: 'DR', laneId: 'main', time: { start: 540, end: 600 }, repeat: { ...emptyRepeat('regular'), days: [0, 2], start: '2027-01-04' } }),
    item('read', { kind: 'checklist', title: 'Read it through', phaseId: 'DR', done: '2027-01-10', steps: [{ id: 's1', text: 'Act one', done: true, doneOn: '2027-01-09', date: null, time: null, estimateMinutes: null }] }),
  ]
  return p
}

const revising: LibraryEntry = {
  id: 'lib_rev', kind: 'phase', title: 'Revising', item: null, durations: [], timesDone: 0, usedIn: [],
  phase: {
    phase: { ...emptyPhase('RV', 'Revising'), description: 'A pass through', repeat: { mode: 'count', rounds: 3, until: 'open', round: 2 }, milestones: [{ n: 1, title: 'Read', at: 0.5, date: '2026-05-01', locked: true, reached: '2026-05-01', conditions: [] }, { n: 2, title: 'Fixed', at: null, date: null, locked: false, reached: null, conditions: [] }] },
    items: [item('notes', { kind: 'checklist', title: 'Clear the notes', phaseId: 'RV', steps: [{ id: 's', text: 'One', done: true, doneOn: '2026-05-01', date: null, time: null, estimateMinutes: null }] })],
  },
}

describe('the library and a plan', () => {
  it('copies a phase in after the lane’s last phase, fresh, with its items', () => {
    const got = copyIntoPlan(plan(), revising, TODAY)!
    expect(got.made).toEqual({ phaseId: 'RE' })
    const rv = got.plan.phases.find(p => p.id === 'RE')!
    expect(rv).toMatchObject({ laneId: 'main', order: 2, start: null, after: ['DR02'], description: 'A pass through', templateId: 'lib_rev', repeat: { mode: 'count', rounds: 3, round: 1 } })
    expect(rv.milestones.map(m => [m.n, m.title, m.reached, m.date, m.locked])).toEqual([[1, 'Read', null, null, false], [2, 'Fixed', null, null, false]])
    const notes = got.plan.items.filter(i => i.phaseId === 'RE')
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ id: 'notes_re', title: 'Clear the notes', templateId: 'lib_rev', addedOn: TODAY, done: null })
    expect(notes[0].steps[0]).toMatchObject({ done: false, doneOn: null })
  })

  it('makes the project’s lane when the plan has none, and starts the phase today', () => {
    const got = copyIntoPlan(emptyPlan(), revising, TODAY)!
    expect(got.plan.lanes).toEqual([{ id: 'main', title: 'The project', hue: null, separate: false, order: 0 }])
    expect(got.plan.phases[0]).toMatchObject({ id: 'RE', laneId: 'main', start: TODAY, after: [] })
  })

  it('copies anything else in as a loose item in Ongoing', () => {
    const entry: LibraryEntry = { id: 'lib_sprint', kind: 'routine', title: 'Morning sprint', item: item('x', { kind: 'routine', title: 'Morning sprint', time: { start: 540, end: 600 }, repeat: emptyRepeat('regular') }), phase: null, durations: [], timesDone: 0, usedIn: [] }
    const got = copyIntoPlan(plan(), entry, TODAY)!
    expect(got.made).toEqual({ itemId: 'morning_sprint' })
    expect(got.plan.items.at(-1)).toMatchObject({ id: 'morning_sprint', kind: 'routine', phaseId: null, laneId: 'ongoing', templateId: 'lib_sprint', time: { start: 540, end: 600 } })
    // Twice: a second id.
    expect(copyIntoPlan(got.plan, entry, TODAY)!.made).toEqual({ itemId: 'morning_sprint_2' })
    expect(copyIntoPlan(plan(), { ...entry, item: null }, TODAY)).toBeNull()
  })

  it('keeps an item, fresh and with no dates, once', () => {
    const p = plan()
    const kept = itemEntry(p.items[0], [])!
    expect(kept).toMatchObject({ id: 'lib_routine_morning_sprint', kind: 'routine', title: 'Morning sprint', usedIn: [] })
    expect(kept.item).toMatchObject({ phaseId: null, laneId: null, time: { start: 540, end: 600 }, repeat: { type: 'regular', days: [0, 2], start: null } })
    expect(itemEntry(p.items[0], [kept])).toBeNull()
    expect(itemEntry(item('g', { kind: 'goal', title: 'Plotlines' }), [])).toBeNull()
    const list = itemEntry(p.items[1], [])!
    expect(list.item).toMatchObject({ done: null })
    expect(list.item!.steps[0]).toMatchObject({ done: false, doneOn: null })
  })

  it('keeps a phase with its milestones and items', () => {
    const kept = phaseEntry(plan(), 'DR', [])!
    expect(kept).toMatchObject({ id: 'lib_phase_drafting', kind: 'phase', title: 'Drafting', item: null })
    expect(kept.phase!.phase).toMatchObject({ start: null, after: [], laneId: null, done: null })
    expect(kept.phase!.phase.milestones.map(m => m.title)).toEqual(['Act one', 'Done'])
    expect(kept.phase!.items.map(i => i.id)).toEqual(['sprint', 'read'])
    expect(kept.phase!.items[1]).toMatchObject({ done: null })
    expect(phaseEntry(plan(), 'NO', [])).toBeNull()
  })

  it('renames an entry and notes where it was used', () => {
    const lib = renameEntry([revising], 'lib_rev', 'Another pass')
    expect(lib[0].title).toBe('Another pass')
    expect(lib[0].phase!.phase.title).toBe('Another pass')
    expect(usedIn(usedIn(lib, 'lib_rev', 'a'), 'lib_rev', 'a')[0].usedIn).toEqual(['a'])
  })
})
