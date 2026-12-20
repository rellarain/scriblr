import { describe, expect, it } from 'vitest'
import { newTask } from './facets'
import { isLocked } from './planDrop'

describe('isLocked', () => {
  it('locks a step until the one before it is done', () => {
    const items = [newTask('a', 'A', null), newTask('b', 'B', null, { afterId: 'a' }), newTask('c', 'C', null)]
    const done = new Set<string>()
    expect(items.map(i => isLocked(i, items, x => done.has(x.id)))).toEqual([false, true, false])
    done.add('a')
    expect(isLocked(items[1], items, x => done.has(x.id))).toBe(false)
  })

  it('does not lock a step whose predecessor is gone', () => {
    const lone = newTask('b', 'B', null, { afterId: 'gone' })
    expect(isLocked(lone, [lone], () => false)).toBe(false)
  })
})

