import type { OutlineNode } from '../api/types'

// A book's word goal over its chapters (the Writer as a bookcase; the backend's word_goals.py has the same rules). A chapter has its own goal or an
// estimate: the book's goal less the goals typed on chapters, shared among the chapters without one, counting the larger of the book's chapter goal and
// the chapters it has. When every chapter (and every planned one) has its own, the book's goal is locked and is their sum.

type Goaled = Pick<OutlineNode, 'id' | 'wordCountGoal'>

export interface WordGoals {
  // The words the book is to have (0 = no goal), and whether that is its chapters' sum.
  total: number
  locked: boolean
  // What a chapter without a goal of its own is expected to have (null: there is nothing to share, or nobody to share it with), and how many there are.
  estimate: number | null
  open: number
  // The chapters' own goals already take the book's whole goal, with chapters still without one.
  spent: boolean
}

export function wordGoals(book: Pick<OutlineNode, 'wordCountGoal' | 'chapterCountTarget'>, chapters: Goaled[]): WordGoals {
  const typed = chapters.filter(c => c.wordCountGoal)
  const sum = typed.reduce((a, c) => a + (c.wordCountGoal ?? 0), 0)
  const open = Math.max(book.chapterCountTarget ?? 0, chapters.length) - typed.length
  if (typed.length > 0 && open === 0) return { total: sum, locked: true, estimate: null, open: 0, spent: false }
  const goal = book.wordCountGoal ?? 0
  const left = goal - sum
  return { total: goal, locked: false, estimate: goal > 0 && open > 0 ? Math.max(0, Math.round(left / open)) : null, open, spent: goal > 0 && open > 0 && left <= 0 }
}

// The words a chapter is to have: its own goal, else the estimate (0 = none).
export const chapterGoal = (chapter: Goaled, goals: WordGoals): number => chapter.wordCountGoal || goals.estimate || 0
// An arc's: the sum of its chapters'.
export const arcGoal = (chapters: Goaled[], goals: WordGoals): number => chapters.reduce((a, c) => a + chapterGoal(c, goals), 0)
