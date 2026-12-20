import { describe, expect, it } from 'vitest'
import type { OutlineNode } from '../../../../api/types'
import { outlineNode, plotNode } from '../plotTestWorkspace'
import { chapterOf, chaptersOf, fieldsOf, momentsOf, noteParagraph, noteParts, placesOf } from './noteConversion'

const OUTLINE: OutlineNode[] = [
  outlineNode('s', 'series', null, { title: 'Saga' }),
  outlineNode('b1', 'book', 's', { title: 'The Lantern Road' }),
  outlineNode('a1', 'arc', 'b1', { title: 'Crossing' }),
  outlineNode('c1', 'chapter', 'a1', { title: 'The Courier' }),
  outlineNode('fd', 'moment', 'c1', { freeDraft: true, title: '' }),
  outlineNode('sc1', 'scene', 'c1', { title: '', location: 'The landing', order: 1 }),
  outlineNode('m1', 'moment', 'sc1', { title: "The ferryman's price" }),
  outlineNode('c2', 'chapter', 'b1', { title: '', order: 1 }),
  outlineNode('b2', 'book', null, { title: 'Salt', order: 1 }),
  outlineNode('c3', 'chapter', 'b2', { title: 'Tide' }),
]
const PLOT = [
  plotNode('cat', 'category', null, { title: 'Characters', customFieldDefs: [{ id: 'f-choice', name: 'Role', kind: 'dropdown', options: [] }] }),
  plotNode('line', 'plotline', 'cat', { title: 'Mara Quell', customFieldDefs: [{ id: 'f1', name: 'Her mother', kind: 'points' }] }),
]

describe('what a note says', () => {
  it('is its title and the rest, or the first line of its text when it has no title', () => {
    expect(noteParts({ title: ' The ferryman ', body: 'He says it first.' })).toEqual({ title: 'The ferryman', rest: 'He says it first.' })
    expect(noteParts({ title: '', body: 'The ferryman knows.\nHe says it first.\nUse it?' })).toEqual({ title: 'The ferryman knows.', rest: 'He says it first.\nUse it?' })
  })

  it('makes one paragraph of it', () => {
    expect(noteParagraph({ title: 'The ferryman knows.', body: 'He says it first.\nUse it?' })).toBe('The ferryman knows. He says it first. Use it?')
    expect(noteParagraph({ title: '', body: '  ' })).toBe('')
  })

})

describe('the places in a project', () => {
  it('are named by their paths, from the book, with the title last', () => {
    const p = placesOf(OUTLINE)
    expect(p.get('s')?.label).toBe('Series 1 · Saga')
    expect(p.get('b1')?.label).toBe('Book 1 · The Lantern Road')
    expect(p.get('c1')?.label).toBe('Book 1 · Arc 1 · Chapter 1 · The Courier')
    expect(p.get('sc1')?.label).toBe('Book 1 · Arc 1 · Chapter 1 · Scene 1 · The landing')
    expect(p.get('m1')?.label).toBe("Book 1 · Arc 1 · Chapter 1 · Scene 1 · Moment 1 · The ferryman's price")
    expect(p.get('c2')?.label).toBe('Book 1 · Chapter 2')
    expect(p.get('c3')?.label).toBe('Book 2 · Chapter 1 · Tide')
  })

  it('lists the moments and the chapters, and finds a moment’s chapter', () => {
    expect(momentsOf(OUTLINE).map(m => m.id)).toEqual(['fd', 'm1'])
    expect(momentsOf(OUTLINE)[0].label).toBe('Book 1 · Arc 1 · Chapter 1 · Free draft')
    expect(chaptersOf(OUTLINE).map(c => c.id)).toEqual(['c1', 'c2', 'c3'])
    expect(chapterOf(OUTLINE, 'm1')).toBe('c1')
    expect(chapterOf(OUTLINE, 'b1')).toBeNull()
  })

  it('lists the plot fields that take plotpoints, by their paths (not a choice field)', () => {
    expect(fieldsOf(PLOT)).toEqual([{ holderId: 'line', fieldId: 'f1', label: 'Characters · Mara Quell · Her mother' }])
  })
})

