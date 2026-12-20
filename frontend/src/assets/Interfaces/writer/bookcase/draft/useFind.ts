import { useRef, useState } from 'react'
import type { Drawn } from './DraftText'
import { matchesIn, type Match } from './findText'

// Find and replace over the texts of the page: every place it is found, and which is shown.
export interface PageText { key: string; body: string }
interface Kept { body: string; query: string; exact: boolean; on: number; matches: Match[]; drawn: Drawn }

export interface PageFind {
  query: string
  by: string
  exact: boolean
  setQuery: (text: string) => void
  setBy: (text: string) => void
  setExact: (on: boolean) => void
  count: number
  at: number
  here: { key: string; match: Match } | null
  go: (by: -1 | 1) => { key: string; match: Match } | null
  matches: (key: string) => Match[]
  drawn: (key: string) => Drawn | null
}

export function useFind(open: boolean, texts: PageText[]): PageFind {
  const [query, setQuery] = useState('')
  const [by, setBy] = useState('')
  const [exact, setExact] = useState(false)
  const [at, setAt] = useState(0)
  const kept = useRef(new Map<string, Kept>())
  const all: Array<{ key: string; match: Match }> = []
  const first = new Map<string, number>()
  const found = new Map<string, Match[]>()
  if (open && query.trim()) {
    for (const { key, body } of texts) {
      const was = kept.current.get(key)
      const matches = was && was.body === body && was.query === query && was.exact === exact ? was.matches : matchesIn(body, query, exact)
      found.set(key, matches)
      first.set(key, all.length)
      for (const match of matches) all.push({ key, match })
    }
  }
  const shown = all.length ? Math.min(at, all.length - 1) : -1
  // What is drawn on a text stays the same thing until it changes, so the texts that did not change are not drawn again.
  const drawn = (key: string): Drawn | null => {
    const matches = found.get(key), body = texts.find(t => t.key === key)?.body
    if (!matches?.length || body === undefined) return null
    const on = shown - first.get(key)!, mine = on >= 0 && on < matches.length ? on : -1
    const was = kept.current.get(key)
    if (was && was.matches === matches && was.on === mine && was.body === body) return was.drawn
    const next: Drawn = { body, ranges: matches.map((m, i) => ({ ...m, className: i === mine ? 'bkFound bkFound--on' : 'bkFound' })) }
    kept.current.set(key, { body, query, exact, on: mine, matches, drawn: next })
    return next
  }
  return {
    query, by, exact, setBy, setExact: on => { setExact(on); setAt(0) }, setQuery: text => { setQuery(text); setAt(0) },
    count: all.length, at: shown, here: all[shown] ?? null,
    go: step => { if (!all.length) return null; const next = (shown + step + all.length) % all.length; setAt(next); return all[next] },
    matches: key => found.get(key) ?? [], drawn,
  }
}
