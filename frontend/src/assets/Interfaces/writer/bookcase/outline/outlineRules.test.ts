import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../../../../../api/types'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import { outlineIndex } from '../plot/assigning'
import { chapterStatus } from './chapterStatus'
import { addable, goesInto, usedLevels } from './levels'
import { castIn, placesBelow, placesFound, pointsIn, recentPlaces, timesBelow } from './settingsUp'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) => ({ id, kind, parentId, order: 0, title: id, plotlineIds: [], ...over } as unknown as OutlineNode)
const outline = [
  node('b', 'book', null, { placeIds: ['harbor'] }), node('c', 'chapter', 'b', { placeIds: ['vault'], times: [{ system: 's', values: { day: 3 } }] }), node('a', 'act', 'c'),
  node('s1', 'scene', 'a', { placeIds: ['harbor'], time: { system: 's', values: { day: 1 } } }), node('s2', 'scene', 'a', { order: 1, placeIds: ['roof'], time: { system: 's', values: { day: 1 } } }), node('c2', 'chapter', 'b', { order: 1 }),
]
const ix = outlineIndex(outline)
const plot = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}) => ({ id, kind, parentId, order: 0, title: id, ...over } as unknown as PlotNode)
const at = (...ids: string[]) => ({ placements: ids.map(targetId => ({ id: targetId, targetId, paragraphIndex: null, awareness: null })) })
const tree = [
  plot('folk', 'category', null, { element: 'character' }), plot('mara', 'plotline', 'folk'), plot('things', 'category', null, { element: 'items' }), plot('key', 'plotline', 'things'),
  plot('p1', 'plotpoint', 'mara', at('s2', 'c2')), plot('p2', 'plotpoint', 'key', at('s1')), plot('p3', 'plotpoint', 'mara', at('c2')), plot('p4', 'plotpoint', 'mara'),
]
const byId = new Map(tree.map(n => [n.id, n]))

describe('the levels', () => {
  it('are books and chapters, those switched on, and those the outline has', () => {
    expect([...usedLevels(['scene'], [node('a1', 'arc', 'b')])].sort()).toEqual(['arc', 'book', 'chapter', 'scene'])
    expect([...usedLevels(undefined, [node('m', 'moment', 'c', { freeDraft: true })])].sort()).toEqual(['book', 'chapter'])
  })
  it('say what goes into what', () => {
    const used = usedLevels(['arc', 'scene', 'moment'], [])
    expect(addable('book', used)).toEqual(['arc', 'chapter'])
    expect(addable('chapter', used)).toEqual(['scene'])
    expect(addable('scene', used)).toEqual(['moment'])
    expect(addable('chapter', usedLevels([], []))).toEqual([])
    expect([goesInto('chapter', 'arc'), goesInto('scene', 'chapter'), goesInto('scene', 'book'), goesInto('arc', 'chapter')]).toEqual([true, true, false, false])
  })
})

describe('what goes up', () => {
  it('is the scenes\u2019 places and times, each once, less what the node has itself', () => {
    expect(placesBelow(ix, ix.byId.get('c')!).map(p => [p.value, p.from.id])).toEqual([['harbor', 's1'], ['roof', 's2']])
    expect(placesBelow(ix, ix.byId.get('b')!).map(p => [p.value, p.from.id])).toEqual([['vault', 'c'], ['roof', 's2']])
    expect(timesBelow(ix, ix.byId.get('b')!).map(t => [t.value, t.from.id])).toEqual([[{ system: 's', values: { day: 3 } }, 'c'], [{ system: 's', values: { day: 1 } }, 's1']])
  })
  it('is who and what has a plotpoint there', () => {
    expect(pointsIn(ix, tree, 'c').map(p => p.id)).toEqual(['p2', 'p1'])
    expect(castIn(pointsIn(ix, tree, 'c'), byId)).toEqual({ characters: [byId.get('mara')], items: [byId.get('key')] })
    expect(castIn(pointsIn(ix, tree, 'a'), byId).items).toHaveLength(1)
  })
})

describe('a chapter\u2019s status', () => {
  const has = (over: object) => ({ points: 0, words: 0, goal: 1000, flags: [] as RevisionFlag[], ...over })
  const flag = (over: object) => ({ scope: 'passage', chapterId: 'c', resolvedAt: null, ...over } as unknown as RevisionFlag)
  const of = (id: string, over: object = {}) => chapterStatus(ix, ix.byId.get(id)!, has(over)).status
  it('is worked out as the chapter grows', () => {
    expect(of('c2')).toBe('idea')
    expect(of('c2', { points: 1 })).toBe('outlined')
    expect(of('c')).toBe('outlined')
    expect(of('c', { words: 1000 })).toBe('drafted')
    expect(of('c', { words: 5000, goal: 0 })).toBe('outlined')
    expect(of('c', { words: 1000, flags: [flag({ resolvedAt: 'x' }), flag({})] })).toBe('drafted')
    expect(of('c', { words: 1000, flags: [flag({ resolvedAt: 'x' }), flag({ chapterId: null, tree: 'outline', nodeId: 's1', resolvedAt: 'x' }), flag({ chapterId: 'c2' })] })).toBe('revised')
  })
  it('stays what it was said to be', () => {
    expect(chapterStatus(ix, { ...ix.byId.get('c2')!, status: 'revised' }, has({}))).toEqual({ status: 'revised', byHand: true })
  })
})

describe('choosing a place (ST9)', () => {
  it('offers the places used nearest before it in its book first, then those after it', () => {
    expect(recentPlaces(ix, ix.byId.get('c2')!)).toEqual(['roof', 'harbor', 'vault'])
    expect(recentPlaces(ix, ix.byId.get('s1')!)).toEqual(['vault', 'harbor', 'roof'])
    expect(recentPlaces(ix, ix.byId.get('c2')!, 1)).toEqual(['roof'])
  })
  it('finds a place by a word of its name, and shows the places it is in', () => {
    const places = [plot('vale', 'place', null, { title: 'Tarrow Vale' }), plot('mill', 'place', 'vale', { title: 'The old mill' }), plot('ford', 'place', 'vale', { title: 'Ford' })]
    const found = placesFound(places, 'MILL', new Map(places.map(p => [p.id, p])))
    expect([...found.found]).toEqual(['mill'])
    expect([...found.shown].sort()).toEqual(['mill', 'vale'])
  })
})
