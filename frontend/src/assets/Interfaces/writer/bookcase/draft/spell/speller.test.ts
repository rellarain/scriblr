// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setSpellerForTests, theSpeller } from './speller'

// The dictionary's thread, when there is one, when it cannot be had, and when it breaks off: a text is never lost to its spelling.
class FakeWorker {
  static last: FakeWorker
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: (() => void) | null = null
  asked: Array<{ id: number; check?: string[]; suggest?: string }> = []
  constructor() { FakeWorker.last = this }
  postMessage(ask: { id: number; check?: string[] }) { this.asked.push(ask) }
}
afterEach(() => { vi.unstubAllGlobals(); setSpellerForTests(null) })

describe('the speller', () => {
  it('asks about a word once', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const first = theSpeller().wrong(['teh', 'ferry'])
    FakeWorker.last.onmessage!({ data: { id: 1, words: ['teh'] } })
    expect([...await first]).toEqual(['teh'])
    expect([...await theSpeller().wrong(['ferry', 'teh'])]).toEqual(['teh'])
    expect(FakeWorker.last.asked).toHaveLength(1)
  })
  it('finds nothing wrong where there is no thread to be had', async () => {
    vi.stubGlobal('Worker', class { constructor() { throw new TypeError('Invalid URL') } })
    expect([...await theSpeller().wrong(['teh'])]).toEqual([])
    expect(await theSpeller().suggest('teh')).toEqual([])
  })
  it('leaves nobody waiting when the thread breaks off', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const waiting = theSpeller().suggest('teh')
    FakeWorker.last.onerror!()
    expect(await waiting).toEqual([])
    expect(await theSpeller().suggest('teh')).toEqual([])
  })
})
