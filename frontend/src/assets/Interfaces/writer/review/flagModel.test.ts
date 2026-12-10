import { describe, expect, it } from 'vitest'
import type { RevisionFlag } from '../schedule/scheduleApi'
import { outlineNode, plotNode } from '../plotTestWorkspace'
import { flagWhat, flagWhere, inOrder, notesFor, notesKindOf, type Trees } from './flagModel'

// Which Review "revisions/notes" tab a flag is listed in, and how it is named there (the four consoles, R8).

const OUTLINE = [
  outlineNode('s', 'series', null, { title: 'Saga' }),
  outlineNode('b', 'book', 's', { title: 'Orchard' }),
  outlineNode('a', 'arc', 'b', { title: 'Frost' }),
  outlineNode('c1', 'chapter', 'a', { title: 'Keeper' }),
  outlineNode('c2', 'chapter', 'a', { title: 'Glass', order: 1 }),
  outlineNode('act', 'act', 'c1', { title: 'Comes' }),
  outlineNode('sc', 'scene', 'act', { title: 'Gate' }),
  outlineNode('m', 'moment', 'sc', { title: 'Runs' }),
  outlineNode('b2', 'book', 's', { title: 'Thaw', order: 1 }),
]
const PLOT = [plotNode('pl', 'plotline', null, { title: 'Wren' }), plotNode('pp', 'plotpoint', 'pl', { title: 'Hides' })]
const trees: Trees = { outlineNodes: OUTLINE, plotNodeById: new Map(PLOT.map(n => [n.id, n])) }

const flag = (id: string, over: Partial<RevisionFlag>): RevisionFlag => ({
  id, scope: 'passage', type: 'review', note: '', chapterId: null, momentId: null, start: 0, end: 0, snippet: '', stale: false, mergeWith: null,
  createdAt: '2026-12-01T00:00:00Z', resolvedAt: null, outcome: '', ...over,
})
const node = (id: string, tree: 'plot' | 'outline', nodeId: string, over: Partial<RevisionFlag> = {}) => flag(id, { scope: 'node', tree, nodeId, ...over })

const FLAGS = [
  flag('project', { scope: 'project' }),
  flag('passage', { chapterId: 'c1', momentId: 'm', start: 0, end: 4, snippet: 'Wren' }),
  flag('passage2', { chapterId: 'c2', momentId: 'x', snippet: 'Glass' }),
  node('point', 'plot', 'pp'),
  node('gonePlot', 'plot', 'nope'),
  node('series', 'outline', 's'),
  node('book', 'outline', 'b'),
  node('book2', 'outline', 'b2'),
  node('arc', 'outline', 'a'),
  node('chapter', 'outline', 'c1'),
  node('act', 'outline', 'act'),
  node('scene', 'outline', 'sc'),
  node('moment', 'outline', 'm'),
  node('goneOutline', 'outline', 'gone'),
]
const ids = (list: RevisionFlag[]) => list.map(f => f.id)

describe('notesKindOf', () => {
  it('is the draft for a passage, the plot for a plot node, the node kind for an outline node, and the project otherwise', () => {
    expect(FLAGS.map(f => notesKindOf(f, trees))).toEqual([
      'project', 'draft', 'draft', 'plot', 'project', 'series', 'book', 'book', 'arc', 'chapter', 'act', 'scene', 'moment', 'project',
    ])
  })
})

describe('notesFor', () => {
  it('under the project: every flag of the kind', () => {
    expect(ids(notesFor(FLAGS, trees, 'project', { kind: 'project' }))).toEqual(['project', 'gonePlot', 'goneOutline'])
    expect(ids(notesFor(FLAGS, trees, 'plot', { kind: 'project' }))).toEqual(['point'])
    expect(ids(notesFor(FLAGS, trees, 'series', { kind: 'project' }))).toEqual(['series'])
  })

  it('under a book: its own and its arcs’, not another book’s', () => {
    expect(ids(notesFor(FLAGS, trees, 'book', { kind: 'book', id: 'b' }))).toEqual(['book'])
    expect(ids(notesFor(FLAGS, trees, 'arc', { kind: 'book', id: 'b' }))).toEqual(['arc'])
    expect(ids(notesFor(FLAGS, trees, 'arc', { kind: 'book', id: 'b2' }))).toEqual([])
  })

  it('under a chapter: its own, its acts’, scenes’ and moments’, and its draft’s', () => {
    const under = { kind: 'chapter' as const, id: 'c1' }
    expect(['chapter', 'act', 'scene', 'moment', 'draft'].map(k => ids(notesFor(FLAGS, trees, k as never, under)))).toEqual([['chapter'], ['act'], ['scene'], ['moment'], ['passage']])
    expect(ids(notesFor(FLAGS, trees, 'draft', { kind: 'chapter', id: 'c2' }))).toEqual(['passage2'])
  })
})

describe('inOrder', () => {
  it('lists the open first, newest first, then the resolved, latest resolved first', () => {
    const list = [
      flag('old', { createdAt: '2026-12-01T00:00:00Z' }), flag('new', { createdAt: '2026-12-05T00:00:00Z' }),
      flag('doneEarly', { resolvedAt: '2026-12-02T00:00:00Z' }), flag('doneLate', { resolvedAt: '2026-12-06T00:00:00Z' }),
    ]
    const { open, resolved } = inOrder(list)
    expect(ids(open)).toEqual(['new', 'old'])
    expect(ids(resolved)).toEqual(['doneLate', 'doneEarly'])
  })
})

describe('flagWhat and flagWhere', () => {
  it('name what a flag is on, and where it sits from the book down', () => {
    const by = (id: string) => FLAGS.find(f => f.id === id)!
    expect(flagWhat(by('project'), trees)).toBe('The project')
    expect(flagWhat(by('passage'), trees)).toBe('“Wren”')
    expect(flagWhat(flag('stale', { snippet: 'gone text', stale: true }), trees)).toBe('Text gone: “gone text”')
    expect(flagWhat(by('point'), trees)).toBe('Plotpoint · Hides')
    expect(flagWhat(by('gonePlot'), trees)).toBe('A plot node no longer in the plot')
    expect(flagWhat(by('scene'), trees)).toBe('Scene · Gate')
    expect(flagWhat(by('goneOutline'), trees)).toBe('An outline node no longer in the outline')
    expect(flagWhere(by('passage'), trees)).toBe('Orchard › Frost › Keeper')
    expect(flagWhere(by('scene'), trees)).toBe('Orchard › Frost › Keeper › Comes')
    expect(flagWhere(by('point'), trees)).toBe('')
  })
})
