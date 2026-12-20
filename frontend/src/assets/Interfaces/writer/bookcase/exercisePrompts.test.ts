import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../api/types'
import { newTask } from '../../../../lib/facets'
import { exercisePrompts } from './exercisePrompts'

const chapter = (i: number, title = `Chapter ${i}`) => ({ id: `c${i}`, kind: 'chapter', parentId: 'b', order: i, title } as OutlineNode)
const outline = [{ id: 'b', kind: 'book', parentId: null, order: 0, title: 'Book' } as OutlineNode, ...[1, 2, 3, 4, 5].map(i => chapter(i)), { id: 's', kind: 'scene', parentId: 'c5', order: 0, title: '' } as OutlineNode]
const plot = (nodes: Array<Partial<PlotNode> & { at?: string[] }>) => nodes.map(({ at, ...n }, i) => ({ order: i, parentId: null, title: n.id, placements: (at ?? []).map((targetId, k) => ({ id: `${n.id}${k}`, targetId })), ...n } as unknown as PlotNode))

describe('the prompts of a timed exercise', () => {
  it('gives the writer\u2019s own first, by their prompt or their name, without the ones done', () => {
    const items = [newTask('a', 'A room', null, { exercise: true, notes: 'Describe a room by what is missing' }), newTask('b', 'An argument', null, { exercise: true }), newTask('c', 'Done', null, { exercise: true, doneOn: '2026-01-01' }), newTask('d', 'Not one', null)]
    expect(exercisePrompts(items, [], [])).toEqual(['Describe a room by what is missing', 'An argument'])
  })

  it('asks for a plotpoint placed nowhere, and for a character long away', () => {
    const nodes = plot([
      { id: 'l', kind: 'plotline', customFieldDefs: [{ id: 'mood', name: 'Mood', kind: 'dropdown' }] as never }, { id: 'p1', kind: 'plotpoint', parentId: 'l', title: 'Idris loses his hand.' }, { id: 'p2', kind: 'plotpoint', parentId: 'l', title: 'Placed', at: ['c1'] },
      { id: 'p3', kind: 'plotpoint', parentId: 'l', title: 'Grim', fieldId: 'mood' },
      { id: 'mara', kind: 'plotline', characterId: 'ch1', title: 'Mara' }, { id: 'p4', kind: 'plotpoint', parentId: 'mara', title: 'x', at: ['c1', 's'] },
      { id: 'idris', kind: 'plotline', characterId: 'ch2', title: 'Idris' }, { id: 'p5', kind: 'plotpoint', parentId: 'idris', title: 'y', at: ['c2', 'c4'] },
      { id: 'nobody', kind: 'plotline', characterId: 'ch3', title: 'Nobody yet' },
    ])
    expect(exercisePrompts([], nodes, outline)).toEqual(['Write the moment when: Idris loses his hand', 'Where is Mara during Chapter 2?'])
  })
})
