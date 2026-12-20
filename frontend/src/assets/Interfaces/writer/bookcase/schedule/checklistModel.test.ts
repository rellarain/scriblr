import { describe, expect, it } from 'vitest'
import { emptyPlanner, newChecklist, newTask, type Planner } from '../../../../../lib/facets'
import { isOver, lastPlace, listsOf, nudgeItem, placeItem, waits, withoutList } from './checklistModel'

const plan = (): Planner => ({
  ...emptyPlanner(),
  checklists: [newChecklist('b', 'Second', { order: 1, ordered: true }), newChecklist('a', 'First', { order: 0 })],
  items: [newTask('loose', 'Loose', null), newTask('a2', 'Two', null, { listId: 'a', order: 1 }), newTask('a1', 'One', null, { listId: 'a', order: 0 }), newTask('a3', 'Three', null, { listId: 'a', order: 2 }), newTask('b1', 'Step one', null, { listId: 'b', order: 0 }), newTask('b2', 'Step two', null, { listId: 'b', order: 1 })],
})
const shape = (p: Planner) => listsOf(p).map(l => `${l.name}: ${l.items.map(i => i.label).join(', ')}`)

describe('the checklists of a plan', () => {
  it('gives the lists in their order, after what is on none of them', () => {
    expect(shape(plan())).toEqual(['To do: Loose', 'First: One, Two, Three', 'Second: Step one, Step two'])
    expect(shape({ ...plan(), items: [] })).toEqual(['First: ', 'Second: '])
    expect(shape(emptyPlanner())).toEqual(['To do: '])
    // An item of a list that is gone is not lost.
    expect(shape({ ...emptyPlanner(), items: [newTask('x', 'Kept', null, { listId: 'gone' })] })).toEqual(['To do: Kept'])
  })

  it('puts an item in a place, on its own list or another', () => {
    expect(shape(placeItem(plan(), 'a3', 'a', 'a1'))[1]).toBe('First: Three, One, Two')
    expect(shape(placeItem(plan(), 'a1', 'b', 'b2')).slice(1)).toEqual(['First: Two, Three', 'Second: Step one, One, Step two'])
    expect(shape(placeItem(plan(), 'loose', 'b', null))).toEqual(['First: One, Two, Three', 'Second: Step one, Step two, Loose'])
    const same = plan()
    expect(placeItem(same, 'a1', 'a', 'a1')).toBe(same)
  })

  it('moves an item one up or down and stops at the ends', () => {
    expect(shape(nudgeItem(plan(), 'a1', 1))[1]).toBe('First: Two, One, Three')
    expect(shape(nudgeItem(plan(), 'a3', -1))[1]).toBe('First: One, Three, Two')
    const same = plan()
    expect(nudgeItem(same, 'a3', 1)).toBe(same)
    expect(nudgeItem(same, 'a1', -1)).toBe(same)
  })

  it('keeps a step waiting for the one before it on a list done in order', () => {
    const [, first, second] = listsOf(plan())
    const done = (id: string) => (i: { id: string }) => i.id === id
    expect(waits(second, second.items[1], done('none'))).toBe(true)
    expect(waits(second, second.items[1], done('b1'))).toBe(false)
    expect(waits(first, first.items[1], done('none'))).toBe(false)
  })

  it('puts away what was done before today, but not on a list used again', () => {
    const p = { ...plan(), items: [newTask('x', 'Old', null, { listId: 'a', doneOn: '2026-01-01' }), newTask('y', 'Today', null, { listId: 'a', doneOn: '2026-01-02' })] }
    const [first] = listsOf(p)
    expect(first.items.map(i => isOver(i, first, '2026-01-02'))).toEqual([true, false])
    expect(isOver(first.items[0], { ...first, list: { ...first.list!, reusable: true } }, '2026-01-02')).toBe(false)
  })

  it('deletes a list with what is on it, and finds the end of one', () => {
    expect(shape(withoutList(plan(), 'a'))).toEqual(['To do: Loose', 'Second: Step one, Step two'])
    expect(lastPlace(plan(), 'a')).toBe(3)
    expect(lastPlace(plan(), 'none')).toBe(0)
  })
})
