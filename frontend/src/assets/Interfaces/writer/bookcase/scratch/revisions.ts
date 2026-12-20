import type { PlotNode } from '../../../../../api/types'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import { flagLabel } from '../../review/flagKinds'
import { nodeLabel } from '../../plotTree'
import type { Passage } from '../draft/passages'
import { chapterOf, type OutlineIndex } from '../plot/assigning'
import { placeName } from '../plot/assignTool'

// The Scratchpad's Revisions: every note and revision in the project in one list, on its words or on a node of the plot or the outline, newest first.
export interface Revision {
  id: string
  // What it is kept as, to resolve and reopen it.
  from: 'mark' | 'flag'
  label: string
  text: string
  quote: string
  where: string
  resolved: boolean
  stale: boolean
  on: 'text' | 'plot' | 'outline' | 'project'
  // The outline node it is on or in, the plot node, and the words.
  outlineId: string | null
  plotId: string | null
  words: { momentId: string; start: number; end: number } | null
  createdAt: string
}

// The node a text is of: the moment itself, or what a hidden free draft is under (null: the project).
export const ownerOf = (ix: OutlineIndex, momentId: string): string | null => { const n = ix.byId.get(momentId); return n ? (n.freeDraft ? n.parentId : n.id) : null }

export function revisionsOf(ix: OutlineIndex, plot: Map<string, PlotNode>, passages: Passage[], flags: RevisionFlag[]): Revision[] {
  const place = (id: string | null) => { const n = id ? ix.byId.get(id) : undefined; return n ? placeName(ix, n) : 'The project\u2019s draft' }
  const out: Revision[] = passages.flatMap(p => {
    if (p.kind !== 'note' && p.kind !== 'flag') return []
    const owner = ownerOf(ix, p.momentId)
    return [{
      id: p.id, from: p.kind === 'note' ? 'mark' as const : 'flag' as const, label: p.label, text: p.text, quote: p.snippet, where: p.stale ? `${place(owner)}: its words are gone` : place(owner), resolved: p.resolved, stale: p.stale, on: 'text' as const,
      outlineId: owner, plotId: null, words: p.stale ? null : { momentId: p.momentId, start: p.start, end: p.end }, createdAt: p.createdAt,
    }]
  })
  for (const f of flags) {
    if (f.scope === 'passage') continue
    const node = f.tree === 'plot' && f.nodeId ? plot.get(f.nodeId) : undefined
    if (f.scope === 'node' && !node && !(f.nodeId && ix.byId.has(f.nodeId))) continue
    out.push({
      id: f.id, from: 'flag', label: flagLabel(f.type), text: f.note, quote: '', where: f.scope === 'project' ? 'The whole project' : node ? `Plot: ${nodeLabel(node)}` : place(f.nodeId ?? null), resolved: !!f.resolvedAt, stale: false,
      on: f.scope === 'project' ? 'project' : node ? 'plot' : 'outline', outlineId: node ? null : f.nodeId ?? null, plotId: node?.id ?? null, words: null, createdAt: f.createdAt,
    })
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export type RevisionFilter = 'open' | 'resolved' | 'here' | 'text' | 'plot'
export const REVISION_FILTERS: Array<{ key: RevisionFilter; label: string }> = [{ key: 'open', label: 'Open' }, { key: 'resolved', label: 'Resolved' }, { key: 'here', label: 'This chapter' }, { key: 'text', label: 'On text' }, { key: 'plot', label: 'On plot' }]
// (All but Resolved show what is open. This chapter: in the one chosen, or the book when no chapter is.)
export function filterRevisions(list: Revision[], filter: RevisionFilter, ix: OutlineIndex, pickedId: string | null): Revision[] {
  const at = chapterOf(ix, pickedId)?.id ?? pickedId
  return list.filter(r => r.resolved === (filter === 'resolved') && (filter === 'here' ? !!at && !!r.outlineId && ix.chain(r.outlineId).some(n => n.id === at) : filter === 'text' ? r.on === 'text' : filter === 'plot' ? r.on === 'plot' : true))
}
