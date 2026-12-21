import { describe, expect, it } from 'vitest'
import { emptyItem, emptyPhase, emptyPlan, emptyRepeat, type Item, type SchedulePlan, type WriterSchedule } from '../../api/scheduleApi'
import { OWN, OWN_HUE, buildBoard, minutesOf, slotsOf } from './board'
import { addItem, markTime, setDone, tickStep, tickTimeStep } from './edits'

const TODAY = '2027-01-13' // a Wednesday

const item = (id: string, over: Partial<Item>): Item => ({ ...emptyItem(id, over.kind ?? 'task', over.title ?? id), ...over })
const weekly = (days: number[]) => ({ ...emptyRepeat('regular'), days })

function plans(): Record<string, SchedulePlan> {
  const a = emptyPlan()
  a.lanes = [{ id: 'main', title: 'The project', hue: null, separate: false, order: 0 }, { id: 'ongoing', title: 'Ongoing', hue: 40, separate: false, order: 1 }]
  a.phases = [{ ...emptyPhase('DR', 'Drafting'), laneId: 'main', start: '2027-01-04', hue: 150, deadline: { kind: 'loose', date: '2027-02-28', review: null } }]
  a.items = [
    item('sprint', { kind: 'routine', title: 'Morning sprint', phaseId: 'DR', time: { start: 540, end: 600 }, repeat: weekly([0, 2, 4]) }),
    item('letter', { title: 'Answer the letter', laneId: 'ongoing', date: TODAY }),
  ]
  const b = emptyPlan()
  b.items = [item('call', { title: 'Call the editor', date: TODAY, time: { start: 480, end: 510 } })]
  return { a, b }
}
const writer = (): WriterSchedule => ({
  pledge: { low: 6, high: 10, per: 'week', times: [], shares: { a: 60, b: 40 } }, library: [],
  own: { items: [item('walk', { kind: 'routine', title: 'Walk', repeat: weekly([2]) })], occurrences: [] },
})
const PROJECTS = [{ id: 'a', title: 'The Glass Orchard', hue: 210 }, { id: 'b', title: 'Salt Roads', hue: 20 }]

describe('the board', () => {
  it('puts every project and the writer’s own items on a day, by their time, each in its hue', () => {
    const board = buildBoard({ today: TODAY, projects: PROJECTS, plans: plans(), writer: writer() })
    const day = board.entriesOn(TODAY)
    expect(day.map(e => e.title)).toEqual(['Call the editor', 'Morning sprint', 'Answer the letter', 'Walk'])
    const by = Object.fromEntries(day.map(e => [e.item.id, e]))
    expect(by.sprint.hue).toBe(150) // its phase's
    expect(by.letter.hue).toBe(40) // its lane's
    expect(by.call.hue).toBe(20) // its project's
    expect(by.walk).toMatchObject({ projectId: OWN, hue: OWN_HUE })
    expect(board.entriesOn(TODAY)).toBe(day) // kept
  })

  it('names each phase by its project and works out its span', () => {
    const board = buildBoard({ today: TODAY, projects: PROJECTS, plans: plans(), writer: writer() })
    expect(board.phases.map(p => [p.projectId, p.phase.id, p.hue])).toEqual([['a', 'DR', 150]])
    expect(board.spanOf('a', 'DR')?.start).toBe('2027-01-04')
    expect(board.spanOf('b', 'DR')).toBeNull()
  })

  it('draws each lane’s stacks a row each, and phases of one stack that overlap a row each too', () => {
    const p = plans()
    p.a.phases.push(
      { ...emptyPhase('OU', 'Outlining'), laneId: 'main', start: '2026-12-01', deadline: { kind: 'loose', date: '2027-01-20', review: null } },
      { ...emptyPhase('CT', 'Cut the adverbs'), laneId: 'main', stack: 1, start: '2027-01-05', deadline: { kind: 'loose', date: '2027-01-09', review: null } },
    )
    const board = buildBoard({ today: TODAY, projects: PROJECTS, plans: p, writer: writer() })
    expect(slotsOf(board).map(s => [s.title, s.phases.map(x => x.phase.id)])).toEqual([
      ['The Glass Orchard: The project', ['OU']], ['', ['DR']], ['', ['CT']],
    ])
  })

  it('shows only the projects in its scope, and nothing of the writer’s own before they have loaded', () => {
    const board = buildBoard({ today: TODAY, projects: PROJECTS.slice(1), plans: plans(), writer: null })
    expect(board.entriesOn(TODAY).map(e => e.item.id)).toEqual(['call'])
  })

  it('counts an entry’s minutes by its time, else its expected time, else half an hour', () => {
    expect(minutesOf({ time: { start: 540, end: 600 }, item: item('x', {}) })).toBe(60)
    expect(minutesOf({ time: null, item: item('x', { estimateMinutes: 45 }) })).toBe(45)
    expect(minutesOf({ time: null, item: item('x', {}) })).toBe(30)
  })
})

describe('changes to a plan', () => {
  const plan = () => plans().a

  it('adds an item and marks a task done', () => {
    const made = addItem(plan(), item('new', { title: 'New' }))
    expect(made.items.map(i => i.id)).toEqual(['sprint', 'letter', 'new'])
    expect(setDone(made, 'letter', TODAY).items[1].done).toBe(TODAY)
    expect(setDone(setDone(made, 'letter', TODAY), 'letter', null).items[1].done).toBeNull()
  })

  it('ticks a checklist’s steps, and it is done when every one is', () => {
    let p = addItem(plan(), item('list', { kind: 'checklist', steps: [{ id: 's1', text: 'One', done: false, doneOn: null, date: null, time: null, estimateMinutes: null }, { id: 's2', text: 'Two', done: false, doneOn: null, date: null, time: null, estimateMinutes: null }] }))
    p = tickStep(p, 'list', 0, TODAY)
    expect(p.items[2].steps[0]).toMatchObject({ done: true, doneOn: TODAY })
    expect(p.items[2].done).toBeNull()
    p = tickStep(p, 'list', 1, TODAY)
    expect(p.items[2].done).toBe(TODAY)
    expect(tickStep(p, 'list', 0, TODAY).items[2].done).toBeNull()
  })

  it('marks one time of a repeating item done or skipped, and clears it again', () => {
    const done = markTime(plan(), 'sprint', TODAY, 'done', TODAY)
    expect(done.occurrences).toEqual([{ itemId: 'sprint', date: TODAY, status: 'done', doneOn: TODAY, movedTo: null, time: null, steps: [], minutes: null }])
    expect(markTime(done, 'sprint', TODAY, 'skipped', TODAY).occurrences.map(o => o.status)).toEqual(['skipped'])
    expect(markTime(done, 'sprint', TODAY, null, TODAY).occurrences).toEqual([])
  })

  it('keeps a moved time moved when what was marked on it is cleared', () => {
    const p = { ...plan(), occurrences: [{ itemId: 'sprint', date: TODAY, status: 'done' as const, doneOn: TODAY, movedTo: '2027-01-14', time: null, steps: [], minutes: null }] }
    expect(markTime(p, 'sprint', TODAY, null, TODAY).occurrences).toEqual([{ ...p.occurrences[0], status: 'moved', doneOn: null }])
  })

  it('ticks a routine’s steps for one time of it: started, then done', () => {
    const steps = [{ id: 'w', text: 'Warm up', done: false, doneOn: null, date: null, time: null, estimateMinutes: null }, { id: 'k', text: '1,000 words', done: false, doneOn: null, date: null, time: null, estimateMinutes: null }]
    let p = { ...plan(), items: plan().items.map(i => (i.id === 'sprint' ? { ...i, steps } : i)) }
    p = tickTimeStep(p, 'sprint', TODAY, 'w', TODAY)
    expect(p.occurrences[0]).toMatchObject({ status: 'started', steps: ['w'], doneOn: null })
    p = tickTimeStep(p, 'sprint', TODAY, 'k', TODAY)
    expect(p.occurrences[0]).toMatchObject({ status: 'done', steps: ['w', 'k'], doneOn: TODAY })
    p = tickTimeStep(tickTimeStep(p, 'sprint', TODAY, 'k', TODAY), 'sprint', TODAY, 'w', TODAY)
    expect(p.occurrences).toEqual([])
    expect(p.items[0].steps.every(s => !s.done)).toBe(true) // the routine itself is untouched
  })
})
