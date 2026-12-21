import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, type Phase, type SchedulePlan, type WriterSchedule } from '../../api/scheduleApi'
import { buildBoard } from './board'
import { HEAD, layoutTimeline } from './timelineLayout'

const TODAY = '2027-01-13' // a Wednesday
const ph = (id: string, over: Partial<Phase>): Phase => ({ ...emptyPhase(id, over.title ?? id), ...over })
const ms = (n: number, title = '') => ({ n, title, at: null, date: null, locked: false, reached: null, conditions: [] })
const PROJECTS = [{ id: 'a', title: 'The Glass Orchard', hue: 210 }, { id: 'b', title: 'Salt Roads', hue: 20 }]
const WRITER: WriterSchedule = { pledge: { low: 6, high: 10, per: 'week', times: [], shares: { a: 50, b: 50 } }, library: [], own: { items: [], occurrences: [] } }

function plans(): Record<string, SchedulePlan> {
  const a = emptyPlan()
  a.lanes = [
    { id: 'main', title: 'The book', hue: null, separate: false, order: 0 },
    { id: 'market', title: 'The marketing', hue: 40, separate: false, order: 1 },
    { id: 'ongoing', title: 'Ongoing', hue: null, separate: true, order: 2 },
  ]
  a.phases = [
    ph('PL', { title: 'Plotting', laneId: 'main', start: '2026-10-01', done: '2026-11-15', deadline: { kind: 'strict', date: '2026-11-15', review: null }, milestones: [{ ...ms(1, 'Done'), reached: '2026-11-15' }] }),
    ph('DR', { title: 'Drafting', laneId: 'main', order: 1, start: '2027-01-04', deadline: { kind: 'strict', date: '2027-03-31', review: null }, milestones: [ms(1, 'Act one'), ms(2, 'Done')] }),
    ph('LA', { title: 'Launch', laneId: 'market', start: '2027-02-01', deadline: { kind: 'strict', date: '2027-04-30', review: null }, shareEnd: 'DR01', milestones: [ms(1, 'Done')] }),
  ]
  a.items = [
    { ...emptyItem('beats', 'process', 'Beat sheet'), phaseId: 'DR', at: [0, 0.5], row: 1 },
    { ...emptyItem('backup', 'routine', 'Backup') },
  ]
  const b = emptyPlan()
  b.lanes = [{ id: 'main', title: 'The project', hue: null, separate: false, order: 0 }]
  b.phases = [ph('OU', { title: 'Outlining', laneId: 'main', start: '2027-01-11', deadline: { kind: 'strict', date: '2027-02-07', review: null } })]
  return { a, b }
}

const board = (projects = PROJECTS) => buildBoard({ today: TODAY, projects, plans: plans(), writer: WRITER })

describe('the focused timeline’s layout', () => {
  it('runs from a fortnight back, from a Monday, past the last end', () => {
    const l = layoutTimeline({ board: board(), axis: 'x', perDay: 10, folded: {}, past: false })
    expect(l.from).toBe('2026-12-28')
    expect(l.to).toBe('2027-04-21') // three months on and a fortnight: Launch ends at DR01, shared, before its own deadline
    expect(l.today).toBe(l.at(TODAY))
    expect(l.dayAt(l.at('2027-02-01') + 4)).toBe('2027-02-01')
    expect(l.ticks[0]).toMatchObject({ label: '2026-12-28', month: true })
  })

  it('groups each project’s lanes at the writer level, and folds the past away', () => {
    const l = layoutTimeline({ board: board(), axis: 'x', perDay: 10, folded: {}, past: false })
    expect(l.lanes.map(r => [r.kind, r.title])).toEqual([
      ['group', 'The Glass Orchard'], ['lane', 'The book'], ['lane', 'The marketing'], ['lane', 'Ongoing'], ['group', 'Salt Roads'], ['lane', 'The project'],
    ])
    expect(l.lanes[1].done).toEqual([{ phaseId: 'PL', title: 'Plotting', done: '2026-11-15' }])
    expect(l.pastCount).toBe(1)
    expect(l.phases.map(p => p.phase.id)).toEqual(['DR', 'LA', 'OU'])
    const shown = layoutTimeline({ board: board(), axis: 'x', perDay: 10, folded: {}, past: true })
    expect(shown.phases.map(p => p.phase.id)).toEqual(['PL', 'DR', 'LA', 'OU'])
    expect(shown.from).toBe('2026-09-28')
  })

  it('places a phase along its days and its cards along its share, row by row', () => {
    const l = layoutTimeline({ board: board(PROJECTS.slice(0, 1)), axis: 'x', perDay: 10, folded: {}, past: false })
    const dr = l.phases.find(p => p.phase.id === 'DR')!
    expect(dr.rect.x).toBe(l.at('2027-01-04'))
    expect(dr.rect.w).toBe(l.at('2027-04-01') - l.at('2027-01-04'))
    expect(dr.rect.h).toBe(HEAD + 2 * 30 + 6)
    const card = dr.cards[0]
    expect(card.rect).toMatchObject({ x: dr.rect.x + 1, y: dr.rect.y + HEAD + 30 + 2, h: 26 })
    expect(Math.round(card.rect.w)).toBe(Math.round(dr.rect.w / 2 - 3))
    // the backup, in no lane, is in Ongoing as a loose card
    expect(l.loose.map(c => c.item.id)).toEqual(['backup'])
  })

  it('gives phases of one stack that overlap a row each, never one over the other', () => {
    const p = plans()
    p.a.phases.push(ph('CT', { title: 'Cut the adverbs', laneId: 'main', start: '2027-02-01', deadline: { kind: 'strict', date: '2027-02-20', review: null } }))
    const l = layoutTimeline({ board: buildBoard({ today: TODAY, projects: PROJECTS.slice(0, 1), plans: p, writer: WRITER }), axis: 'x', perDay: 10, folded: {}, past: false })
    const dr = l.phases.find(b => b.phase.id === 'DR')!, ct = l.phases.find(b => b.phase.id === 'CT')!
    expect(ct.rect.y).toBeGreaterThanOrEqual(dr.rect.y + dr.rect.h)
  })

  it('draws a shared milestone once, across both lanes', () => {
    const l = layoutTimeline({ board: board(PROJECTS.slice(0, 1)), axis: 'x', perDay: 10, folded: {}, past: false })
    expect(l.shared.map(s => s.m.key)).toEqual(['DR01'])
    const dr = l.phases.find(p => p.phase.id === 'DR')!, la = l.phases.find(p => p.phase.id === 'LA')!
    expect(l.shared[0].rect.y).toBe(dr.rect.y + HEAD)
    expect(l.shared[0].rect.y + l.shared[0].rect.h).toBe(la.rect.y + la.rect.h)
    expect(dr.ms.map(m => m.m.key)).toEqual(['DR02'])
    expect(la.ms.map(m => m.m.key)).toEqual(['LA01']) // its own stage, before the end it shares
  })

  it('folds a project to one line with its phases end to end', () => {
    const l = layoutTimeline({ board: board(), axis: 'x', perDay: 10, folded: { a: true }, past: false })
    expect(l.lanes[0]).toMatchObject({ kind: 'group', folded: true })
    expect(l.lanes[0].bars.map(b => b.key)).toEqual(['DR', 'LA'])
    expect(l.lanes.map(r => r.title)).toEqual(['The Glass Orchard', 'Salt Roads', 'The project'])
  })

  it('stands the lanes side by side when time runs down', () => {
    const l = layoutTimeline({ board: board(PROJECTS.slice(0, 1)), axis: 'y', perDay: 10, folded: {}, past: false })
    const dr = l.phases.find(p => p.phase.id === 'DR')!
    expect(dr.rect.y).toBe(l.at('2027-01-04'))
    expect(dr.cards[0].rect).toMatchObject({ x: dr.rect.x + 4 + 104, w: 100 })
    expect(l.lanes[1].at).toBeGreaterThan(l.lanes[0].at)
  })
})
