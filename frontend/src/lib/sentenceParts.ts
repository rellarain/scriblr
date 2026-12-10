// A sentence's words, phrases and clauses, by the dictionary (the four consoles, R7: api/dictionaryApi.ts; AUI > Configuration > Dictionary), for
// Review's click to flag: a click on a word chooses the word, the next click on it its phrase, then its clause, then the sentence (R8). Pure.
//
// - Words are runs of letters, digits, apostrophes and inner hyphens; each takes the parts of speech the dictionary gives it (none when it is not
//   there).
// - Clauses: the sentence is cut at the clause marks (the dictionary's punctuation) and before each clause word (its conjunctions) that is not the
//   first word; a clause word belongs to the clause it opens. Marks and spaces at a clause's ends are left out.
// - Phrases: in each clause, a phrase type matches a run of words whose parts fill its slots in order (a slot once, ? once or not at all, * any
//   number), the longest run from each word, and not a run inside a longer one of its type; a type held "before the verb" (a subject) or "after the verb" (an object) matches only on that side of
//   the clause's first verb (the first word whose likeliest part is a verb or a helping verb).

import type { ClauseRules, Dictionary, PhraseSlot, PhraseType } from '../api/dictionaryApi'

export interface Span { start: number; end: number }
export interface WordToken extends Span { text: string; key: string; parts: string[] }
export interface PhraseSpan extends Span { typeId: string; name: string; first: number; last: number }
export interface ClauseSpan extends Span { first: number; last: number }
export interface SentenceParts { words: WordToken[]; clauses: ClauseSpan[]; phrases: PhraseSpan[] }
export type ChoiceLevel = 'word' | 'phrase' | 'clause' | 'sentence'
export interface Choice extends Span { level: ChoiceLevel; label: string }

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu
const VERBISH = new Set(['verb', 'helpingVerb'])

const keyOf = (word: string) => word.replace(/’/g, "'").toLowerCase()

export function wordsOf(text: string, dictionary: Dictionary | null): WordToken[] {
  const out: WordToken[] = []
  for (const m of text.matchAll(WORD)) {
    const key = keyOf(m[0])
    out.push({ text: m[0], key, start: m.index!, end: m.index! + m[0].length, parts: dictionary?.words[key] ?? [] })
  }
  return out
}

// The clauses, each as the words it holds (first..last, indexes into `words`) and its span of the text.
export function clausesOf(text: string, words: WordToken[], rules: ClauseRules | null): ClauseSpan[] {
  if (words.length === 0) return []
  const marks = new Set(rules?.punctuation ?? [])
  const openers = new Set((rules?.conjunctions ?? []).map(keyOf))
  const groups: number[][] = [[]]
  words.forEach((w, i) => {
    const gap = i === 0 ? '' : text.slice(words[i - 1].end, w.start)
    const cutByMark = [...gap].some(ch => marks.has(ch)) || [...marks].some(m => m.length > 1 && gap.includes(m))
    const cutByWord = i > 0 && openers.has(w.key)
    if ((cutByMark || cutByWord) && groups[groups.length - 1].length > 0) groups.push([])
    groups[groups.length - 1].push(i)
  })
  return groups.filter(g => g.length > 0).map(g => ({ first: g[0], last: g[g.length - 1], start: words[g[0]].start, end: words[g[g.length - 1]].end }))
}

// How many words from `at` the slots take (the longest way they fit), or -1 when they do not fit.
function fit(words: WordToken[], at: number, end: number, slots: PhraseSlot[]): number {
  const fits = (w: WordToken | undefined, slot: PhraseSlot) => !!w && w.parts.some(p => slot.parts.includes(p))
  const go = (i: number, s: number): number => {
    if (s === slots.length) return i - at
    const slot = slots[s]
    if (slot.repeat === 'one') return i < end && fits(words[i], slot) ? go(i + 1, s + 1) : -1
    // ? or *: as many as can be taken, giving back one at a time until the rest fits.
    const most = slot.repeat === 'optional' ? 1 : Infinity
    let n = 0
    while (n < most && i + n < end && fits(words[i + n], slot)) n += 1
    for (; n >= 0; n -= 1) {
      const rest = go(i + n, s + 1)
      if (rest >= 0) return rest
    }
    return -1
  }
  return go(at, 0)
}

export function phrasesOf(words: WordToken[], clauses: ClauseSpan[], types: PhraseType[]): PhraseSpan[] {
  const out: PhraseSpan[] = []
  for (const clause of clauses) {
    const end = clause.last + 1
    let verb = -1
    for (let i = clause.first; i < end; i += 1) if (VERBISH.has(words[i].parts[0])) { verb = i; break }
    for (let at = clause.first; at < end; at += 1) {
      for (const type of types) {
        if (type.slots.length === 0) continue
        const n = fit(words, at, end, type.slots)
        if (n <= 0) continue
        const last = at + n - 1
        if (type.position === 'beforeVerb' && (verb < 0 || last >= verb)) continue
        if (type.position === 'afterVerb' && (verb < 0 || at <= verb)) continue
        out.push({ typeId: type.id, name: type.name, first: at, last, start: words[at].start, end: words[last].end })
      }
    }
  }
  // A match inside a longer one of the same type (the tail "frost" of "the frost") is not a phrase of its own.
  return out.filter(p => !out.some(q => q !== p && q.typeId === p.typeId && q.first <= p.first && q.last >= p.last && q.last - q.first > p.last - p.first))
}

export function sentenceParts(text: string, dictionary: Dictionary | null): SentenceParts {
  const words = wordsOf(text, dictionary)
  const clauses = clausesOf(text, words, dictionary?.clauses ?? null)
  const phrases = dictionary ? phrasesOf(words, clauses, dictionary.phrases) : []
  return { words, clauses, phrases }
}

const spanOf = (text: string): Span => {
  const start = text.length - text.trimStart().length
  return { start, end: text.trimEnd().length }
}

// What a click at `offset` chooses, level by level: the word, the smallest phrase that holds it (and more than it), its clause, the sentence. A
// level that is no bigger than the one before (a one-word clause, no phrase) is left out, so the cycle goes on to the next that exists.
export function choicesAt(text: string, offset: number, dictionary: Dictionary | null): Choice[] {
  const { words, clauses, phrases } = sentenceParts(text, dictionary)
  const sentence: Choice = { level: 'sentence', label: 'Sentence', ...spanOf(text) }
  const wi = words.findIndex(w => offset >= w.start && offset <= w.end)
  if (wi < 0) return [sentence]
  const word = words[wi]
  const out: Choice[] = [{ level: 'word', label: word.parts.length > 0 ? `Word (${partNames(word.parts, dictionary)})` : 'Word', start: word.start, end: word.end }]
  const holding = phrases.filter(p => p.first <= wi && wi <= p.last && p.last > p.first)
    .sort((a, b) => (a.last - a.first) - (b.last - b.first) || dictionaryOrder(dictionary, a.typeId) - dictionaryOrder(dictionary, b.typeId))
  if (holding[0]) out.push({ level: 'phrase', label: holding[0].name, start: holding[0].start, end: holding[0].end })
  const clause = clauses.find(c => c.first <= wi && wi <= c.last)
  if (clause) out.push({ level: 'clause', label: 'Clause', start: clause.start, end: clause.end })
  out.push(sentence)
  return out.filter((c, i) => i === 0 || (c.end - c.start) > (out[i - 1].end - out[i - 1].start))
}

// The next choice for a click at `offset`, after `current` (the cycle comes round to the word after the sentence; a click on another word starts it
// again there).
export function nextChoice(text: string, offset: number, current: Choice | null, dictionary: Dictionary | null): Choice {
  const choices = choicesAt(text, offset, dictionary)
  if (!current) return choices[0]
  const i = choices.findIndex(c => c.level === current.level && c.start === current.start && c.end === current.end)
  return i < 0 ? choices[0] : choices[(i + 1) % choices.length]
}

function dictionaryOrder(dictionary: Dictionary | null, typeId: string): number {
  const i = dictionary?.phrases.findIndex(p => p.id === typeId) ?? -1
  return i < 0 ? Infinity : i
}

export function partNames(parts: string[], dictionary: Dictionary | null): string {
  return parts.map(id => dictionary?.parts.find(p => p.id === id)?.name ?? id).join(', ')
}
