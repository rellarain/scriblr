import { describe, expect, it } from 'vitest'
import { arcGoal, chapterGoal, wordGoals } from './wordGoals'

const chapters = (...goals: Array<number | null>) => goals.map((wordCountGoal, i) => ({ id: `c${i}`, wordCountGoal }))
const book = (wordCountGoal: number | null, chapterCountTarget: number | null = null) => ({ wordCountGoal, chapterCountTarget })

describe('wordGoals', () => {
  it('shares what is left of the goal among the chapters without one', () => {
    const list = chapters(1000, null, null)
    const goals = wordGoals(book(9000), list)
    expect(goals).toEqual({ total: 9000, locked: false, estimate: 4000, open: 2, spent: false })
    expect(list.map(c => chapterGoal(c, goals))).toEqual([1000, 4000, 4000])
    expect(arcGoal(list.slice(0, 2), goals)).toBe(5000)
  })

  it('counts the chapters still planned, or the ones there are when they are more', () => {
    expect(wordGoals(book(9000, 10), chapters(1000, null)).estimate).toBe(889)
    expect(wordGoals(book(9000, 2), chapters(null, null, null)).estimate).toBe(3000)
  })

  it('is the sum of the chapters once each has its own', () => {
    expect(wordGoals(book(9000, 2), chapters(1000, 5000))).toEqual({ total: 6000, locked: true, estimate: null, open: 0, spent: false })
    expect(wordGoals(book(9000, 3), chapters(1000, 5000))).toMatchObject({ total: 9000, locked: false, estimate: 3000 })
  })

  it('leaves nothing to share when the chapters take it all', () => {
    expect(wordGoals(book(5000), chapters(6000, null))).toMatchObject({ estimate: 0, spent: true })
  })

  it('has no estimate without a goal, and none for a book with no chapters', () => {
    expect(wordGoals(book(null), chapters(null))).toEqual({ total: 0, locked: false, estimate: null, open: 1, spent: false })
    expect(wordGoals(book(5000), [])).toMatchObject({ total: 5000, locked: false, estimate: null, open: 0 })
  })
})
