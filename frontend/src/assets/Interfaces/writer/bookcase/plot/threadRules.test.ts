import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { chaptersOf, outlineIndex } from './assigning'
import { bookFor, quietSay, threadOf } from './threadRules'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, order = 0) => ({ id, kind, parentId, order, title: id, plotlineIds: [] } as unknown as OutlineNode)
const ix = outlineIndex([
  node('s', 'series', null), node('b0', 'book', null, 1), node('b1', 'book', 's'), node('a', 'arc', 'b1'), node('c1', 'chapter', 'a'), node('c2', 'chapter', 'a', 1),
  node('c3', 'chapter', 'b1', 1), node('c4', 'chapter', 'b1', 2), node('c5', 'chapter', 'b1', 3), node('sc', 'scene', 'c2'),
])
const point = (id: string, ...targets: string[]) => ({ id, kind: 'plotpoint', placements: targets.map(targetId => ({ id: targetId, targetId })) } as unknown as PlotNode)
const chapters = chaptersOf(ix, 'b1')

describe('a plotline along a book', () => {
  it('has its plotpoints by chapter, also those on what is inside one', () => {
    expect(chapters.map(c => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5'])
    const t = threadOf(ix, [point('p', 'sc', 'c1'), point('q', 'c2', 'b0')], chapters)
    expect(t.cells.map(c => c.map(p => p.id))).toEqual([['p'], ['p', 'q'], [], [], []])
    expect(t.quiet).toEqual({ n: 3, from: 2, to: 4 })
    expect(quietSay(t)).toBe('Quiet for 3 chapters: 3 to 5')
  })
  it('is quiet only for two or more chapters in a row, after its first', () => {
    expect(threadOf(ix, [point('p', 'c3', 'c5')], chapters).quiet).toBeNull()
    expect(quietSay(threadOf(ix, [point('p', 'c5')], chapters))).toBe('Steady')
    expect(quietSay(threadOf(ix, [], chapters))).toBe('Not in this book yet')
  })
  it('follows the book chosen, else the first', () => {
    expect(bookFor(ix, 'b0')?.id).toBe('b0')
    expect(bookFor(ix, 'sc')?.id).toBe('b1')
    expect(bookFor(ix, 's')?.id).toBe('b1')
    expect(bookFor(ix, null)?.id).toBe('b1')
  })
})
