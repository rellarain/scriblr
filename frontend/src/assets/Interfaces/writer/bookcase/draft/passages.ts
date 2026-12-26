import type { DraftMark } from '../../../../../api/marksApi'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import { flagLabel } from '../../review/flagKinds'
import type { DraftRow } from './pages'

// What the writer put on passages of the draft, read as one: notes, footnotes and reactions (marks), and revision flags. Pins are the plot's and are apart.
export interface Passage {
  id: string
  kind: 'note' | 'footnote' | 'reaction' | 'flag'
  label: string
  chapterId: string
  momentId: string
  start: number
  end: number
  // The note's, the footnote's or the flag's words.
  text: string
  // The words it is on, as they were when it was last found there.
  snippet: string
  value: number
  resolved: boolean
  // The words it was on are gone.
  stale: boolean
  createdAt: string
}

const LABEL = { note: 'Note', footnote: 'Footnote', reaction: 'Reaction' } as const
export function passagesOf(marks: DraftMark[], flags: RevisionFlag[]): Passage[] {
  // The desk's kinds (placeholder, set-up, payoff: D1) are not passages of the bookcase's: nothing makes them yet.
  const out: Passage[] = marks.flatMap(m => (m.kind !== 'note' && m.kind !== 'footnote' && m.kind !== 'reaction' ? [] : [{
    id: m.id, kind: m.kind, label: LABEL[m.kind], chapterId: m.chapterId, momentId: m.momentId, start: m.start, end: m.end, text: m.text, snippet: m.snippet, value: m.value, resolved: !!m.resolvedAt, stale: m.stale, createdAt: m.createdAt,
  }]))
  for (const f of flags) {
    if (f.scope !== 'passage' || !f.chapterId || !f.momentId) continue
    out.push({ id: f.id, kind: 'flag', label: flagLabel(f.type), chapterId: f.chapterId, momentId: f.momentId, start: f.start, end: f.end, text: f.note, snippet: f.snippet, value: 0, resolved: !!f.resolvedAt, stale: f.stale, createdAt: f.createdAt })
  }
  return out
}
// By the text they are on, those that show there: open, with their words still there, in the order of the words.
export function passagesByText(list: Passage[]): Map<string, Passage[]> {
  const out = new Map<string, Passage[]>()
  for (const p of list) {
    if (p.stale || p.resolved) continue
    const there = out.get(p.momentId)
    if (there) there.push(p)
    else out.set(p.momentId, [p])
  }
  for (const there of out.values()) there.sort((a, b) => a.start - b.start || a.createdAt.localeCompare(b.createdAt))
  return out
}

// The footnotes' numbers: counted through each chapter in the order of its words, as the exports do (backend storage/export_content.py).
export function footnoteNumbers(rows: DraftRow[], byText: Map<string, Passage[]>): Map<string, number> {
  const out = new Map<string, number>(), counts = new Map<string, number>()
  for (const { text } of rows) {
    if (!text?.momentId) continue
    for (const p of byText.get(text.momentId) ?? []) {
      if (p.kind !== 'footnote') continue
      const n = (counts.get(text.chapterId) ?? 0) + 1
      counts.set(text.chapterId, n)
      out.set(p.id, n)
    }
  }
  return out
}
// What was highlighted, in whole words: without the spaces around them, and with the rest of a word that was cut into.
export function wholeWords(body: string, start: number, end: number): { start: number; end: number } {
  const letter = (i: number) => i >= 0 && i < body.length && /[\p{L}\p{N}\p{M}'\u2019]/u.test(body[i])
  let from = start, to = end
  while (from < to && /\s/.test(body[from])) from += 1
  while (to > from && /\s/.test(body[to - 1])) to -= 1
  if (from === to) return { start, end }
  while (letter(from) && letter(from - 1)) from -= 1
  while (letter(to - 1) && letter(to)) to += 1
  return { start: from, end: to }
}
export const touches = (p: { start: number; end: number }, start: number, end: number): boolean => p.start < Math.max(end, start + 1) && p.end > start
