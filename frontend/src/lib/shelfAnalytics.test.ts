import { describe, expect, it } from 'vitest'
import type { OutlineNode, PlotNode } from '../api/types'
import { emptyDay, type DayTotals } from './facets'
import { addDays } from './projection'
import {
  balance, bookForecast, bookProgress, booksWithChapters, forecastPhrase, longDate, paceFacts, placedInChapters, plotlinesOf, quietLongest, scopeChapters,
  threadsPerChapter,
} from './shelfAnalytics'

const o = (id: string, kind: OutlineNode['kind'], parentId: string | null, order = 0, over: Partial<OutlineNode> = {}): OutlineNode =>
  ({ id, kind, parentId, order, title: id, synopsis: '', draftRef: null, chapterCountTarget: null, wordCountGoal: null, ...over } as OutlineNode)
const p = (id: string, kind: PlotNode['kind'], parentId: string | null, over: Partial<PlotNode> = {}): PlotNode =>
  ({ id, kind, parentId, order: 0, title: id, body: '', sourceFieldId: null, customFieldDefs: [], customFieldValues: {}, keywords: [], flag: null, ...over } as PlotNode)
const at = (pointId: string, targetId: string) => ({ id: `${pointId}-${targetId}`, targetId, paragraphIndex: null, awareness: null })

// Two books: Frost with chapters f1-f4 (f1 and f2 with moments), Thaw with t1.
const outline: OutlineNode[] = [
  o('frost', 'book', null, 0, { title: 'Frost', wordCountGoal: 1000, chapterCountTarget: 5 }),
  o('f1', 'chapter', 'frost', 0), o('f1s', 'scene', 'f1'), o('f1m', 'moment', 'f1s'),
  o('f2', 'chapter', 'frost', 1), o('f2m', 'moment', 'f2'),
  o('f3', 'chapter', 'frost', 2), o('f4', 'chapter', 'frost', 3),
  o('thaw', 'book', null, 1, { title: '' }), o('t1', 'chapter', 'thaw', 0),
]
// Romance > Wren (points in f1, f4) and Hollis (point in f2, one unplaced); Conflict > Debt (nothing placed); a value on the category placed in f2.
const plot: PlotNode[] = [
  p('romance', 'category', null, { title: 'Romance' }), p('conflict', 'category', null, { title: 'Conflict' }),
  p('wren', 'plotline', 'romance', { title: 'Wren' }), p('hollis', 'plotline', 'romance', { title: 'Hollis' }), p('debt', 'plotline', 'conflict', { title: 'Debt' }),
  p('w1', 'plotpoint', 'wren', { placements: [at('w1', 'f1m')] }), p('w2', 'plotpoint', 'wren', { placements: [at('w2', 'f4')] }),
  p('h1', 'plotpoint', 'hollis', { placements: [at('h1', 'f2m')] }), p('h2', 'plotpoint', 'hollis'),
  p('v1', 'plotpoint', 'romance', { placements: [at('v1', 'f2'), at('v1', 'gone')] }),
]

describe('the Shelf level\'s Analytics: the outline and the plot read (SL2)', () => {
  it('lists the books with their chapters in order, and numbers the scope\'s chapters across the books', () => {
    const books = booksWithChapters(outline)
    expect(books.map(b => [b.title, b.chapters.map(c => c.id)])).toEqual([['Frost', ['f1', 'f2', 'f3', 'f4']], ['Book 2', ['t1']]])
    expect(scopeChapters(books, null).map(c => [c.id, c.n])).toEqual([['f1', 1], ['f2', 2], ['f3', 3], ['f4', 4], ['t1', 5]])
    expect(scopeChapters(books, 'thaw').map(c => [c.id, c.n])).toEqual([['t1', 1]])
  })

  it('puts each placement in its chapter, with its plotline, and leaves out the ones on nodes that are gone', () => {
    expect(placedInChapters(outline, plot)).toEqual([
      { pointId: 'w1', plotlineId: 'wren', chapterId: 'f1' }, { pointId: 'w2', plotlineId: 'wren', chapterId: 'f4' },
      { pointId: 'h1', plotlineId: 'hollis', chapterId: 'f2' }, { pointId: 'v1', plotlineId: null, chapterId: 'f2' },
    ])
    expect(plotlinesOf(plot)).toEqual([{ id: 'wren', title: 'Wren', group: 'Romance' }, { id: 'hollis', title: 'Hollis', group: 'Romance' }, { id: 'debt', title: 'Debt', group: 'Conflict' }])
  })
})

describe('Progress', () => {
  const books = booksWithChapters(outline)
  const placed = placedInChapters(outline, plot)

  it('reads a book\'s words against its goal, its outline filled, its plotlines, their plotpoints placed and its chapters revised', () => {
    const frost = bookProgress(books[0], outline, plot, placed, 820, new Set(['f1']))
    expect(frost.wordsShare).toBeCloseTo(0.82)
    expect(frost.outline).toBeCloseTo(2 / 5) // two chapters with moments, of the chapter target (5, more than the 4 chapters)
    expect(frost.plotlines).toBeCloseTo(2 / 3) // Wren and Hollis, of three plotlines
    expect(frost.placed).toBeCloseTo(3 / 4) // w1, w2 and h1 placed, h2 not
    expect(frost.revised).toBeCloseTo(1 / 4)
  })

  it('has nothing to say without a goal, chapters or plotlines', () => {
    const thaw = bookProgress(books[1], outline, plot, placed, 50, new Set())
    expect(thaw.wordsShare).toBeNull()
    expect(thaw.outline).toBe(0)
    expect(thaw.plotlines).toBe(0)
    expect(thaw.placed).toBeNull()
    expect(bookProgress(books[1], outline, [], [], 0, new Set()).plotlines).toBeNull()
  })
})

describe('Complexity and Balance', () => {
  const chapters = scopeChapters(booksWithChapters(outline), 'frost')
  const placed = placedInChapters(outline, plot)
  const lines = plotlinesOf(plot)

  it('counts the plotlines through each chapter', () => {
    expect(threadsPerChapter(chapters, placed)).toEqual([1, 1, 0, 1])
  })

  it('finds the plotlines quiet the longest between two of their chapters', () => {
    expect(quietLongest(chapters, placed, lines)).toEqual([{ plotline: lines[0], chapters: 2, from: 2, to: 3 }])
    expect(quietLongest(chapters, placed, lines, 3, 3)).toEqual([])
  })

  it('gives each plotline its share of each chapter\'s plotpoints, in the order they first come', () => {
    const rows = balance(chapters, placed, lines)
    expect(rows.map(r => r.plotline.id)).toEqual(['wren', 'hollis'])
    expect(rows[0].shares).toEqual([1, 0, 0, 1])
    expect(rows[1].shares).toEqual([0, 0.5, 0, 0]) // the category's value shares chapter 2
  })
})

describe('Pace', () => {
  const today = '2026-12-06'
  const day = (draft: number): DayTotals => ({ ...emptyDay(), draft })

  it('reads the words of each week, the oldest first, the words a sitting and the sittings a week', () => {
    const daily: Record<string, DayTotals> = { [today]: day(600), [addDays(today, -3)]: day(400), [addDays(today, -8)]: day(1000), [addDays(today, -60)]: day(9000) }
    const sittings = { [today]: 2, [addDays(today, -3)]: 1, [addDays(today, -8)]: 1, [addDays(today, -60)]: 3 }
    const f = paceFacts(daily, sittings, today)
    expect(f.weekly).toEqual([0, 0, 0, 0, 0, 0, 1000, 1000])
    expect(f.perWeek).toBe(250)
    expect(f.perSitting).toBe(500) // 2,000 words in four sittings over the last four weeks
    expect(f.sittingsPerWeek).toBe(1)
    expect(f.pace).not.toBeNull()
  })

  it('has no sittings to read from an older backend', () => {
    const f = paceFacts({}, undefined, today)
    expect(f.perSitting).toBeNull()
    expect(f.sittingsPerWeek).toBeNull()
    expect(f.pace).toBeNull()
  })

  it('says when a book would be done, at the usual pace or against its date', () => {
    const pace = { slower: 1600, faster: 2100 }
    const book = o('b', 'book', null, 0, { wordCountGoal: 50000 })
    expect(forecastPhrase(bookForecast(book, 50000, pace, today))).toBe('its word goal is met')
    expect(forecastPhrase(bookForecast(o('b', 'book', null), 0, pace, today))).toMatch(/^no word goal yet/)
    expect(forecastPhrase(bookForecast(book, 40000, null, today))).toBe('10,000 words to go; two weeks of writing show your pace')
    expect(forecastPhrase(bookForecast(book, 40000, pace, today))).toBe('done between early January and mid-January 2027 at your usual pace (1,600 to 2,100 words a week)')
    const dated = { ...book, goalsDated: true, dueDate: '2027-01-03' }
    expect(forecastPhrase(bookForecast(dated, 46000, pace, today))).toBe('its deadline, 3 January 2027, is within reach at 1,000 words a week')
    expect(forecastPhrase(bookForecast(dated, 30000, pace, today))).toBe('its deadline, 3 January 2027, needs 5,000 words a week, more than your usual')
    expect(longDate('2027-09-01')).toBe('1 September 2027')
  })
})
