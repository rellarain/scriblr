import { sentenceRanges } from '../assets/Interfaces/writer/sentences'
import { SMALL_WORDS, readingGrade, wordKey } from '../assets/Interfaces/writer/styleAids'
import { countWords } from '../assets/Interfaces/writer/wordCount'

// What the Draft's analysis says about a text: words and phrases used again and again, adverbs, words that put a watcher between the reader and what happens,
// how long the sentences are, how much is spoken, and how hard it is to read. English; everything here is pure, and works out only what is asked for.

// One thing found, as it is written most often, and how many times.
export interface Tell { text: string; key: string; count: number }
export interface DraftAnalysis {
  words: number
  repeats: Tell[]
  phrases: Tell[]
  adverbs: Tell[]
  filters: Tell[]
  // Each sentence's words, in order.
  sentences: number[]
  // The school grade it reads at (null: too short to tell), and the share of the words that are spoken, in percent.
  grade: number | null
  dialogue: number
}

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu
interface Token { text: string; key: string; start: number; end: number }
export const tokens = (body: string): Token[] => [...body.matchAll(WORD)].map(m => ({ text: m[0], key: wordKey(m[0]), start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }))

// Words that end in -ly and are no adverbs.
const NOT_ADVERBS = new Set(('only family early reply supply apply comply imply multiply rely fly belly bully jelly ally rally tally folly jolly silly ugly holy lonely lovely friendly '
  + 'likely unlikely daily weekly monthly yearly elderly deadly lively curly chilly hilly smelly wobbly woolly assembly anomaly butterfly dragonfly july italy sly ply lily doily '
  + 'homely costly cowardly orderly ghostly heavenly worldly bodily brotherly motherly fatherly sisterly leisurely timely untimely steely burly surly').split(' '))
const isAdverb = (word: string) => { const w = word.toLowerCase(); return w.length > 4 && w.endsWith('ly') && !NOT_ADVERBS.has(w) }

const FILTERS = new Set(('saw see sees seeing heard hear hears hearing felt feel feels feeling noticed notice notices noticing realized realised realize realise realizes realises watched '
  + 'watch watches watching looked look looks looking seemed seem seems seeming thought think thinks thinking knew know knows wondered wonder wonders wondering decided decide decides '
  + 'remembered remember remembers sensed sense senses spotted observed').split(' '))

// The most used first, each as it is written most often.
function tally(list: Array<{ key: string; text: string }>, least: number, most: number): Tell[] {
  const found = new Map<string, { count: number; forms: Map<string, number> }>()
  for (const { key, text } of list) {
    const at = found.get(key) ?? { count: 0, forms: new Map<string, number>() }
    at.count += 1
    const form = text.toLowerCase()
    at.forms.set(form, (at.forms.get(form) ?? 0) + 1)
    found.set(key, at)
  }
  return [...found].filter(([, v]) => v.count >= least)
    .map(([key, v]) => ({ key, count: v.count, text: [...v.forms].sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)).slice(0, most)
}

// Runs of three to six words said more than once (two words, three times or more), the longest only: a part of one is not listed again unless it is said more often.
function phrasesOf(texts: Token[][], most: number): Tell[] {
  const found: Tell[] = []
  for (let n = 6; n >= 2; n -= 1) {
    const runs: Array<{ key: string; text: string }> = []
    for (const list of texts) {
      for (let i = 0; i + n <= list.length; i += 1) {
        const run = list.slice(i, i + n)
        if (run.filter(t => !SMALL_WORDS.has(t.text.toLowerCase())).length < (n === 2 ? 2 : 1)) continue
        runs.push({ key: run.map(t => t.text.toLowerCase().replace(/\u2019/g, "'")).join(' '), text: run.map(t => t.text).join(' ') })
      }
    }
    for (const t of tally(runs, n === 2 ? 3 : 2, 40)) if (!found.some(f => ` ${f.key} `.includes(` ${t.key} `) && f.count >= t.count)) found.push(t)
  }
  return found.sort((a, b) => b.count - a.count || b.key.length - a.key.length).slice(0, most)
}

// The spoken parts: between double quotes, straight or curly, in one paragraph. (A speech that goes on in the next paragraph is left open at the end of this one.)
const SPOKEN = /[\u201c"][^\u201c\u201d"\n]*(?:[\u201d"]|(?=\n\s*\n)|$)/gu

const MARKS = /^(?:#{1,6}[ \t]+|>[ \t]?)/gm
// `names`: the writer's own (plotlines: characters, places), which are said often because they must be.
export function analyseDraft(bodies: string[], names: ReadonlySet<string> = new Set()): DraftAnalysis {
  // (What marks a heading or a quotation, and the stars of a scene break, are not read.)
  const texts = bodies.map(b => b.replace(MARKS, '').replace(/^\s*(?:\*\s*){3,}$/gm, ''))
  const lists = texts.map(tokens), all = lists.flat()
  const sentences = texts.flatMap(t => sentenceRanges(t).map(r => countWords(t.slice(r.start, r.end)))).filter(n => n > 0)
  const words = texts.reduce((a, t) => a + countWords(t), 0)
  const spoken = texts.reduce((a, t) => a + (t.match(SPOKEN) ?? []).reduce((b, s) => b + countWords(s), 0), 0)
  return {
    words, sentences, grade: readingGrade(texts.join('\n\n')), dialogue: words ? Math.round((spoken / words) * 100) : 0,
    repeats: tally(all.filter(t => t.key.length > 2 && !SMALL_WORDS.has(t.key) && !names.has(t.key) && !/^\p{N}+$/u.test(t.key)), 3, 12),
    phrases: phrasesOf(lists, 8),
    adverbs: tally(all.filter(t => isAdverb(t.text)).map(t => ({ ...t, key: t.text.toLowerCase() })), 1, 12),
    filters: tally(all.filter(t => FILTERS.has(t.text.toLowerCase())).map(t => ({ ...t, key: t.text.toLowerCase() })), 1, 12),
  }
}

// Where what was found is in a text: a word by its key ('word'), or words one after the other exactly ('run').
export type TellKind = 'word' | 'form' | 'run'
export function tellRanges(body: string, kind: TellKind, key: string): Array<{ start: number; end: number }> {
  const list = tokens(body)
  if (kind === 'word') return list.filter(t => t.key === key).map(({ start, end }) => ({ start, end }))
  const wanted = key.split(' '), plain = list.map(t => t.text.toLowerCase().replace(/\u2019/g, "'"))
  const out: Array<{ start: number; end: number }> = []
  for (let i = 0; i + wanted.length <= list.length; i += 1) if (wanted.every((w, k) => plain[i + k] === w)) { out.push({ start: list[i].start, end: list[i + wanted.length - 1].end }); i += wanted.length - 1 }
  return out
}

// The sentences' lengths for a small drawing: one bar for each, or, past `most`, the average of as many in a row as it takes.
export function sentenceBars(sentences: number[], most = 80): number[] {
  if (sentences.length <= most) return sentences
  const per = sentences.length / most
  return Array.from({ length: most }, (_, i) => { const part = sentences.slice(Math.floor(i * per), Math.max(Math.floor(i * per) + 1, Math.floor((i + 1) * per))); return part.reduce((a, b) => a + b, 0) / part.length })
}

// Plotlines a text may belong to: those whose name (its longer words) or keywords are in it.
export interface LineHint { id: string; words: string[] }
const PLAIN = new Set('the and for with from into that this their there about plot plotline line story'.split(' '))
export function lineHints(text: string, lines: Array<{ id: string; title: string; keywords: string[] }>, most = 3): LineHint[] {
  const there = new Set(tokens(text).map(t => t.key)), low = text.toLowerCase()
  return lines.flatMap(l => {
    const whole = l.keywords.map(k => k.trim().toLowerCase()).filter(k => k.length > 2 && (k.includes(' ') ? low.includes(k) : there.has(wordKey(k))))
    const named = tokens(l.title).filter(t => t.key.length > 3 && !PLAIN.has(t.key) && !SMALL_WORDS.has(t.key) && there.has(t.key)).map(t => t.text)
    const words = [...new Set([...named, ...whole])]
    return words.length ? [{ id: l.id, words: words.slice(0, 3) }] : []
  }).sort((a, b) => b.words.length - a.words.length).slice(0, most)
}
