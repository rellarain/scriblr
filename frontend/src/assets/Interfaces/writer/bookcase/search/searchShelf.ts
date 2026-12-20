import type { ProjectNote } from '../../../../../api/notesApi'
import type { PlotNode } from '../../../../../api/types'
import { textOf as plotText, valueHeader } from '../../plotFields'
import { nodeLabel } from '../../plotTree'
import { matchesIn } from '../draft/findText'
import { textKey } from '../draft/pages'
import { placeName } from '../plot/assignTool'
import type { OutlineIndex } from '../plot/assigning'
import { textsOf } from '../scratch/MakeInto'
import type { Revision } from '../scratch/revisions'

// One search over the open project: its plot, its outline, its draft, and its notes and revisions. Each result says where it is and shows the words found.
export type Found =
  | { to: 'plot' | 'outline'; id: string }
  | { to: 'draft'; key: string; momentId: string; start: number; end: number }
  | { to: 'note'; id: string }
  | { to: 'revision'; revision: Revision }
// `text` with the found words from `at` to `at + length`.
export interface Result { key: string; text: string; at: number; length: number; where: string; open: Found }
export interface Group { name: string; results: Result[]; more: number }

const AROUND = 42
// The words around what was found, cut between words.
function around(text: string, start: number, length: number): { text: string; at: number } {
  const line = text.replace(/\s/g, ' ')
  let from = Math.max(0, start - AROUND), to = Math.min(line.length, start + length + AROUND + 20)
  if (from > 0) { const gap = line.indexOf(' ', from); from = gap >= 0 && gap < start ? gap + 1 : from }
  if (to < line.length) { const gap = line.lastIndexOf(' ', to); to = gap > start + length ? gap : to }
  const lead = from > 0 ? '\u2026' : ''
  return { text: `${lead}${line.slice(from, to)}${to < line.length ? '\u2026' : ''}`, at: start - from + lead.length }
}

export function searchShelf(query: string, { ix, plot, body, notes, revisions }: {
  ix: OutlineIndex
  plot: Map<string, PlotNode>
  body: (momentId: string | null) => string
  notes: ProjectNote[]
  revisions: Revision[]
}, most = 8): Group[] {
  const q = query.trim()
  if (q.length < 2) return []
  const first = (text: string) => matchesIn(text, q, false)[0]
  const groups: Group[] = []
  const add = (name: string, results: Result[]) => { if (results.length) groups.push({ name, results: results.slice(0, most), more: Math.max(0, results.length - most) }) }
  // A node by its name, else by what is said about it.
  const inNode = (id: string, to: 'plot' | 'outline', name: string, more: string, where: string): Result[] => {
    const a = first(name)
    if (a) return [{ key: `${to}:${id}`, text: name, at: a.start, length: a.end - a.start, where, open: { to, id } }]
    const b = first(more)
    if (!b) return []
    const shown = around(more, b.start, b.end - b.start)
    return [{ key: `${to}:${id}`, ...shown, length: b.end - b.start, where: `${where}${where ? ': ' : ''}${name}`, open: { to, id } }]
  }
  add('Plot', [...plot.values()].filter(n => n.kind !== 'element').flatMap(n => {
    const { title, body: says } = plotText(n, plot)
    const holder = n.parentId ? plot.get(n.parentId) : undefined
    const where = n.kind === 'plotpoint' ? [holder ? nodeLabel(holder) : '', valueHeader(n, plot).field].filter(Boolean).join(', ') : n.kind.charAt(0).toUpperCase() + n.kind.slice(1)
    return inNode(n.id, 'plot', title.trim() || nodeLabel(n), [says, ...n.keywords].join(' '), where)
  }))
  add('Outline', ix.nodes.filter(n => !n.freeDraft).flatMap(n => inNode(n.id, 'outline', n.title.trim() || placeName(ix, n), n.synopsis, placeName(ix, n).split(': ')[0])))
  add('Draft', textsOf(ix).flatMap(t => {
    const { momentId } = t.at, words = body(momentId)
    return momentId ? matchesIn(words, q, false).map(m => ({ key: `${momentId}:${m.start}`, ...around(words, m.start, m.end - m.start), length: m.end - m.start, where: t.name, open: { to: 'draft' as const, key: textKey(t.at), momentId, ...m } })) : []
  }))
  add('Notes and revisions', [
    ...notes.flatMap((n): Result[] => {
      const a = first(n.title), b = a ? undefined : first(n.body)
      if (a) return [{ key: n.id, text: n.title, at: a.start, length: a.end - a.start, where: 'Note', open: { to: 'note', id: n.id } }]
      return b ? [{ key: n.id, ...around(n.body, b.start, b.end - b.start), length: b.end - b.start, where: `Note: ${n.title.trim() || 'Untitled'}`, open: { to: 'note', id: n.id } }] : []
    }),
    ...revisions.flatMap((r): Result[] => {
      const says = r.text || r.quote, a = first(says)
      return a ? [{ key: r.id, ...around(says, a.start, a.end - a.start), length: a.end - a.start, where: `${r.label}, ${r.where}`, open: { to: 'revision', revision: r } }] : []
    }),
  ])
  return groups
}
