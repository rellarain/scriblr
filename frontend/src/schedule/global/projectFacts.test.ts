import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../api/types'
import { measure, presetGoal } from '../../lib/schedule/goals'
import { factsFrom } from './projectFacts'

const plotNode = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}): PlotNode => ({
  id, kind, parentId, order: 0, title: id, body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, ...over,
})
const outlineNode = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}): OutlineNode => ({
  id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null, ...over,
})

const PLOT = {
  schemaVersion: 1,
  nodes: [
    plotNode('cat_conf', 'category', null, { element: 'conflict', title: 'Rivalries' }),
    plotNode('cat_cast', 'category', null, { element: 'character', title: 'The family' }),
    plotNode('pl_feud', 'plotline', 'cat_conf', { body: 'Two houses', keywords: ['salt'] }),
    plotNode('pl_mara', 'plotline', 'cat_cast', { title: 'Mara' }),
    plotNode('pp1', 'plotpoint', 'pl_feud', { placements: [{ id: 'x1', targetId: 'sc1', paragraphIndex: null, awareness: null }] }),
    plotNode('pp2', 'plotpoint', 'pl_feud', { placements: [{ id: 'x2', targetId: 'ch2', paragraphIndex: null, awareness: null }] }),
    plotNode('pp3', 'plotpoint', 'pl_mara'),
  ],
}
const OUTLINE = {
  schemaVersion: 1,
  nodes: [
    outlineNode('b1', 'book', null, { title: 'Book one' }),
    outlineNode('ch1', 'chapter', 'b1', { synopsis: 'Arrival', wordCountGoal: 1000 }),
    outlineNode('sc1', 'scene', 'ch1'),
    outlineNode('ch2', 'chapter', 'b1', { status: 'revised' }),
  ],
}
const WORDS = { chapters: { ch1: 1200, ch2: 300 }, books: { b1: 1500 }, nodes: {} }

describe('a project’s facts', () => {
  it('reads plotlines, the cast and chapters off the plot and the outline', () => {
    const { facts, parts } = factsFrom(PLOT, OUTLINE, WORDS)
    expect(facts.plotlines.map(t => [t.id, t.elementId, t.values.plotpoints, t.values.chapters])).toEqual([['pl_feud', 'conflict', 2, 2], ['pl_mara', 'character', 1, 0]])
    expect(facts.characters.map(t => t.id)).toEqual(['pl_mara'])
    const [ch1, ch2] = facts.chapters
    expect(ch1).toMatchObject({ bookId: 'b1', wordGoal: 1000, values: { description: 1, plotpoints: 1, words: 1200, status: 2 } })
    expect(ch2.values.status).toBe(3)
    expect(facts.words).toBe(1500)
    expect(parts).toEqual({
      categories: [{ id: 'cat_conf', title: 'Rivalries', element: 'conflict' }, { id: 'cat_cast', title: 'The family', element: 'character' }],
      elements: [{ id: 'conflict', title: 'Conflict' }, { id: 'character', title: 'Character' }],
      books: [{ id: 'b1', title: 'Book one' }],
    })
  })

  it('is what a measured goal counts', () => {
    const { facts } = factsFrom(PLOT, OUTLINE, WORDS)
    const goal = { ...presetGoal('plotline'), rules: [{ key: 'plotpoints', op: 'atLeast' as const, min: 2, max: null }] }
    expect(measure(goal, facts)).toMatchObject({ have: 1.5, of: 2, share: 0.75 })
    expect(measure({ ...presetGoal('words'), words: 3000 }, facts).share).toBe(0.5)
  })
})
