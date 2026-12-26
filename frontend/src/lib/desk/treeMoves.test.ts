import { describe, expect, it } from 'vitest'
import type { OutlineNodeKind } from '../../api/types'
import { addInto, after, below, breakDown, dropBlank, gather, join, leavesOf, move, moveIn, moveOut, parentAfter, plan, sibling, treeOf, type Page, type TreeNode, type TreeStep } from './treeMoves'

// A chapter with two acts: the first has a scene written in itself and a scene of two moments, the second one scene. (f*: the hidden free drafts.)
const n = (id: string, kind: OutlineNodeKind, parentId: string | null, order = 0, over: Partial<TreeNode> = {}): TreeNode => ({ id, kind, parentId, order, ...over })
const free = (id: string, parentId: string) => n(id, 'moment', parentId, -1, { freeDraft: true })
const NODES: TreeNode[] = [
  n('b1', 'book', null), n('c1', 'chapter', 'b1'), n('c2', 'chapter', 'b1', 1),
  n('a1', 'act', 'c1'), n('s1', 'scene', 'a1'), free('f1', 's1'), n('s2', 'scene', 'a1', 1), n('m1', 'moment', 's2'), n('m2', 'moment', 's2', 1),
  n('a2', 'act', 'c1', 1), n('s3', 'scene', 'a2'), free('f3', 's3'),
]
const TEXT: Record<string, string> = { f1: 'One. Two.', m1: 'Three.', m2: 'Four.', f3: '' }
const page = (nodes = NODES, rootId = 'c1', written: string[] = ['s1', 'm1', 'm2']): Page => {
  let made = 0
  const tree = treeOf(nodes)
  return { tree, root: tree.byId.get(rootId)!, written: id => written.includes(id), used: new Set<OutlineNodeKind>(['book', 'chapter', 'act', 'scene', 'moment']), fresh: () => `n${(made += 1)}` }
}
const done = (out: ReturnType<typeof after>): TreeStep => { if (!out || 'why' in out) throw new Error(`no step: ${JSON.stringify(out)}`); return out }
const why = (out: ReturnType<typeof after>): string => (out && 'why' in out ? out.why : '')
const at = (offset: number, lead = offset > 0, rest = true) => ({ offset, lead, rest })

describe('the page as a tree', () => {
  it('holds its texts in the nodes with nothing under them, down the page', () => {
    expect(leavesOf(page().tree, 'c1')).toEqual(['s1', 'm1', 'm2', 's3'])
    expect(page().tree.free('s1')?.id).toBe('f1')
    expect(page().tree.kids('s1')).toEqual([])
  })

  it('breaks a node down into the first lower level the project uses', () => {
    expect(below('chapter', new Set(['scene']))).toBe('scene')
    expect(below('chapter', new Set(['act', 'scene']))).toBe('act')
    expect(below('chapter', new Set())).toBe('scene')
    expect(below('scene', new Set())).toBe('moment')
    expect(below('moment', new Set(['moment']))).toBeNull()
  })
})

describe('Shift+Enter', () => {
  it('adds a node of the same level after this one, and what follows the caret goes into it', () => {
    const step = done(after(page(), 'm1', at(3)))
    expect(step.add).toEqual([{ id: 'n1', kind: 'moment', parentId: 's2', after: 'm1' }])
    expect(step.texts).toEqual([{ to: 'm1', pieces: [{ from: 'm1', start: 0, end: 3 }] }, { to: 'n1', pieces: [{ from: 'm1', start: 3, end: null }] }])
    expect(step.focus).toEqual({ id: 'n1', at: 'start' })
    // At the end of the text nothing moves.
    expect(done(after(page(), 's1', at(9, true, false))).texts).toEqual([])
    expect(done(after(page(), 's1', at(9, true, false))).add[0]).toMatchObject({ kind: 'scene', parentId: 'a1', after: 's1' })
  })

  it('breaks the page\u2019s own node down, there being no level to add one of', () => {
    const nodes = [n('b1', 'book', null), n('c1', 'chapter', 'b1'), free('f', 'c1')]
    const step = done(after(page(nodes, 'c1', ['c1']), 'c1', at(4, true, false)))
    expect(step.add.map(a => [a.id, a.kind, a.parentId, a.after])).toEqual([['n1', 'act', 'c1', null], ['n2', 'act', 'c1', 'n1']])
    expect(step.texts).toEqual([{ to: 'n1', pieces: [{ from: 'c1', start: 0, end: null }] }])
    expect(step.focus).toEqual({ id: 'n2', at: 'start' })
  })
})

describe('Ctrl+Enter', () => {
  it('adds one like what this is in, after that, with a first node to write in', () => {
    const step = done(parentAfter(page(), 'm2'))
    expect(step.add).toEqual([{ id: 'n1', kind: 'scene', parentId: 'a1', after: 's2', patch: undefined }, { id: 'n2', kind: 'moment', parentId: 'n1', after: null }])
    expect(step.focus).toEqual({ id: 'n2', at: 'start' })
    expect(step.pick).toBeUndefined()
  })

  it('is a new chapter from straight under the chapter, or from the chapter itself, and the Draft goes there', () => {
    const flat = [n('b1', 'book', null), n('c1', 'chapter', 'b1'), n('s1', 'scene', 'c1')]
    const step = done(parentAfter(page(flat), 's1'))
    expect(step.add.map(a => [a.kind, a.parentId, a.after])).toEqual([['chapter', 'b1', 'c1'], ['scene', 'n1', null]])
    expect(step.pick).toBe('n1')
    const own = done(parentAfter(page([n('b1', 'book', null), n('c1', 'chapter', 'b1')]), 'c1'))
    expect(own.add.map(a => [a.kind, a.parentId, a.after])).toEqual([['chapter', 'b1', 'c1']])
    expect(own).toMatchObject({ pick: 'n1', focus: { id: 'n1', at: 'start' } })
  })
})

describe('Ctrl+Shift+Enter', () => {
  it('gives the node a lower level: what is before the caret in a first one, the rest in a second', () => {
    const step = done(breakDown(page(), 's1', at(5)))
    expect(step.add).toEqual([{ id: 'n1', kind: 'moment', parentId: 's1', after: null }, { id: 'n2', kind: 'moment', parentId: 's1', after: 'n1' }])
    expect(step.texts).toEqual([{ to: 'n1', pieces: [{ from: 's1', start: 0, end: 5 }] }, { to: 'n2', pieces: [{ from: 's1', start: 5, end: null }] }])
    // With no words before the caret, one lower node has it all.
    expect(done(breakDown(page(), 's1', at(0))).add).toHaveLength(1)
    expect(why(breakDown(page(), 'm1', at(2)))).toMatch(/lowest level/)
    // A node that has a lower level already is not broken down again.
    expect(breakDown(page(), 's2', at(0))).toBeNull()
  })

  it('is taken back by gathering the lower level into the node again', () => {
    expect(done(gather(page(), 's2'))).toMatchObject({ remove: ['m1', 'm2'], texts: [{ to: 's2', pieces: [{ from: 'm1', start: 0, end: null }, { from: 'm2', start: 0, end: null }] }] })
    expect(gather(page(), 'a1')).toBeNull()
  })
})

describe('Backspace at the very start, and Enter in a blank node', () => {
  it('joins a text to the end of the one above, and the node goes', () => {
    expect(done(join(page(), 'm1'))).toMatchObject({ remove: ['m1'], texts: [{ to: 's1', pieces: [{ from: 's1', start: 0, end: null }, { from: 'm1', start: 0, end: null }] }], focus: { id: 's1', at: 'seam' } })
    // With no words of its own there is nothing to join: it only goes.
    expect(done(join(page(), 's3'))).toMatchObject({ remove: ['s3'], texts: [], focus: { id: 'm2', at: 'end' } })
    expect(join(page(), 's1')).toBeNull()
    expect(join(page(), 'c1')).toBeNull()
  })

  it('takes a blank node away and goes to the next, or to what it was in when that is left with nothing', () => {
    expect(done(dropBlank(page(), 'm1'))).toMatchObject({ remove: ['m1'], focus: { id: 'm2', at: 'start' } })
    expect(done(dropBlank(page(), 's3'))).toMatchObject({ remove: ['s3'], focus: { id: 'a2', at: 'start' } })
    const last = [n('b1', 'book', null), n('c1', 'chapter', 'b1'), n('s1', 'scene', 'c1'), n('s2', 'scene', 'c1', 1)]
    expect(done(dropBlank(page(last), 's2')).focus).toEqual({ id: 's1', at: 'end' })
  })
})

describe('Alt and the arrows', () => {
  it('moves a node among what it is beside, and past the edge into the one beside what it is in', () => {
    expect(done(move(page(), 'm2', -1)).place).toEqual([{ id: 'm2', parentId: 's2', after: null }])
    expect(done(move(page(), 'm1', 1)).place).toEqual([{ id: 'm1', parentId: 's2', after: 'm2' }])
    expect(done(move(page(), 's2', 1))).toMatchObject({ place: [{ id: 's2', parentId: 'a2', after: null }], focus: null })
    expect(done(move(page(), 's3', -1)).place).toEqual([{ id: 's3', parentId: 'a1', after: 's2' }])
    // Not into a node that is written in itself, and not out of the chapter.
    expect(why(move(page(), 'm1', -1))).toMatch(/text of its own/)
    expect(move(page(), 'a1', -1)).toBeNull()
    expect(move(page(), 'c1', 1)).toBeNull()
  })

  it('moves a node into the one above it: as it is where that fits, a level lower where it does not', () => {
    // A scene into the scene above it is a moment of it, and that scene\u2019s own words go into a first moment.
    const flat = [n('b1', 'book', null), n('c1', 'chapter', 'b1'), n('s1', 'scene', 'c1'), free('f1', 's1'), n('s2', 'scene', 'c1', 1), free('f2', 's2')]
    expect(done(moveIn(page(flat, 'c1', ['s1', 's2']), 's2'))).toMatchObject({
      add: [{ id: 'n1', kind: 'moment', parentId: 's1', after: null }], texts: [{ to: 'n1', pieces: [{ from: 's1', start: 0, end: null }] }],
      kinds: [{ id: 's2', kind: 'moment' }], place: [{ id: 's2', parentId: 's1', after: 'n1' }], focus: { id: 's2', at: 'keep' },
    })
    // A scene after an act goes into it as a scene.
    const mixed = [n('b1', 'book', null), n('c1', 'chapter', 'b1'), n('a1', 'act', 'c1'), n('s1', 'scene', 'a1'), n('s2', 'scene', 'c1', 1)]
    expect(done(moveIn(page(mixed), 's2'))).toMatchObject({ add: [], kinds: [], place: [{ id: 's2', parentId: 'a1', after: 's1' }] })
    expect(why(moveIn(page(), 'a2'))).toMatch(/no lower level/)
    expect(why(moveIn(page(), 'm1'))).toMatch(/nothing above/)
    expect(why(moveIn(page(), 'm2'))).toMatch(/lowest level/)
  })

  it('moves a node out of what it is in, to after it, as one of those', () => {
    expect(done(moveOut(page(), 'm2'))).toMatchObject({ kinds: [{ id: 'm2', kind: 'scene' }], place: [{ id: 'm2', parentId: 'a1', after: 's2' }] })
    expect(done(moveOut(page(), 's1'))).toMatchObject({ kinds: [{ id: 's1', kind: 'act' }], place: [{ id: 's1', parentId: 'c1', after: 'a1' }] })
    expect(why(moveOut(page(), 'a1'))).toBe('It is at the top of its chapter already.')
  })
})

describe('adding from the buttons', () => {
  it('adds one beside a container, and one at the end of what is in a node', () => {
    expect(done(sibling(page(), 'a1')).add).toEqual([{ id: 'n1', kind: 'act', parentId: 'c1', after: 'a1', patch: undefined }])
    expect(done(addInto(page(), 'c1', 'act')).add).toEqual([{ id: 'n1', kind: 'act', parentId: 'c1', after: 'a2' }])
    // Into a node written in itself: its words go into a first one.
    expect(done(addInto(page(), 's1', 'moment'))).toMatchObject({ add: [{ id: 'n2', parentId: 's1', after: null }, { id: 'n1', parentId: 's1', after: 'n2' }], texts: [{ to: 'n2', pieces: [{ from: 's1', start: 0, end: null }] }], focus: { id: 'n1', at: 'start' } })
    expect(addInto(page(), 's1', 'act')).toBeNull()
  })
})

describe('a step made ready', () => {
  const body = (id: string) => TEXT[id] ?? ''
  const ids = () => { let k = 0; return () => `x${(k += 1)}` }

  it('finds the moments the texts are in: a moment in itself, any other node in its hidden free draft', () => {
    // A scene split: the first part stays in its free draft, the new scene gets one.
    const split = plan(done(after(page(), 's1', at(5))), NODES, body, ids())
    expect(split.targets).toEqual([
      { key: 'c1', momentId: 'f1', pieces: [{ key: 'c1', momentId: 'f1', start: 0, end: 5 }] },
      { key: 'c1', momentId: 'x1', pieces: [{ key: 'c1', momentId: 'f1', start: 5, end: 9 }] },
    ])
    expect(split.add.map(a => [a.id, a.kind, a.parentId, a.patch?.freeDraft ?? false])).toEqual([['n1', 'scene', 'a1', false], ['x1', 'moment', 'n1', true]])
    expect(split.remove).toEqual([])
    expect([split.home('s1'), split.home('n1')]).toEqual(['f1', 'x1'])
    // A moment split: both are their own.
    expect(plan(done(after(page(), 'm1', at(3))), NODES, body, ids()).targets.map(t => t.momentId)).toEqual(['m1', 'n1'])
  })

  it('takes away a free draft left with nothing, and leaves out pieces with no words', () => {
    const broken = plan(done(breakDown(page(), 's1', at(5))), NODES, body, ids())
    expect(broken.targets.map(t => [t.momentId, t.pieces[0].momentId])).toEqual([['n1', 'f1'], ['n2', 'f1']])
    expect(broken.remove).toEqual(['f1'])
    // Joined: the node goes with its text; a text with no words is no piece.
    const joined = plan(done(join(page(), 'm1')), NODES, body, ids())
    expect(joined.targets).toEqual([{ key: 'c1', momentId: 'f1', pieces: [{ key: 'c1', momentId: 'f1', start: 0, end: 9 }, { key: 'c1', momentId: 'm1', start: 0, end: 6 }] }])
    expect(joined.remove).toEqual(['m1'])
    expect(plan(done(join(page(), 's3')), NODES, body, ids()).targets).toEqual([])
  })

  it('moves the words of a node that becomes a moment into itself, and of one that stops being one into a free draft', () => {
    const out = plan(done(moveOut(page(), 'm2')), NODES, body, ids())
    expect(out.patch).toEqual([{ id: 'm2', patch: { kind: 'scene' } }])
    expect(out.targets).toEqual([{ key: 'c1', momentId: 'x1', pieces: [{ key: 'c1', momentId: 'm2', start: 0, end: 5 }] }])
    expect(out.add).toEqual([{ id: 'x1', kind: 'moment', parentId: 'm2', patch: { freeDraft: true, order: -1 } }])
    const flat = [n('b1', 'book', null), n('c1', 'chapter', 'b1'), n('s1', 'scene', 'c1'), free('f1', 's1'), n('s2', 'scene', 'c1', 1), free('f2', 's2')]
    const into = plan(done(moveIn(page(flat, 'c1', ['s1', 's2']), 's2')), flat, id => ({ f1: 'One.', f2: 'Two.' } as Record<string, string>)[id] ?? '', ids())
    expect(into.targets.map(t => [t.momentId, t.pieces[0].momentId])).toEqual([['n1', 'f1'], ['s2', 'f2']])
    expect(into.remove.sort()).toEqual(['f1', 'f2'])
  })

  it('files a text under its chapter, and under what it is written in where there is no chapter', () => {
    const loose = [n('b1', 'book', null), n('l1', 'scene', 'b1', 0, { loose: true }), free('f', 'l1')]
    const step = plan(done(breakDown(page(loose, 'l1', ['l1']), 'l1', at(2))), loose, () => 'A. B.', ids())
    expect(step.targets.map(t => [t.key, t.momentId, t.pieces[0].key])).toEqual([['l1', 'n1', 'l1'], ['l1', 'n2', 'l1']])
  })
})
