import { describe, expect, it } from 'vitest'
import { named, recognise, recogniser, toAssign } from './recognise'

const ENTRIES = [
  { id: 'mara', title: 'Mara', keywords: ['the clerk', 'Mara Venn'] },
  { id: 'factor', title: 'The Factor', keywords: ['Oswin'] },
  { id: 'road', title: 'Salt Road', keywords: ['causeway'] },
  { id: 'salt', title: 'salt' },
]
const words = (text: string, found: ReturnType<typeof recognise>) => found.map(f => `${f.id}:${text.slice(f.start, f.end)}${f.assigned ? '' : '?'}`)

describe('the plot’s entries recognised in a text', () => {
  it('finds a title in any text, and marks it where it is not assigned', () => {
    const text = 'Mara waited for the Factor.'
    expect(recognise(text, ENTRIES, new Set(['mara']))).toEqual([
      { id: 'mara', start: 0, end: 4, how: 'title', assigned: true },
      { id: 'factor', start: 16, end: 26, how: 'title', assigned: false },
    ])
  })

  it('checks the other keywords only where the plotline is assigned', () => {
    const text = 'Oswin crossed the causeway to find the clerk.'
    expect(words(text, recognise(text, ENTRIES, new Set()))).toEqual([])
    expect(words(text, recognise(text, ENTRIES, new Set(['mara', 'factor', 'road'])))).toEqual(['factor:Oswin', 'road:causeway', 'mara:the clerk'])
    expect(recognise(text, ENTRIES, new Set(['factor']))[0]).toMatchObject({ how: 'keyword', assigned: true })
  })

  it('finds whole words only, whatever their capitals', () => {
    const text = 'Tamara ate a maraschino; THE FACTOR did not. The factor’s coat, Mara’s slate.'
    expect(words(text, recognise(text, ENTRIES, new Set(['factor', 'mara'])))).toEqual(['factor:THE FACTOR', 'factor:The factor', 'mara:Mara'])
  })

  it('wants the capital of a one-word name', () => {
    const entries = [{ id: 'will', title: 'Will' }, { id: 'hope', title: 'Hope' }, { id: 'tide', title: 'tide' }]
    const text = 'Will she? She will, and hope with it. HOPE said so at the Tide.'
    expect(words(text, recognise(text, entries, new Set(['will', 'hope', 'tide'])))).toEqual(['will:Will', 'hope:HOPE', 'tide:Tide'])
  })

  it('lets the first win where two overlap, and the longer of two that start together', () => {
    const text = 'Along the Salt Road, salt in the air. Mara Venn knew it.'
    expect(words(text, recognise(text, ENTRIES, new Set(['mara', 'road', 'salt'])))).toEqual(['road:Salt Road', 'salt:salt', 'mara:Mara Venn'])
  })

  it('reads a curly apostrophe as a straight one, and keeps its places after a letter that grows in lower case', () => {
    const entries = [{ id: 'ob', title: "O'Brien" }, { id: 'mara', title: 'Mara' }]
    const text = 'İstanbul, where O’Brien met Mara.'
    const found = recognise(text, entries, new Set(['ob', 'mara']))
    expect(found.map(f => text.slice(f.start, f.end))).toEqual(['O’Brien', 'Mara'])
  })

  it('skips a title too short to mean anything, and says a term once', () => {
    const entries = [{ id: 'x', title: 'X' }, { id: 'mara', title: 'Mara', keywords: ['mara', ' Mara '] }]
    expect(words('X met Mara.', recognise('X met Mara.', entries, new Set(['x', 'mara'])))).toEqual(['mara:Mara'])
  })

  it('says who is named, and whom to offer to assign', () => {
    const read = recogniser(ENTRIES, new Set(['mara']))
    const found = read('The Factor, then Mara, then the Factor again on the Salt Road.')
    expect(named(found)).toEqual(['factor', 'mara', 'road'])
    expect(toAssign(found)).toEqual(['factor', 'road'])
    expect(read('Nobody here.')).toEqual([])
  })
})
