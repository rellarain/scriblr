import { describe, expect, it } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { outlineIndex } from '../plot/assigning'
import { paragraphsOf, partsOf, suggestedCuts } from './cuts'
import { draftPage } from './pages'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) => ({ id, kind, parentId, order: 0, title: id, plotlineIds: [], ...over } as unknown as OutlineNode)
const free = (id: string, parentId: string | null) => node(id, 'moment', parentId, { freeDraft: true, order: -1 })
const outline = [
  node('b', 'book', null), node('a', 'arc', 'b'), node('c1', 'chapter', 'a'), free('t1', 'c1'), node('c2', 'chapter', 'b', { order: 1 }), free('t2', 'c2'),
  node('s1', 'scene', 'c2'), node('m1', 'moment', 's1'), node('s2', 'scene', 'c2', { order: 1 }), free('t3', 's2'),
]
const shown = (nodes: OutlineNode[], id: string | null) => {
  const page = draftPage(outlineIndex(nodes), id)
  return [page.kind, ...page.rows.map(r => `${'.'.repeat(r.depth)}${r.node?.id ?? 'project'}${r.text ? `=${r.text.chapterId}/${r.text.momentId}` : ''}${r.loose ? '?' : ''}`)]
}

describe('the page', () => {
  it('is the project until there is a book', () => {
    expect(shown([], null)).toEqual(['project', 'project=/null'])
    expect(shown([free('p', null)], null)).toEqual(['project', 'project=p/p'])
    const page = draftPage(outlineIndex([...outline, free('p', null)]), null)
    expect([page.kind, page.loose, page.chapterIds]).toEqual(['none', { ownerId: null, chapterId: 'p', momentId: 'p' }, ['p']])
  })
  it('is a chapter with a row for each level, the text in the lowest', () => {
    expect(shown(outline, 'c1')).toEqual(['chapter', 'c1=c1/t1'])
    // (The text it had before its scenes is loose.)
    expect(shown(outline, 'm1')).toEqual(['chapter', 'c2', 'c2=c2/t2?', '.s1', '..m1=c2/m1', '.s2=c2/t3'])
  })
  it('is a book or an arc, its chapters one after the other', () => {
    expect(shown(outline, 'b').slice(0, 3)).toEqual(['part', 'c1=c1/t1', 'c2'])
    expect(shown(outline, 'a')).toEqual(['part', 'c1=c1/t1'])
    expect(shown([node('b', 'book', null)], 'b')).toEqual(['part', 'b=b/null'])
    expect(draftPage(outlineIndex([...outline, free('bt', 'b')]), 'b')).toMatchObject({ chapterIds: ['b', 'c1', 'c2'], rows: expect.arrayContaining([expect.objectContaining({ loose: true, text: { ownerId: 'b', chapterId: 'b', momentId: 'bt' } })]) })
  })
})

const TEXT = '# The gate\n\nIt stood open.\n\nMara went in.\n\n* * *\n\nNobody came.\n\n# The bell\nIt rang.'
describe('a text to be cut', () => {
  it('is suggested its headings and what follows a scene break', () => {
    expect(paragraphsOf(TEXT).map(p => p.text)).toEqual(['# The gate', 'It stood open.', 'Mara went in.', '* * *', 'Nobody came.', '# The bell\nIt rang.'])
    expect(suggestedCuts(TEXT)).toEqual([4, 5])
  })
  it('falls into parts named by their headings, the scene breaks between them left out', () => {
    const parts = partsOf(TEXT, suggestedCuts(TEXT)).map(p => [p.title, TEXT.slice(p.start, p.end)])
    expect(parts).toEqual([['The gate', 'It stood open.\n\nMara went in.'], ['', 'Nobody came.'], ['The bell', 'It rang.']])
    expect(partsOf(TEXT, [])).toHaveLength(1)
    expect(partsOf('One.\n\nTwo.', [1, 1, 9]).map(p => p.start)).toEqual([0, 6])
    expect(partsOf('  \n\n ', [1])).toEqual([])
    const lone = partsOf('One.\n\n# Last', [1])
    expect(lone[1]).toEqual({ start: 12, end: 12, title: 'Last' })
  })
})
