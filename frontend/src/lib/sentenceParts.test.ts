import { describe, expect, it } from 'vitest'
import type { Dictionary } from '../api/dictionaryApi'
import { choicesAt, clausesOf, nextChoice, phrasesOf, sentenceParts, wordsOf } from './sentenceParts'

// A sentence's words, phrases and clauses by the dictionary, and the word → phrase → clause → sentence cycle of a click (the four consoles, R7).

const W: Record<string, string[]> = {
  she: ['pronoun'], ran: ['verb'], because: ['subConj'], the: ['article'], frost: ['noun'], came: ['verb'], early: ['adverb', 'adjective'],
  and: ['coordConj'], hid: ['verb'], behind: ['preposition', 'adverb'], cider: ['adjective'], press: ['noun', 'verb'], old: ['adjective'],
  keeper: ['noun'], had: ['helpingVerb', 'verb'], gone: ['verb'], very: ['adverb'], slowly: ['adverb'], "isn't": ['helpingVerb'],
}
const DICT: Dictionary = {
  schemaVersion: 1, updatedAt: null, words: W,
  parts: [
    { id: 'noun', name: 'noun' }, { id: 'pronoun', name: 'pronoun' }, { id: 'verb', name: 'verb' }, { id: 'helpingVerb', name: 'helping verb' },
    { id: 'adjective', name: 'adjective' }, { id: 'adverb', name: 'adverb' }, { id: 'article', name: 'article' }, { id: 'determiner', name: 'determiner' },
    { id: 'preposition', name: 'preposition' }, { id: 'coordConj', name: 'coordinating conjunction' }, { id: 'subConj', name: 'subordinating conjunction' },
  ],
  phrases: [
    { id: 'prepositional', name: 'Prepositional phrase', position: 'any', slots: [
      { parts: ['preposition'], repeat: 'one' }, { parts: ['article', 'determiner'], repeat: 'optional' }, { parts: ['adjective'], repeat: 'many' }, { parts: ['noun', 'pronoun'], repeat: 'one' },
    ] },
    { id: 'verb', name: 'Verb phrase', position: 'any', slots: [{ parts: ['helpingVerb'], repeat: 'many' }, { parts: ['verb'], repeat: 'one' }, { parts: ['adverb'], repeat: 'optional' }] },
    { id: 'subject', name: 'Subject phrase', position: 'beforeVerb', slots: [{ parts: ['article', 'determiner'], repeat: 'optional' }, { parts: ['adjective'], repeat: 'many' }, { parts: ['noun', 'pronoun'], repeat: 'one' }] },
    { id: 'object', name: 'Object phrase', position: 'afterVerb', slots: [{ parts: ['article', 'determiner'], repeat: 'optional' }, { parts: ['adjective'], repeat: 'many' }, { parts: ['noun', 'pronoun'], repeat: 'one' }] },
  ],
  clauses: { punctuation: [',', ';', '—'], conjunctions: ['and', 'because', 'which'] },
}
const SENTENCE = 'She ran, because the frost came early, and hid behind the cider press.'
const text = (s: { start: number; end: number }) => SENTENCE.slice(s.start, s.end)

describe('the words', () => {
  it('are runs of letters with inner apostrophes and hyphens, each with its parts (none when the dictionary has not got it)', () => {
    const words = wordsOf('It isn’t a well-kept orchard.', DICT)
    expect(words.map(w => w.text)).toEqual(['It', 'isn’t', 'a', 'well-kept', 'orchard'])
    expect(words[1].parts).toEqual(['helpingVerb'])
    expect(words[4].parts).toEqual([])
  })
})

describe('the clauses', () => {
  it('cut at the clause marks and before a clause word, which opens the clause it is in', () => {
    const { words } = sentenceParts(SENTENCE, DICT)
    expect(clausesOf(SENTENCE, words, DICT.clauses).map(text)).toEqual(['She ran', 'because the frost came early', 'and hid behind the cider press'])
  })

  it('leave a sentence that begins with a clause word whole, and are one clause without rules', () => {
    const s = 'Because the frost came, she ran.'
    const words = wordsOf(s, DICT)
    expect(clausesOf(s, words, DICT.clauses).map(c => s.slice(c.start, c.end))).toEqual(['Because the frost came', 'she ran'])
    expect(clausesOf(s, words, null)).toHaveLength(1)
  })
})

describe('the phrases', () => {
  it('find each type in its clause, a subject before the verb and an object after it', () => {
    const { phrases } = sentenceParts(SENTENCE, DICT)
    const found = phrases.map(p => `${p.typeId}: ${text(p)}`)
    expect(found).toContain('subject: the frost')
    expect(found).toContain('verb: came early')
    expect(found).toContain('prepositional: behind the cider press')
    expect(found).toContain('object: the cider press')
    expect(found).not.toContain('object: the frost') // "the frost" is before its clause's verb
  })

  it('take as many words as a * slot can while the rest still fits, and none past the clause', () => {
    const s = 'Behind the old cider press, had gone very slowly.'
    const words = wordsOf(s, DICT)
    const clauses = clausesOf(s, words, DICT.clauses)
    const found = phrasesOf(words, clauses, DICT.phrases).map(p => `${p.typeId}: ${s.slice(p.start, p.end)}`)
    expect(found).toContain('prepositional: Behind the old cider press')
    expect(found).toContain('verb: had gone very')
  })

  it('are none without a dictionary', () => {
    expect(sentenceParts(SENTENCE, null).phrases).toEqual([])
  })
})

describe('a click on a word', () => {
  it('chooses the word, then its smallest phrase, then its clause, then the sentence, and round again', () => {
    const at = SENTENCE.indexOf('frost') + 2
    expect(choicesAt(SENTENCE, at, DICT).map(c => `${c.level}: ${text(c)}`)).toEqual([
      'word: frost', 'phrase: the frost', 'clause: because the frost came early', 'sentence: She ran, because the frost came early, and hid behind the cider press.',
    ])
    let c = nextChoice(SENTENCE, at, null, DICT)
    expect(c.label).toBe('Word (noun)')
    c = nextChoice(SENTENCE, at, c, DICT)
    expect(c.label).toBe('Subject phrase')
    c = nextChoice(SENTENCE, at, c, DICT)
    c = nextChoice(SENTENCE, at, c, DICT)
    expect(c.level).toBe('sentence')
    expect(nextChoice(SENTENCE, at, c, DICT).level).toBe('word')
  })

  it('skips a level that is no bigger than the one before: a word in no phrase, a one-word clause', () => {
    const s = 'Gulls, and frost.'
    const levels = choicesAt(s, s.indexOf('Gulls') + 1, DICT).map(c => c.level)
    expect(levels).toEqual(['word', 'sentence'])
  })

  it('starts again at the word when another word is clicked', () => {
    const first = nextChoice(SENTENCE, SENTENCE.indexOf('frost'), null, DICT)
    const phrase = nextChoice(SENTENCE, SENTENCE.indexOf('frost'), first, DICT)
    const other = nextChoice(SENTENCE, SENTENCE.indexOf('press') + 1, phrase, DICT)
    expect(other).toMatchObject({ level: 'word', label: 'Word (noun, verb)' })
    expect(text(other)).toBe('press')
  })

  it('chooses the sentence between words', () => {
    expect(choicesAt(SENTENCE, SENTENCE.indexOf(',') + 1, DICT).map(c => c.level)).toEqual(['sentence'])
  })
})
