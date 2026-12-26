import { describe, expect, it } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { outlineNode } from '../../../../../test/workspaceBackend'
import { outlineIndex, relevantLines } from '../../bookcase/plot/assigning'
import { pressTick, setTick, tickOf, tickPatches } from './ticks'

// Assigning by checkboxes (D7): what a tick shows, and what pressing it does to the outline.

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const OUTLINE = [
  outlineNode('b1', 'book', null, 'Low Water'), outlineNode('a1', 'arc', 'b1', 'Out'), outlineNode('c1', 'chapter', 'a1', 'One'), outlineNode('c2', 'chapter', 'a1', 'Two', 1),
  outlineNode('c3', 'chapter', 'b1', 'Three', 1), outlineNode('s1', 'scene', 'c3', 'A scene'),
]
const at = (nodes: OutlineNode[], line: string) => Object.fromEntries(['b1', 'a1', 'c1', 'c2', 'c3'].map(id => [id, tickOf(outlineIndex(nodes), line, id)]))
const relevant = (nodes: OutlineNode[], id: string) => relevantLines(outlineIndex(nodes), id)

describe('a tick', () => {
  it('is on where the plotline matters in all that is inside, and in part where it matters only somewhere', () => {
    expect(at(OUTLINE, 'line')).toEqual({ b1: 'off', a1: 'off', c1: 'off', c2: 'off', c3: 'off' })
    const chapter = OUTLINE.map(n => (n.id === 'c1' ? on(n, { plotlineIds: ['line'] }) : n))
    expect(at(chapter, 'line')).toEqual({ b1: 'part', a1: 'part', c1: 'on', c2: 'off', c3: 'off' })
    const book = OUTLINE.map(n => (n.id === 'b1' ? on(n, { plotlineIds: ['line'] }) : n))
    expect(at(book, 'line')).toEqual({ b1: 'on', a1: 'on', c1: 'on', c2: 'on', c3: 'on' })
    // Switched off in one chapter, the book and its arc are ticked in part.
    const but = book.map(n => (n.id === 'c2' ? on(n, { plotlineOffIds: ['line'] }) : n))
    expect(at(but, 'line')).toEqual({ b1: 'part', a1: 'part', c1: 'on', c2: 'off', c3: 'on' })
  })
})

describe('pressing a tick', () => {
  it('ticks a book with all that is inside, whatever was ticked or switched off there', () => {
    const mixed = OUTLINE.map(n => (n.id === 'c1' ? on(n, { plotlineIds: ['line'] }) : n.id === 'c3' ? on(n, { plotlineOffIds: ['line'] }) : n))
    const next = pressTick(mixed, 'line', 'b1')
    expect(at(next, 'line')).toEqual({ b1: 'on', a1: 'on', c1: 'on', c2: 'on', c3: 'on' })
    // It is the book's now: nothing inside says it again.
    expect(next.filter(n => n.plotlineIds.includes('line')).map(n => n.id)).toEqual(['b1'])
    expect(next.some(n => (n.plotlineOffIds ?? []).includes('line'))).toBe(false)
    // Other plotlines are left as they were.
    const other = pressTick(mixed.map(n => (n.id === 'c2' ? on(n, { plotlineIds: ['other'] }) : n)), 'line', 'b1')
    expect(relevant(other, 'c2')).toEqual(['line', 'other'])
  })

  it('unticks a book with all that is inside', () => {
    const book = OUTLINE.map(n => (n.id === 'b1' ? on(n, { plotlineIds: ['line'] }) : n.id === 'c1' ? on(n, { plotlineIds: ['line'] }) : n))
    expect(at(pressTick(book, 'line', 'b1'), 'line')).toEqual({ b1: 'off', a1: 'off', c1: 'off', c2: 'off', c3: 'off' })
  })

  it('unticks one chapter of a ticked book by switching it off there, and ticks it back', () => {
    const book = OUTLINE.map(n => (n.id === 'b1' ? on(n, { plotlineIds: ['line'] }) : n))
    const off = pressTick(book, 'line', 'c2')
    expect(off.find(n => n.id === 'c2')?.plotlineOffIds).toEqual(['line'])
    expect(at(off, 'line')).toEqual({ b1: 'part', a1: 'part', c1: 'on', c2: 'off', c3: 'on' })
    expect(at(pressTick(off, 'line', 'c2'), 'line')).toEqual({ b1: 'on', a1: 'on', c1: 'on', c2: 'on', c3: 'on' })
    // An arc ticked in part is ticked whole by a press.
    expect(at(pressTick(off, 'line', 'a1'), 'line').a1).toBe('on')
  })

  it('does nothing to what takes no plotline, and says what changed as patches', () => {
    expect(setTick(OUTLINE, 'line', 's1', true)).toBe(OUTLINE)
    expect(setTick(OUTLINE, 'line', 'c1', false)).toBe(OUTLINE)
    const next = setTick(OUTLINE, 'line', 'c1', true)
    expect(tickPatches(OUTLINE, next)).toEqual([{ id: 'c1', patch: { plotlineIds: ['line'], plotlineOffIds: [] } }])
  })
})
