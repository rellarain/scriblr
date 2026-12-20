import { describe, expect, it } from 'vitest'
import { analyseDraft, lineHints, sentenceBars, tellRanges } from './draftAnalysis'

const names = (list: Array<{ text: string; count: number }>) => list.map(t => `${t.text} ${t.count}`)

describe('the analysis of a draft', () => {
  it('counts what is used again and again, in any form, but not the small words', () => {
    const a = analyseDraft(['The lantern swung. Two lanterns swung on the pier, and a lantern went out.', 'She swung the lantern. Her lantern\u2019s glass was cold.'])
    expect(names(a.repeats)).toEqual(['lantern 5', 'swung 3'])
  })

  it('lists phrases, the longest only', () => {
    const a = analyseDraft(['She looked back at it later. Nobody looked back at it.', 'They looked back at it, the cold door. The cold door was shut. A cold door.'])
    expect(names(a.phrases)).toContain('looked back at it 3')
    expect(a.phrases.some(p => p.text === 'back at it')).toBe(false)
    expect(names(a.phrases)).toContain('cold door 3')
  })

  it('finds adverbs and filter words, not every word in -ly', () => {
    const a = analyseDraft(['Only the family saw it. She slowly felt the ugly rope, and slowly she knew.'])
    expect(names(a.adverbs)).toEqual(['slowly 2'])
    expect(names(a.filters)).toEqual(['felt 1', 'knew 1', 'saw 1'])
  })

  it('measures sentences, speech and the reading level, without the marks of headings and breaks', () => {
    const a = analyseDraft(['# The gate\n\n\u201cOpen it,\u201d she said. Nobody moved.\n\n***\n\nIt was cold.'])
    expect(a.sentences).toEqual([2, 4, 2, 3])
    expect([a.words, a.dialogue, a.grade]).toEqual([11, 18, null])
    expect(analyseDraft(['']).words).toBe(0)
    expect(analyseDraft(['The cat sat on the mat. '.repeat(6)]).grade).toBe(1)
  })

  it('says where each thing is', () => {
    const body = 'Lanterns. The old lantern looked back at it. Look back, at it.'
    expect(tellRanges(body, 'word', 'lantern').map(r => body.slice(r.start, r.end))).toEqual(['Lanterns', 'lantern'])
    expect(tellRanges(body, 'run', 'back at it').map(r => body.slice(r.start, r.end))).toEqual(['back at it', 'back, at it'])
    expect(tellRanges(body, 'form', 'looked').map(r => r.start)).toEqual([body.indexOf('looked')])
  })
})

describe('the drawing of the sentences', () => {
  it('has a bar for each, or averages when there are many', () => {
    expect(sentenceBars([3, 9])).toEqual([3, 9])
    expect(sentenceBars(Array.from({ length: 200 }, (_, i) => (i < 100 ? 10 : 20)), 4)).toEqual([10, 10, 20, 20])
  })
})

describe('plotlines a text may belong to', () => {
  it('go by their names and keywords', () => {
    const lines = [{ id: 'a', title: 'The glass key', keywords: ['the old locksmith'] }, { id: 'b', title: 'Wenna', keywords: [] }, { id: 'c', title: 'The story', keywords: ['tide'] }]
    expect(lineHints('The old locksmith held a key of glass. Wenna\u2019s tides.', lines)).toEqual([{ id: 'a', words: ['glass', 'the old locksmith'] }, { id: 'b', words: ['Wenna'] }, { id: 'c', words: ['tide'] }])
    expect(lineHints('Nothing here.', lines)).toEqual([])
  })
})
