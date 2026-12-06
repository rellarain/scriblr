import { describe, expect, it } from 'vitest'
import { bestCredit, keywordsUsed, noCreditMatch } from './answers'
import { parseMarkup, type QuestionBlock } from './parse'
import { questionKind, scoreQuestion, scoreQuiz } from './score'

// Partial credit, keyword checks and free writing (LUI L3): how the `!` lines of a text field are read and scored.

const question = (text: string) => parseMarkup(text).blocks.find((b): b is QuestionBlock => b.kind === 'question')!
const text = (t: string) => ({ kind: 'text' as const, text: t })

describe('accepted answers with their credit and rationale', () => {
  it('reads a share at the end of an accepted answer, and what !! under it says', () => {
    const q = question('???? A need is what the character must ____ to change.\n? Type a word\n! face\n! learn {50%}\n!! Learning is half of facing.\n! know {0%}')
    expect(q.accepted.map(a => [a.text, a.credit])).toEqual([['face', 1], ['learn', 0.5], ['know', 0]])
    expect(q.answers).toEqual(['face', 'learn', 'know'])
    expect(q.accepted[1].why).toHaveLength(1)
    expect(questionKind(q)).toBe('fill')
  })

  it('reads {0%} as an answer that earns nothing (a declined dispute, LUI L7), found only when nothing else earns', () => {
    const accepted = [{ text: 'face', credit: 1 }, { text: 'overcome', credit: 0 }]
    expect(bestCredit('overcome', accepted)).toEqual({ credit: 0, match: -1 })
    expect(noCreditMatch('Ovecrome', accepted)).toBe(1)
    expect(noCreditMatch('face', accepted)).toBe(-1)
    expect(noCreditMatch('get', accepted)).toBe(-1)
  })

  it('earns the most of the accepted answers a typed answer matches, typos allowed as before', () => {
    const accepted = [{ text: 'the whale', credit: 1 }, { text: 'revenge', credit: 0.5 }]
    expect(bestCredit('Revenge!', accepted)).toEqual({ credit: 0.5, match: 1 })
    expect(bestCredit('the whael', accepted)).toEqual({ credit: 1, match: 0 })
    expect(bestCredit('a boat', accepted)).toEqual({ credit: 0, match: -1 })
    expect(bestCredit('  ', accepted).credit).toBe(0)
    const q = question('???? The object of the want?\n! the whale\n! revenge {50%}')
    expect(questionKind(q)).toBe('short')
    expect(scoreQuestion(q, text('revenge'))).toBe(0.5)
  })
})

describe('keyword checks', () => {
  it('reads the terms of a ! + line, and !! under it as what it looks for', () => {
    const q = question('???? How does a want become dangerous?\n! + want, cost\n!! It should name the want and what it costs.')
    expect(q.keywords).toEqual(['want', 'cost'])
    expect(q.keywordsWhy).toHaveLength(1)
    expect(q.accepted).toEqual([])
    expect(questionKind(q)).toBe('keywords')
  })

  it('counts a term a word starts with, and earns the share of the terms used', () => {
    expect(keywordsUsed('When the WANT starts to cost them.', ['want', 'cost', 'stakes'])).toEqual({ found: ['want', 'cost'], missing: ['stakes'] })
    expect(keywordsUsed('It costs her everything', ['cost']).found).toEqual(['cost'])
    expect(keywordsUsed('unwanted', ['want']).found).toEqual([])
    const q = question('???? Why?\n! + want, cost')
    expect(scoreQuestion(q, text('the want, its costs'))).toBe(1)
    expect(scoreQuestion(q, text('the want'))).toBe(0.5)
    expect(scoreQuestion(q, text(''))).toBe(0)
  })
})

describe('free writing', () => {
  it('is a text field with no accepted answer and no keywords: no score, and not counted in a check’s score', () => {
    const q = question('???? Write the moment your hero’s want and need meet.\n? A few lines')
    expect(questionKind(q)).toBe('free')
    expect(scoreQuestion(q, text('They meet at the door.'))).toBeNull()
    expect(scoreQuiz([1, null, 0])).toBe(50)
    expect(scoreQuiz([null, null])).toBe(100)
    expect(scoreQuiz([])).toBe(0)
  })
})
