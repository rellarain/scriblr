import { describe, expect, it } from 'vitest'
import type { OutlineNode } from '../../../../../api/types'
import type { RevisionPass } from '../../../../../lib/revisionPasses'
import { outlineNode, plotNode } from '../../../../../test/workspaceBackend'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import type { Passage } from '../../bookcase/draft/passages'
import { outlineIndex } from '../../bookcase/plot/assigning'
import { NO_FILTER, filterNotes, filterOfPass, notesOf, passOfFilter, passUnits } from './notes'

const on = (node: OutlineNode, over: Partial<OutlineNode>): OutlineNode => ({ ...node, ...over })
const free = (id: string, parentId: string | null) => on(outlineNode(id, 'moment', parentId, '', -1), { freeDraft: true })
// Mara matters in chapter 2; the vault job in the whole book but not in chapter 1.
const OUTLINE = [
  on(outlineNode('b1', 'book', null, 'Low Water'), { plotlineIds: ['heist'] }),
  on(outlineNode('c1', 'chapter', 'b1', 'The ferry'), { plotlineOffIds: ['heist'] }), free('t1', 'c1'),
  on(outlineNode('c2', 'chapter', 'b1', 'The vault', 1), { plotlineIds: ['mara'] }), outlineNode('s1', 'scene', 'c2', 'The door'), outlineNode('s2', 'scene', 'c2', 'The way down', 1), free('f1', 's1'), free('f2', 's2'),
  on(outlineNode('l1', 'scene', 'b1', 'A loose one', 5), { loose: true }),
]
const ix = outlineIndex(OUTLINE)
const PLOT = [plotNode('cast', 'category', null, 'Cast'), plotNode('mara', 'plotline', 'cast', 'Mara'), plotNode('main', 'category', null, 'Main plots'), plotNode('heist', 'plotline', 'main', 'The vault job'), plotNode('p1', 'plotpoint', 'heist', 'The rope is cut')]
const plot = new Map(PLOT.map(n => [n.id, n]))
const flag = (id: string, over: Partial<RevisionFlag>): RevisionFlag =>
  ({ id, scope: 'project', type: 'review', note: '', chapterId: null, momentId: null, start: 0, end: 0, snippet: '', stale: false, mergeWith: null, createdAt: `2026-01-0${id.slice(1)}T00:00:00Z`, resolvedAt: null, outcome: '', tree: null, nodeId: null, ...over })
const FLAGS = [
  flag('f1', { scope: 'passage', type: 'expand', chapterId: 'c2', momentId: 'f1', start: 4, end: 8, snippet: 'door', note: 'More of it.' }),
  flag('f2', { scope: 'node', tree: 'plot', nodeId: 'p1', type: 'change' }),
  flag('f3', { scope: 'node', tree: 'outline', nodeId: 'c1', type: 'add', resolvedAt: '2026-02-01T00:00:00Z' }),
  flag('f4', { note: 'Is the ferry too early?', title: 'The ferry', became: 'A task in the plan' }),
  flag('f5', { scope: 'node', tree: 'plot', nodeId: 'gone', type: 'remove' }),
  flag('f6', { scope: 'passage', type: 'simplify', chapterId: 'c1', momentId: 't1', start: 0, end: 3, snippet: 'The', stale: true }),
]
const passage = (id: string, over: Partial<Passage>): Passage => ({ id, kind: 'note', label: 'Note', chapterId: 'c2', momentId: 'f2', start: 0, end: 4, text: 'Check this.', snippet: 'They', value: 0, resolved: false, stale: false, createdAt: '2026-01-08T00:00:00Z', ...over })
const NOTES = notesOf(ix, plot, [passage('m1', {}), passage('m2', { kind: 'reaction', value: 2 })], FLAGS, [{ id: 'j1', title: 'check the tax per bushel', body: '', order: 0, createdAt: '2026-01-09T00:00:00Z', updatedAt: '', became: '' }])
const ids = (list: Array<{ id: string }>) => list.map(n => n.id)
const facts = { ix, plot, pickedId: null as string | null }

describe('the notes of a project', () => {
  it('are its flags, the bookcase\u2019s notes on words and the Scratchpad\u2019s jottings, newest first, each with its phase', () => {
    // (A note on a node that is gone is left out; a reaction is not a note.)
    expect(NOTES.map(n => [n.id, n.from, n.phase, n.type])).toEqual([
      ['j1', 'jot', 'project', 'review'], ['m1', 'mark', 'draft', 'review'], ['f6', 'flag', 'draft', 'simplify'], ['f4', 'flag', 'project', 'review'],
      ['f3', 'flag', 'outline', 'add'], ['f2', 'flag', 'plot', 'change'], ['f1', 'flag', 'draft', 'expand'],
    ])
  })

  it('say where each is, and what opens it', () => {
    const by = new Map(NOTES.map(n => [n.id, n]))
    expect(by.get('f1')).toMatchObject({ where: 'Chapter 2, scene 1: The door', quote: 'door', message: 'More of it.', outlineId: 's1', words: { chapterId: 'c2', momentId: 'f1', start: 4, end: 8 } })
    expect(by.get('f2')).toMatchObject({ where: 'The rope is cut', plotId: 'p1', outlineId: null, words: null })
    expect(by.get('f3')).toMatchObject({ where: 'Chapter 1: The ferry', outlineId: 'c1', resolved: true })
    expect(by.get('f4')).toMatchObject({ where: 'The whole project', title: 'The ferry', became: 'A task in the plan' })
    // Words that are gone: said so, and nothing to open.
    expect(by.get('f6')).toMatchObject({ where: 'Chapter 1: The ferry: its words are gone', stale: true, words: null })
    // A jotting of one line: the line is its message.
    expect(by.get('j1')).toMatchObject({ message: 'check the tax per bushel', title: '' })
  })
})

describe('narrowing the notes', () => {
  it('shows the open ones, or the resolved ones', () => {
    expect(ids(filterNotes(NOTES, NO_FILTER, facts))).toEqual(['j1', 'm1', 'f6', 'f4', 'f2', 'f1'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, resolved: true }, facts))).toEqual(['f3'])
  })

  it('by phase and by flag type, several of each', () => {
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, phases: ['draft'] }, facts))).toEqual(['m1', 'f6', 'f1'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, phases: ['plot', 'project'] }, facts))).toEqual(['j1', 'f4', 'f2'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, types: ['expand', 'change'] }, facts))).toEqual(['f2', 'f1'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, phases: ['draft'], types: ['review'] }, facts))).toEqual(['m1'])
  })

  it('by what the Outline has chosen: a chapter, or from inside one its chapter', () => {
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, where: 'here' }, { ...facts, pickedId: 'c2' }))).toEqual(['m1', 'f1'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, where: 'here' }, { ...facts, pickedId: 's1' }))).toEqual(['m1', 'f1'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, where: 'here' }, { ...facts, pickedId: 'b1' }))).toEqual(['m1', 'f6', 'f1'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, where: 'here' }, facts))).toEqual([])
  })

  it('by a plotline: the notes on it and on its plotpoints, and those in the chapters where it matters', () => {
    // The vault job: its plotpoint's note, and the notes in chapter 2 (it is switched off in chapter 1).
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, where: 'plot:heist' }, facts))).toEqual(['m1', 'f2', 'f1'])
    expect(ids(filterNotes(NOTES, { ...NO_FILTER, where: 'plot:mara' }, facts))).toEqual(['m1', 'f1'])
  })
})

describe('a pass', () => {
  const pass: RevisionPass = { id: 'p', name: 'Voice', start: '2026-12-26', end: null, kinds: ['change', 'simplify'], goals: [], phases: ['draft'], plotIds: ['mara'], doneIds: [] }

  it('is a named filter: read as one, and written back from one', () => {
    expect(filterOfPass(pass)).toEqual({ phases: ['draft'], types: ['change', 'simplify'], where: 'plot:mara', resolved: false })
    expect(passOfFilter(filterOfPass(pass))).toEqual({ phases: ['draft'], kinds: ['change', 'simplify'], plotIds: ['mara'] })
    // What the Outline has chosen is not a pass's to keep.
    expect(passOfFilter({ ...NO_FILTER, where: 'here' })).toEqual({ phases: [], kinds: [], plotIds: [] })
    expect(filterOfPass({ id: 'old', name: '', start: '2026-01-01', end: null, kinds: [], goals: [] })).toEqual(NO_FILTER)
  })

  it('goes through the lowest level in use under each chapter, in the book\u2019s order, loose scenes left out', () => {
    expect(passUnits(ix).map(u => [u.node.id, u.chapter?.id])).toEqual([['c1', 'c1'], ['s1', 'c2'], ['s2', 'c2']])
    // With a plotline: only where it matters.
    expect(passUnits(ix, ['mara']).map(u => u.node.id)).toEqual(['s1', 's2'])
    expect(passUnits(ix, ['heist']).map(u => u.node.id)).toEqual(['s1', 's2'])
    expect(passUnits(ix, ['nobody'])).toEqual([])
  })
})
