import type { Answer, Ask } from './spell.worker'
import { plain } from './words'

// Asks the dictionary (spell.worker.ts), started with the first text that is spelled. What it answered is kept, so a word is looked up once.
export interface Speller {
  // Those of the words that are wrong.
  wrong: (words: string[]) => Promise<ReadonlySet<string>>
  suggest: (word: string) => Promise<string[]>
}

function fromWorker(): Speller {
  const worker = new Worker(new URL('./spell.worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, (words: string[]) => void>()
  const right = new Set<string>(), bad = new Set<string>()
  let n = 0, broken = false
  worker.onmessage = ({ data }: MessageEvent<Answer>) => { waiting.get(data.id)?.(data.words); waiting.delete(data.id) }
  // It could not be read: nothing is said to be wrong, and nobody is left waiting.
  worker.onerror = () => { broken = true; for (const done of waiting.values()) done([]); waiting.clear() }
  const ask = (what: { check: string[] } | { suggest: string }) => new Promise<string[]>(done => { if (broken) { done([]); return } n += 1; waiting.set(n, done); worker.postMessage({ id: n, ...what } as Ask) })
  return {
    wrong: async words => {
      const all = new Set(words.map(plain))
      const open = [...all].filter(word => !right.has(word) && !bad.has(word))
      if (open.length) { const found = new Set(await ask({ check: open })); for (const word of open) (found.has(word) ? bad : right).add(word) }
      return new Set([...all].filter(word => bad.has(word)))
    },
    suggest: word => ask({ suggest: plain(word) }),
  }
}
// Where there is no thread to be had (the tests, the design system's previews) nothing is wrong. A text must never be lost to its spelling.
const SILENT: Speller = { wrong: async () => new Set(), suggest: async () => [] }
const made = (): Speller => { try { return typeof Worker === 'undefined' ? SILENT : fromWorker() } catch { return SILENT } }
let speller: Speller | null = null
export const theSpeller = (): Speller => { speller ??= made(); return speller }
export const setSpellerForTests = (next: Speller | null): void => { speller = next }
