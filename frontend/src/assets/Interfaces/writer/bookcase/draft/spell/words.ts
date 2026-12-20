// The words of a text to be spelled, and the words that are right because the writer made them up: every plotline's title is in the dictionary while there is
// such a plotline, with the words the writer added.

export interface SpelledWord { word: string; start: number; end: number }
const WORD = /[\p{L}\p{M}]+(?:['\u2019][\p{L}\p{M}]+)*/gu
export function wordsOf(text: string): SpelledWord[] {
  const out: SpelledWord[] = []
  for (const m of text.matchAll(WORD)) {
    const start = m.index ?? 0, before = text[start - 1], after = text[start + m[0].length]
    // Part of something with a number in it ("3rd", "B12") is not a word to spell.
    if (m[0].length < 2 || (before && /\d/.test(before)) || (after && /\d/.test(after))) continue
    out.push({ word: m[0], start, end: start + m[0].length })
  }
  return out
}
// As the dictionary has it: a straight apostrophe.
export const plain = (word: string): string => word.replace(/\u2019/g, "'")
// Without the 's of a possessive.
const stem = (word: string): string => word.replace(/'s$/i, '')

export function ownWords(titles: string[], added: string[]): ReadonlySet<string> {
  const out = new Set<string>()
  for (const title of titles) for (const { word } of wordsOf(title)) out.add(stem(plain(word)).toLowerCase())
  for (const word of added) out.add(stem(plain(word)).toLowerCase())
  return out
}
export const isOwn = (own: ReadonlySet<string>, word: string): boolean => { const w = plain(word).toLowerCase(); return own.has(w) || own.has(stem(w)) }

// The words of a text spelled wrong, but for the one being typed (the caret at its end).
export function misspelled(text: string, wrong: ReadonlySet<string>, own: ReadonlySet<string>, caret: number | null): SpelledWord[] {
  return wordsOf(text).filter(w => w.end !== caret && wrong.has(plain(w.word)) && !isOwn(own, w.word))
}
export const wordAt = (text: string, offset: number): SpelledWord | undefined => wordsOf(text).find(w => offset >= w.start && offset <= w.end)
