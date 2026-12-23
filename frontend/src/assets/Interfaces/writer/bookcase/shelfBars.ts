import type { Measure, PlotNode } from '../../../../api/types'

// What a shelf's two bars show (the Writer as a bookcase): the words written of the words planned, and a part for each plotline that has plotpoints,
// filled as they are assigned. The server works them out for every project (backend book_progress.py); the open project's plot is worked out here as
// it is edited, by the same rules.

export interface PlotlineBar { id: string; title: string; hue: number | null; total: number; placed: number }
export interface ShelfBars { words: Measure; plotlines: PlotlineBar[] }
export const NO_BARS: ShelfBars = { words: { done: 0, total: 0 }, plotlines: [] }

export function plotlineBars(nodes: PlotNode[]): PlotlineBar[] {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const children = new Map<string | null, PlotNode[]>()
  for (const n of nodes) { const list = children.get(n.parentId); if (list) list.push(n); else children.set(n.parentId, [n]) }
  // The answers to a choice or a short-text field describe a plotline: they are not beats to place.
  const answers = new Set(nodes.flatMap(n => (n.customFieldDefs ?? []).filter(d => d.kind).map(d => d.id)))
  const hueOf = (node: PlotNode): number | null => {
    for (let at: PlotNode | undefined = node, guard = 0; at && guard < 20; at = at.parentId ? byId.get(at.parentId) : undefined, guard += 1) if (at.hue != null) return at.hue
    return null
  }
  const out: PlotlineBar[] = []
  const walk = (parentId: string | null) => {
    for (const n of [...(children.get(parentId) ?? [])].sort((a, b) => a.order - b.order)) {
      if (n.kind !== 'plotline' && n.kind !== 'place') { walk(n.id); continue }
      const points = (children.get(n.id) ?? []).filter(p => p.kind === 'plotpoint' && !(p.fieldId && answers.has(p.fieldId)))
      if (points.length) out.push({ id: n.id, title: n.title, hue: hueOf(n), total: points.length, placed: points.filter(p => (p.placements ?? []).length > 0).length })
      if (n.kind === 'place') walk(n.id) // a place holds places (ST3)
    }
  }
  walk(null)
  return out
}

const count = (n: number) => n.toLocaleString('en-US')
export const wordsLine = (m: Measure) => (m.total > 0 ? `${count(m.done)} / ${count(m.total)}` : `${count(m.done)} ${m.done === 1 ? 'word' : 'words'}`)
export const wordsTitle = (m: Measure) =>
  (m.total > 0 ? `Draft: ${count(m.done)} of ${count(m.total)} words${m.done > m.total ? ', past the goal' : ''}` : `Draft: ${count(m.done)} words, no goal yet`)
export const placedOf = (lines: PlotlineBar[]) => ({ placed: lines.reduce((n, l) => n + l.placed, 0), total: lines.reduce((n, l) => n + l.total, 0) })
