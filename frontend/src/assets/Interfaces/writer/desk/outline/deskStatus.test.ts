import { describe, expect, it } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import { outlineIndex } from '../../bookcase/plot/assigning'
import { nodeStatus, notesOn, type StatusFacts } from './deskStatus'

const node = (id: string, kind: OutlineNode['kind'], parentId: string | null, over: Partial<OutlineNode> = {}) =>
  ({ id, kind, parentId, order: 0, title: id, synopsis: '', draftRef: null, flag: null, color: null, chapterCountTarget: null, plotlineIds: [], wordCountGoal: null, ...over } as OutlineNode)
const NODES = [
  node('b1', 'book', null),
  node('c1', 'chapter', 'b1'),
  node('s1', 'scene', 'c1'), node('s1t', 'moment', 's1', { freeDraft: true }),
  node('s2', 'scene', 'c1', { order: 1 }),
  node('c2', 'chapter', 'b1', { order: 1 }),
  node('c3', 'chapter', 'b1', { order: 2 }),
  node('loose', 'scene', 'b1', { order: 9, loose: true }),
]
const facts = (over: Partial<StatusFacts> = {}, words: Record<string, number> = {}, points: Record<string, number> = {}): StatusFacts =>
  ({ ix: outlineIndex(NODES), words: id => words[id] ?? 0, points: id => points[id] ?? 0, flags: [], ...over })
const of = (f: StatusFacts, id: string) => nodeStatus(f, f.ix.byId.get(id)!)

describe('how far a node of the outline has come', () => {
  it('reads a node with nothing under it from its own work', () => {
    expect(of(facts(), 'c2')).toEqual({ status: 'empty', byHand: false })
    expect(of(facts({}, {}, { c2: 1 }), 'c2').status).toBe('sketched')
    expect(of(facts({}, { c2: 300 }), 'c2').status).toBe('drafted')
  })

  it('reads a chapter from what is in it: as far as the least far, and begun as soon as one is', () => {
    expect(of(facts(), 'c1').status).toBe('empty')
    expect(of(facts({}, { s1: 120 }), 'c1').status).toBe('sketched')
    expect(of(facts({}, { s1: 120, s2: 80 }), 'c1').status).toBe('drafted')
    // (The book is not as far as a loose scene that is not in its chapters.)
    expect(of(facts({}, { loose: 900 }), 'b1').status).toBe('empty')
  })

  it('counts a note on the node or on its text, and is revised when every one is resolved', () => {
    const resolved = '2026-12-26T10:00:00Z'
    const flags = [
      { scope: 'passage', momentId: 's1t', resolvedAt: resolved },
      { scope: 'node', tree: 'outline', nodeId: 's1', momentId: null, resolvedAt: resolved },
      { scope: 'node', tree: 'plot', nodeId: 's1', momentId: null, resolvedAt: null },
      { scope: 'passage', momentId: 'gone', resolvedAt: null },
    ]
    const f = facts({ flags }, { s1: 120 })
    expect(notesOn(f, 's1')).toHaveLength(2)
    expect(of(f, 's1').status).toBe('revised')
    expect(of(facts({ flags: [...flags, { scope: 'passage', momentId: 's1t', resolvedAt: null }] }, { s1: 120 }), 's1').status).toBe('drafted')
  })

  it('keeps what the writer said, in either set of words', () => {
    const said = (status: OutlineNode['status']) => nodeStatus(facts({}, { c3: 500 }), node('c3', 'chapter', 'b1', { status }))
    expect(said('done')).toEqual({ status: 'done', byHand: true })
    expect(said('outlined')).toEqual({ status: 'sketched', byHand: true })
    expect(said(null)).toEqual({ status: 'drafted', byHand: false })
  })
})
