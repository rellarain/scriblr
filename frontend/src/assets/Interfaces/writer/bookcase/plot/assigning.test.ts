import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import { assignLine, chapterOf, dropLine, forgetLines, linesAt, lowestOf, outlineIndex, placesOf, relevantLines, settlePlacements, takes } from './assigning'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', plotlineIds: [], plotlineOffIds: [], ...over } as unknown as OutlineNode)
const outline = [
  node('series', 'series', null), node('book', 'book', 'series', { plotlineIds: ['heist', 'mara'] }), node('arc', 'arc', 'book', { plotlineIds: ['idris'] }),
  node('ch1', 'chapter', 'arc', { plotlineOffIds: ['mara'], plotlineIds: ['key'] }), node('act', 'act', 'ch1'), node('s2', 'scene', 'act', { order: 1 }), node('s1', 'scene', 'act'),
  node('ch2', 'chapter', 'arc', { order: 1 }), node('free', 'moment', 'ch2', { freeDraft: true }),
]
const point = (id: string, targets: string[]) => ({ id, kind: 'plotpoint', parentId: 'heist', order: 0, title: id, placements: targets.map((targetId, i) => ({ id: `${id}${i}`, targetId })) } as unknown as PlotNode)
const ix = outlineIndex(outline)
const line = { kind: 'plotline' }, beat = { kind: 'plotpoint' }

describe('what goes where', () => {
  it('takes a plotline on a book, an arc or a chapter, and a plotpoint on a chapter or its lowest used level', () => {
    const on = (plot: { kind: string }) => outline.filter(n => takes(ix, plot, n.id)).map(n => n.id)
    expect(on(line)).toEqual(['book', 'arc', 'ch1', 'ch2'])
    expect(on(beat)).toEqual(['ch1', 's2', 's1', 'ch2'])
    expect(takes(ix, { kind: 'category' }, 'ch1')).toBe(false)
    expect(takes(ix, beat, 'gone')).toBe(false)
  })

  it('finds the lowest level in order, and the chapter something is in', () => {
    expect(lowestOf(ix, ix.byId.get('ch1')!).id).toBe('s1')
    expect(lowestOf(ix, ix.byId.get('ch2')!).id).toBe('ch2')
    expect(chapterOf(ix, 's2')?.id).toBe('ch1')
    expect(chapterOf(ix, 'book')).toBeUndefined()
  })
})

describe('the plotlines that matter at a node', () => {
  it('come down from the book and the arc until they are switched off', () => {
    expect(relevantLines(ix, 'book')).toEqual(['heist', 'mara'])
    expect(relevantLines(ix, 'ch1')).toEqual(['heist', 'idris', 'key'])
    expect(linesAt(ix, 'ch1')).toEqual([{ id: 'heist', from: ix.byId.get('book'), off: false }, { id: 'mara', from: ix.byId.get('book'), off: true }, { id: 'idris', from: ix.byId.get('arc'), off: false }, { id: 'key', from: null, off: false }])
    // Inside a chapter they are the chapter's.
    expect(relevantLines(ix, 's1')).toEqual(['heist', 'idris', 'key'])
    expect(relevantLines(ix, null)).toEqual([])
  })

  it('is assigned, taken away, switched off and on again', () => {
    const at = (nodes: OutlineNode[], id: string) => relevantLines(outlineIndex(nodes), id)
    expect(at(assignLine(outline, 'key', 'ch2'), 'ch2')).toEqual(['heist', 'mara', 'idris', 'key'])
    expect(at(assignLine(outline, 'mara', 'ch1'), 'ch1')).toEqual(['heist', 'mara', 'idris', 'key'])
    expect(assignLine(outline, 'key', 'ch1')).toBe(outline)
    expect(assignLine(outline, 'key', 's1')).toBe(outline)
    const off = dropLine(outline, 'heist', 'ch1')
    expect(at(off, 'ch1')).toEqual(['idris', 'key'])
    expect(at(off, 'ch2')).toContain('heist')
    expect(at(dropLine(outline, 'key', 'ch1'), 'ch1')).toEqual(['heist', 'idris'])
    expect(dropLine(outline, 'mara', 'ch1')).toBe(outline)
  })

  it('leaves nothing behind when the plotline is gone', () => {
    const next = forgetLines(outline, new Set(['mara', 'key']))
    expect(next.flatMap(n => [...n.plotlineIds, ...(n.plotlineOffIds ?? [])])).toEqual(['heist', 'idris'])
    expect(forgetLines(outline, new Set(['none']))).toBe(outline)
  })
})

describe('where it is', () => {
  it('lists the nodes of a plotline and the placements of a plotpoint', () => {
    expect(placesOf(ix, { id: 'heist', kind: 'plotline' } as PlotNode).map(p => p.node.id)).toEqual(['book'])
    expect(placesOf(ix, point('p', ['s1', 'gone', 'ch2']))).toEqual([{ node: ix.byId.get('s1'), placementId: 'p0' }, { node: ix.byId.get('ch2'), placementId: 'p2' }])
  })
})

describe('plotpoints after the outline changed', () => {
  const targets = (nodes: PlotNode[]) => nodes.map(n => (n.placements ?? []).map(p => p.targetId))
  it('go to the first node of a level that a chapter, an act or a scene just got', () => {
    const grown = outlineIndex([...outline, node('a2', 'act', 'ch2', { order: 1 }), node('a1', 'act', 'ch2'), node('m', 'moment', 's1')])
    expect(targets(settlePlacements([point('p', ['ch2', 's1', 's2'])], ix, grown))).toEqual([['a1', 'm', 's2']])
  })
  it('stay on a chapter that had its lower levels already', () => {
    const more = outlineIndex([...outline, node('act2', 'act', 'ch1', { order: 1 })])
    const plot = [point('p', ['ch1'])]
    expect(settlePlacements(plot, ix, more)).toBe(plot)
  })
  it('are one when two meet', () => {
    const grown = outlineIndex([...outline, node('a1', 'act', 'ch2')])
    expect(targets(settlePlacements([point('p', ['ch2', 'a1'])], ix, grown))).toEqual([['a1']])
  })
  it('go up when their level goes: to the act left as the lowest, else to the chapter, and away with it', () => {
    const p = [point('p', ['s1'])]
    const without = (...ids: string[]) => outlineIndex(outline.filter(n => !ids.includes(n.id)))
    expect(targets(settlePlacements(p, ix, without('s1', 's2')))).toEqual([['act']])
    expect(targets(settlePlacements(p, ix, without('s1')))).toEqual([['ch1']])
    expect(targets(settlePlacements(p, ix, without('s1', 's2', 'act', 'ch1')))).toEqual([[]])
  })
})
