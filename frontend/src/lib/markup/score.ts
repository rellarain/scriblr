import { bestCredit, keywordsUsed } from './answers'
import type { QuestionBlock } from './parse'

// How a question was answered, and what it earns (0 to 1): multiple choice is right or wrong; a checkbox question earns a share, the right
// boxes ticked less the wrong ones, over how many are right (never below 0); a text field the most its accepted answers give (full or
// partial credit); a keyword check the share of its terms used. Free writing (a text field with no accepted answer and no keywords) earns
// nothing and loses nothing: its credit is null.

export type QuestionKind = 'choice' | 'checkbox' | 'fill' | 'short' | 'keywords' | 'free'

// What a question asks for: a choice, check boxes, a word filled in (the prompt has a ___ gap), a short answer, a longer answer checked for
// keywords, or free writing. Null for a question with no options and no field yet.
export function questionKind(q: QuestionBlock): QuestionKind | null {
  if (q.type === 'choice' || q.type === 'checkbox') return q.type
  if (q.type !== 'text') return null
  if (q.keywords.length > 0) return 'keywords'
  if (q.accepted.length === 0) return 'free'
  return q.prompt.some(p => p.t === 'text' && /_{3,}/.test(p.text)) ? 'fill' : 'short'
}

export const KIND_LABEL: Record<QuestionKind, string> = { choice: 'Choice', checkbox: 'Check boxes', fill: 'Fill in', short: 'Short answer', keywords: 'Longer answer', free: 'Free writing' }

export type Response =
  | { kind: 'choice'; picked: number | null }
  | { kind: 'checkbox'; ticked: number[] }
  | { kind: 'text'; text: string }

export function emptyResponse(q: QuestionBlock): Response {
  return q.type === 'checkbox' ? { kind: 'checkbox', ticked: [] } : q.type === 'text' ? { kind: 'text', text: '' } : { kind: 'choice', picked: null }
}

// Whether anything has been chosen or typed.
export function answered(r: Response): boolean {
  return r.kind === 'choice' ? r.picked !== null : r.kind === 'checkbox' ? r.ticked.length > 0 : r.text.trim() !== ''
}

export function scoreQuestion(q: QuestionBlock, r: Response): number | null {
  if (q.type === 'text') {
    const text = r.kind === 'text' ? r.text : ''
    if (q.keywords.length > 0) return text.trim() === '' ? 0 : keywordsUsed(text, q.keywords).found.length / q.keywords.length
    if (q.accepted.length === 0) return null
    return bestCredit(text, q.accepted).credit
  }
  if (q.type === 'choice') return r.kind === 'choice' && r.picked !== null && q.options[r.picked]?.correct ? 1 : 0
  if (q.type === 'checkbox') {
    if (r.kind !== 'checkbox') return 0
    const right = q.options.filter(o => o.correct).length
    if (right === 0) return 0
    const ticked = new Set(r.ticked)
    const good = q.options.filter((o, k) => o.correct && ticked.has(k)).length
    const bad = q.options.filter((o, k) => !o.correct && ticked.has(k)).length
    return Math.max(0, (good - bad) / right)
  }
  return 0
}

// A quiz's score, 0 to 100: the mean of its scored questions' shares (free writing does not count; a check of free writing alone scores 100).
export function scoreQuiz(shares: Array<number | null>): number {
  const scored = shares.filter((s): s is number => s !== null)
  if (shares.length === 0) return 0
  if (scored.length === 0) return 100
  return (scored.reduce((a, b) => a + b, 0) / scored.length) * 100
}
