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
  let n = 0
  worker.onmessage = ({ data }: MessageEvent<Answer>) => { waiting.get(data.id)?.(data.words); waiting.delete(data.id) }
  const ask = (what: { check: string[] } | { suggest: string }) => new Promise<string[]>(done => { n += 1; waiting.set(n, done); worker.postMessage({ id: n, ...what } as Ask) })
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
// (Where there are no threads, as in the tests, nothing is wrong.)
const SILENT: Speller = { wrong: async () => new Set(), suggest: async () => [] }
let speller: Speller | null = null
export const theSpeller = (): Speller => { speller ??= typeof Worker === 'undefined' ? SILENT : fromWorker(); return speller }
export const setSpellerForTests = (next: Speller | null): void => { speller = next }
