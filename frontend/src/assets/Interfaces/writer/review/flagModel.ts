import type { OutlineNode, PlotNode } from '../../../../api/types'
import type { RevisionFlag } from '../schedule/scheduleApi'
import { nodeLabel } from '../plotTree'

// Review's notes (the four consoles, R8): which "revisions/notes" tab each revision flag is listed in, and how it is named there. Pure.
//
// - a flag on the project as a whole: the project's;
// - a flag on a draft passage (a word, a phrase, a clause or a sentence of a moment): its chapter's Draft notes;
// - a flag on a plot node (a plotpoint, a plotline): the project's Plot notes;
// - a flag on an outline node: its kind's notes (series, book, arc, chapter, act, scene, moment), at the level that holds it;
// - a flag on a node that is gone: the project's, said to be gone.

export type NotesKind = 'project' | 'plot' | 'series' | 'book' | 'arc' | 'chapter' | 'act' | 'scene' | 'moment' | 'draft'

export const NOTES_LABEL: Record<NotesKind, string> = {
  project: 'Project', plot: 'Plot', series: 'Series', book: 'Book', arc: 'Arc', chapter: 'Chapter', act: 'Act', scene: 'Scene', moment: 'Moment', draft: 'Draft',
}

export interface Trees { outlineNodes: OutlineNode[]; plotNodeById: Map<string, PlotNode> }

const OUTLINE_KINDS: NotesKind[] = ['series', 'book', 'arc', 'chapter', 'act', 'scene', 'moment']

export function notesKindOf(f: RevisionFlag, trees: Trees, byId = new Map(trees.outlineNodes.map(n => [n.id, n]))): NotesKind {
  if (f.scope === 'passage') return 'draft'
  if (f.scope === 'node' && f.nodeId) {
    if (f.tree === 'plot') return trees.plotNodeById.has(f.nodeId) ? 'plot' : 'project'
    const node = byId.get(f.nodeId)
    if (node && OUTLINE_KINDS.includes(node.kind as NotesKind)) return node.kind as NotesKind
  }
  return 'project'
}

// The ancestors of a node, itself first.
function trail(id: string | null | undefined, byId: Map<string, OutlineNode>): OutlineNode[] {
  const out: OutlineNode[] = []
  for (let at = id ? byId.get(id) : undefined, guard = 0; at && guard < 20; at = at.parentId ? byId.get(at.parentId) : undefined, guard += 1) out.push(at)
  return out
}

// The flags of one kind under the level picked in Review (the project, a book, a chapter): the project shows its own, the plot's and the series';
// a book its own and its arcs'; a chapter its own, its acts', scenes' and moments', and its draft's.
export function notesFor(flags: RevisionFlag[], trees: Trees, kind: NotesKind, under: { kind: 'project' } | { kind: 'book' | 'chapter'; id: string }): RevisionFlag[] {
  const byId = new Map(trees.outlineNodes.map(n => [n.id, n]))
  return flags.filter(f => {
    if (notesKindOf(f, trees, byId) !== kind) return false
    if (under.kind === 'project') return true
    if (kind === 'draft') return f.chapterId === under.id
    return trail(f.nodeId, byId).some(n => n.id === under.id)
  })
}

// Open first (the newest first), then resolved (the latest resolved first).
export function inOrder(flags: RevisionFlag[]): { open: RevisionFlag[]; resolved: RevisionFlag[] } {
  const by = (key: (f: RevisionFlag) => string) => (a: RevisionFlag, b: RevisionFlag) => key(b).localeCompare(key(a))
  return {
    open: flags.filter(f => f.resolvedAt === null).sort(by(f => f.createdAt)),
    resolved: flags.filter(f => f.resolvedAt !== null).sort(by(f => f.resolvedAt ?? '')),
  }
}

const quote = (text: string) => `“${text.slice(0, 60)}${text.length > 60 ? '…' : ''}”`

// What a flag is on, in words: the passage's text (or that its text is gone), the node's title and kind, or the project.
export function flagWhat(f: RevisionFlag, trees: Trees): string {
  if (f.scope === 'project') return 'The project'
  if (f.scope === 'passage') {
    const text = (p: { snippet: string; stale: boolean }) => (p.stale ? `Text gone: ${quote(p.snippet)}` : quote(p.snippet))
    return f.mergeWith ? `${text(f)} + ${text(f.mergeWith)}` : text(f)
  }
  if (f.tree === 'plot') {
    const node = f.nodeId ? trees.plotNodeById.get(f.nodeId) : undefined
    return node ? `${node.kind === 'plotpoint' ? 'Plotpoint' : node.kind === 'plotline' ? 'Plotline' : 'Plot'} · ${nodeLabel(node)}` : 'A plot node no longer in the plot'
  }
  const node = f.nodeId ? trees.outlineNodes.find(n => n.id === f.nodeId) : undefined
  return node ? `${NOTES_LABEL[node.kind as NotesKind] ?? 'Outline'} · ${nodeLabel(node)}` : 'An outline node no longer in the outline'
}

// Where a flag sits, from the book down (for a passage, its chapter; for a node, the nodes above it), to tell flags of the same kind apart.
export function flagWhere(f: RevisionFlag, trees: Trees): string {
  const byId = new Map(trees.outlineNodes.map(n => [n.id, n]))
  const from = f.scope === 'passage' ? f.chapterId : f.scope === 'node' && f.tree === 'outline' ? byId.get(f.nodeId ?? '')?.parentId : null
  return trail(from, byId).reverse().filter(n => n.kind !== 'series').map(n => nodeLabel(n)).join(' › ')
}
