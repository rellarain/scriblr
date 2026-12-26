// The plot's entries recognised in a text (the Writer as a desk, D1). An entry's title is a keyword, checked in every text; its other keywords are
// checked only where its plotline is assigned (the chapter's own, as bookcase/plot/assigning.ts works them out). A title found where it is not
// assigned is still found, marked not assigned: the desk draws it dotted and offers to assign.
//
// Whole words only, whatever their capitals, with one exception: a title of one word that starts with a capital (a name: Will, Hope) is found only
// where the text has the capital too. Where two overlap, the one that starts first wins, and the longer of two that start together.

export interface Entry { id: string; title: string; keywords?: readonly string[] }
export interface Found {
  id: string
  // The characters [start, end) of the text given.
  start: number
  end: number
  how: 'title' | 'keyword'
  assigned: boolean
}

const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u
const isWordChar = (ch: string | undefined): boolean => !!ch && WORD_CHAR.test(ch)
// A curly apostrophe is a straight one (the same length, so places hold).
const straight = (s: string): string => s.replace(/\u2019/g, "'")
// Lower case without changing the length (a letter whose lower case is longer is left as it is), so that a place in it is a place in the text.
function lower(s: string): string {
  const all = s.toLowerCase()
  if (all.length === s.length) return all
  let out = ''
  for (const ch of s) { const l = ch.toLowerCase(); out += l.length === ch.length ? l : ch }
  return out
}

interface Term { id: string; needle: string; capital: boolean; how: 'title' | 'keyword'; assigned: boolean; order: number }

function termsOf(entries: readonly Entry[], assigned: ReadonlySet<string>): Term[] {
  const out: Term[] = []
  const seen = new Set<string>()
  entries.forEach((entry, order) => {
    const isAssigned = assigned.has(entry.id)
    const push = (raw: string, how: Term['how']) => {
      const shown = straight(raw).trim().replace(/\s+/g, ' ')
      const needle = lower(shown)
      const key = `${entry.id}\n${needle}`
      if (needle.length < 2 || seen.has(key)) return
      seen.add(key)
      out.push({ id: entry.id, needle, capital: how === 'title' && !shown.includes(' ') && shown[0] !== needle[0], how, assigned: isAssigned, order })
    }
    push(entry.title, 'title')
    if (isAssigned) for (const keyword of entry.keywords ?? []) push(keyword, 'keyword')
  })
  return out
}

// The entries and what is assigned here, made ready once; then any number of texts.
export function recogniser(entries: readonly Entry[], assigned: ReadonlySet<string>): (text: string) => Found[] {
  const terms = termsOf(entries, assigned)
  return (text: string) => {
    const flat = straight(text), low = lower(flat)
    const hits: Array<Found & { order: number }> = []
    for (const term of terms) {
      const size = term.needle.length
      for (let at = low.indexOf(term.needle); at >= 0; at = low.indexOf(term.needle, at + 1)) {
        if (isWordChar(term.needle[0]) && isWordChar(flat[at - 1])) continue
        if (isWordChar(term.needle[size - 1]) && isWordChar(flat[at + size])) continue
        if (term.capital && flat[at] === low[at]) continue
        hits.push({ id: term.id, start: at, end: at + size, how: term.how, assigned: term.assigned, order: term.order })
      }
    }
    hits.sort((a, b) => a.start - b.start || b.end - a.end || Number(b.assigned) - Number(a.assigned) || Number(a.how === 'keyword') - Number(b.how === 'keyword') || a.order - b.order)
    const out: Found[] = []
    let from = 0
    for (const hit of hits) {
      if (hit.start < from) continue
      out.push({ id: hit.id, start: hit.start, end: hit.end, how: hit.how, assigned: hit.assigned })
      from = hit.end
    }
    return out
  }
}

export const recognise = (text: string, entries: readonly Entry[], assigned: ReadonlySet<string>): Found[] => recogniser(entries, assigned)(text)

// Who and what is named, each once, in the order they first appear (a scene's head: "who is named").
export function named(found: readonly Found[]): string[] {
  return [...new Set(found.map(f => f.id))]
}
// The entries named here whose plotline is not assigned here: the ones the desk offers to assign.
export function toAssign(found: readonly Found[]): string[] {
  return [...new Set(found.filter(f => !f.assigned).map(f => f.id))]
}
