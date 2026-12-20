import { describe, expect, it } from 'vitest'
import { emptyPlanner, newChecklist, newPhase, newTask, type Planner, type Recurrence } from '../../../../../lib/facets'
import { outlineNode } from '../../../../../test/workspaceBackend'
import { cadence, itemsOfPhase, phaseLines } from './phaseLines'
import { placesToSort } from './PlacesToSort'

const plan = (over: Partial<Planner>): Planner => ({ ...emptyPlanner(), ...over })
const TODAY = '2026-12-20'

describe('the phases of a plan', () => {
  const phases = [
    newPhase('draft', 'Drafting', { start: '2026-12-11', end: '2026-12-30', order: 2 }), newPhase('plot', 'Plotting', { start: '2026-12-01', end: '2026-12-10', status: 'done', order: 0 }),
    newPhase('later', 'Someday', { order: 5 }), newPhase('late', 'Outlining', { start: '2026-12-05', end: '2026-12-18', order: 1 }),
  ]

  it('are in the order they come, each along the days they all cover', () => {
    const { lines, now } = phaseLines(plan({ phases }), TODAY)
    expect(lines.map(l => [l.phase.id, Math.round(l.left), Math.round(l.width)])).toEqual([['plot', 0, 33], ['late', 13, 47], ['draft', 33, 67], ['later', 0, 0]])
    expect(Math.round(now!)).toBe(63)
    expect(lines.map(l => l.say)).toEqual(['Done 10 Dec', 'Was to be done by 18 Dec', '11 Dec to 30 Dec', 'No dates yet'].map(s => s.replace(/(\d+) Dec/g, 'Dec $1')))
    expect(lines.map(l => l.late)).toEqual([false, true, false, false])
  })

  it('count what is done on their checklists and what is tagged with them, not the exercises', () => {
    const p = plan({
      phases, checklists: [newChecklist('l', 'Chapters', { phaseId: 'draft' }), newChecklist('x', 'Other')],
      items: [newTask('a', 'One', null, { listId: 'l', doneOn: TODAY }), newTask('b', 'Two', null, { listId: 'l' }), newTask('c', 'Three', null, { phaseId: 'draft' }), newTask('d', 'Drill', null, { listId: 'l', exercise: true }), newTask('e', 'Not its', null, { listId: 'x' })],
    })
    expect(itemsOfPhase(p, 'draft').map(i => i.id)).toEqual(['a', 'b', 'c'])
    expect(phaseLines(p, TODAY).lines.find(l => l.phase.id === 'draft')).toMatchObject({ done: 1, all: 3, say: 'Dec 11 to Dec 30, 1 of 3 done' })
  })

  it('are drawn without a chart when none has a date', () => {
    expect(phaseLines(plan({ phases: [newPhase('a', 'A')] }), TODAY)).toMatchObject({ now: null, lines: [{ dated: false, say: 'No dates yet' }] })
  })
})

describe('how a routine comes round', () => {
  const rec = (over: Partial<Recurrence>): Recurrence => ({ kind: 'daily', every: 1, unit: 'day', days: [], rangeMax: null, anchor: TODAY, until: null, ...over })
  it.each([
    [{}, 'Every day'], [{ every: 3 }, 'Every 3 days'], [{ kind: 'weekly', days: [0, 1, 2, 3, 4] }, 'Weekdays'], [{ kind: 'weekly', days: [1, 6], every: 2 }, 'Tue, Sun, every 2 weeks'],
    [{ kind: 'interval', every: 7 }, '7 days after the last time'], [{ kind: 'interval', every: 7, rangeMax: 10 }, '7 to 10 days after the last time'], [{ until: '2027-01-02' }, 'Every day, until Jan 2'], [{ kind: 'once' }, 'Once, Dec 20'],
  ] as Array<[Partial<Recurrence>, string]>)('%o: %s', (over, says) => expect(cadence(rec(over))).toBe(says))
})

describe('places to sort', () => {
  it('are the typed ones, each once, of scenes with no place chosen', () => {
    const scene = (id: string, location: string, placeIds: string[] = []) => ({ ...outlineNode(id, 'scene', 'c'), location, placeIds })
    const found = placesToSort([scene('a', 'The old pier'), scene('b', ' the Old Pier '), scene('c', 'The yard', ['yard']), scene('d', ''), scene('e', 'The yard'), { ...outlineNode('f', 'chapter', null), location: 'Nowhere' }])
    expect(found.map(f => [f.name, f.scenes.map(s => s.id)])).toEqual([['The old pier', ['a', 'b']], ['The yard', ['e']]])
  })
})
