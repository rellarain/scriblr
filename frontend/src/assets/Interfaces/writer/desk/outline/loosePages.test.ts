import { describe, expect, it } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { toChapterStatus } from '../../../../../lib/desk/unitStatus'
import { chapterStatus } from '../../bookcase/outline/chapterStatus'
import { draftPage, rowNames, textOf } from '../../bookcase/draft/pages'
import { outlineIndex } from '../../bookcase/plot/assigning'
import { placeName } from '../../bookcase/plot/assignTool'

// What the bookcase's own rules make of the desk's loose scenes and statuses (D3): the same files are read by both until the desk is turned on.

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: '', synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null, ...over } as OutlineNode)
const NODES = [
  node('b1', 'book', null, { title: 'Low Water' }),
  node('c1', 'chapter', 'b1'),
  node('s1', 'scene', 'c1'), node('s1t', 'moment', 's1', { freeDraft: true }),
  node('m1', 'moment', 's1'),
  node('l1', 'scene', 'b1', { order: 5, loose: true, title: 'The letter' }), node('l1t', 'moment', 'l1', { freeDraft: true }),
  node('l2', 'scene', 'b1', { order: 6, loose: true }),
  node('lm', 'moment', 'l2'),
]
const ix = outlineIndex(NODES)
const of = (id: string) => ix.byId.get(id)!

describe('a loose scene in the Draft’s rules', () => {
  it('keeps its text under itself, as the backend files it', () => {
    expect(textOf(ix, of('l1'))).toEqual({ ownerId: 'l1', chapterId: 'l1', momentId: 'l1t' })
    // A moment in it is filed under the scene (the backend's home_of: no chapter above it, so what it is in).
    expect(textOf(ix, of('lm'))).toEqual({ ownerId: 'lm', chapterId: 'l2', momentId: 'lm' })
    // In a chapter, a text is the chapter's, as ever.
    expect(textOf(ix, of('s1')).chapterId).toBe('c1')
    expect(textOf(ix, of('m1')).chapterId).toBe('c1')
  })

  it('is a page of its own, and is not on its book’s', () => {
    const page = draftPage(ix, 'l1')
    expect([page.kind, page.of?.id, page.chapterIds]).toEqual(['part', 'l1', ['l1']])
    expect(page.rows.map(r => [r.node?.id, r.text?.momentId])).toEqual([['l1', 'l1t']])
    // Chosen from a moment inside it, the page is still the scene's.
    expect(draftPage(ix, 'lm').of?.id).toBe('l2')
    expect(draftPage(ix, 'b1').rows.map(r => r.node?.id)).not.toContain('l1')
  })

  it('has no number until it is put into a chapter', () => {
    expect(rowNames(ix, draftPage(ix, 'l1').rows).get('l1')).toBe('Loose scene')
    expect(placeName(ix, of('l1'))).toBe('Loose scene: The letter')
    expect(placeName(ix, of('l2'))).toBe('Loose scene')
    expect(placeName(ix, of('s1'))).toBe('Chapter 1, scene 1')
  })
})

describe('a status said in the desk’s words, in the bookcase', () => {
  it('is read as the bookcase’s own', () => {
    expect(['empty', 'sketched', 'drafted', 'revised', 'done', 'idea', 'outlined'].map(s => toChapterStatus(s as never))).toEqual(['idea', 'outlined', 'drafted', 'revised', 'revised', 'idea', 'outlined'])
    expect(toChapterStatus(null)).toBeNull()
    const has = { points: 0, words: 0, goal: 0, flags: [] }
    expect(chapterStatus(ix, node('c9', 'chapter', 'b1', { status: 'sketched' }), has)).toEqual({ status: 'outlined', byHand: true })
    expect(chapterStatus(ix, node('c9', 'chapter', 'b1', { status: 'done' }), has)).toEqual({ status: 'revised', byHand: true })
    expect(chapterStatus(ix, node('c9', 'chapter', 'b1'), has)).toEqual({ status: 'idea', byHand: false })
  })
})
