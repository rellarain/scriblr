import type { ProjectNote } from '../../../../../api/notesApi'
import type { FlagType, OutlineNode, PlotNode } from '../../../../../api/types'
import type { NotePhase, RevisionPass } from '../../../../../lib/revisionPasses'
import { nodeLabel } from '../../plotTree'
import type { RevisionFlag } from '../../schedule/scheduleApi'
import type { Passage } from '../../bookcase/draft/passages'
import { chapterOf, relevantLines, type OutlineIndex } from '../../bookcase/plot/assigning'
import { placeName } from '../../bookcase/plot/assignTool'
import { ownerOf } from '../../bookcase/scratch/revisions'

// The notes of a project as the desk has them (the Writer as a desk, D8). A note is four things: its phase (the draft, the outline, the plot, or the
// project as a whole), its node (the passage, the book, the plotline), its flag type (what it asks for: Review is the plain one) and an optional
// message. Until the desk's upgrade is run (D12) three things are read as notes: a revision flag (the note itself), a note of the bookcase on words
// of the text (a Review on those words) and a jotting of the Scratchpad (a Review on the project).

export interface DeskNote {
  id: string
  // What it is kept as, which says how it is changed.
  from: 'flag' | 'mark' | 'jot'
  phase: NotePhase
  type: FlagType
  message: string
  // A jotted note's own title, and what it was made into when it was kept after that.
  title: string
  became: string
  quote: string
  where: string
  resolved: boolean
  // Its words are gone from the text.
  stale: boolean
  // The outline node it is on or in, the plot node, and the words.
  outlineId: string | null
  plotId: string | null
  words: { chapterId: string; momentId: string; start: number; end: number } | null
  createdAt: string
}

export const PHASES: ReadonlyArray<{ key: NotePhase; label: string }> = [{ key: 'draft', label: 'Draft' }, { key: 'outline', label: 'Outline' }, { key: 'plot', label: 'Plot' }, { key: 'project', label: 'Project' }]
export const phaseLabel = (phase: NotePhase): string => PHASES.find(p => p.key === phase)!.label

// Every note of the project, newest first.
export function notesOf(ix: OutlineIndex, plot: Map<string, PlotNode>, passages: Passage[], flags: RevisionFlag[], jottings: ProjectNote[] = []): DeskNote[] {
  const place = (id: string | null) => { const n = id ? ix.byId.get(id) : undefined; return n ? placeName(ix, n) : 'The project\u2019s draft' }
  const out: DeskNote[] = []
  for (const f of flags) {
    if (f.scope === 'passage') {
      if (!f.momentId) continue
      const owner = ownerOf(ix, f.momentId)
      out.push({
        id: f.id, from: 'flag', phase: 'draft', type: f.type, message: f.note, title: '', became: '', quote: f.snippet, where: f.stale ? `${place(owner)}: its words are gone` : place(owner), resolved: !!f.resolvedAt, stale: f.stale,
        outlineId: owner, plotId: null, words: f.stale ? null : { chapterId: f.chapterId ?? f.momentId, momentId: f.momentId, start: f.start, end: f.end }, createdAt: f.createdAt,
      })
      continue
    }
    const node = f.scope === 'node' && f.tree === 'plot' && f.nodeId ? plot.get(f.nodeId) : undefined
    // (A note on a node that is gone has nothing to say it of.)
    if (f.scope === 'node' && !node && !(f.nodeId && ix.byId.has(f.nodeId))) continue
    out.push({
      id: f.id, from: 'flag', phase: f.scope === 'project' ? 'project' : node ? 'plot' : 'outline', type: f.type, message: f.note, title: f.title ?? '', became: f.became ?? '', quote: '',
      where: f.scope === 'project' ? 'The whole project' : node ? nodeLabel(node) : place(f.nodeId ?? null), resolved: !!f.resolvedAt, stale: false,
      outlineId: f.scope === 'node' && !node ? f.nodeId ?? null : null, plotId: node?.id ?? null, words: null, createdAt: f.createdAt,
    })
  }
  for (const p of passages) {
    if (p.kind !== 'note') continue
    const owner = ownerOf(ix, p.momentId)
    out.push({
      id: p.id, from: 'mark', phase: 'draft', type: 'review', message: p.text, title: '', became: '', quote: p.snippet, where: p.stale ? `${place(owner)}: its words are gone` : place(owner), resolved: p.resolved, stale: p.stale,
      outlineId: owner, plotId: null, words: p.stale ? null : { chapterId: p.chapterId, momentId: p.momentId, start: p.start, end: p.end }, createdAt: p.createdAt,
    })
  }
  for (const j of jottings) {
    // (A jotting of one line is its title alone: that line is its message.)
    const lone = !j.body.trim()
    out.push({
      id: j.id, from: 'jot', phase: 'project', type: 'review', message: lone ? j.title : j.body, title: lone ? '' : j.title, became: j.became, quote: '', where: 'The whole project', resolved: false, stale: false,
      outlineId: null, plotId: null, words: null, createdAt: j.createdAt,
    })
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// What the list is narrowed to. No phases is every phase, no types every type. `where`: nothing, everywhere; `here`, in what the Outline has
// chosen; `plot:<id>`, about a plotline (a character, a place): on its node, or in a part of the book where it matters.
export interface NoteFilter { phases: NotePhase[]; types: FlagType[]; where: string; resolved: boolean }
export const NO_FILTER: NoteFilter = { phases: [], types: [], where: '', resolved: false }
export const plotOf = (where: string): string | null => (where.startsWith('plot:') ? where.slice(5) : null)

export interface FilterFacts { ix: OutlineIndex; plot: Map<string, PlotNode>; pickedId: string | null }

// Whether a plotline matters where an outline node is: in its chapter, or for a book or an arc, on that node itself.
function mattersAt(ix: OutlineIndex, lineId: string, outlineId: string): boolean {
  const at = chapterOf(ix, outlineId)?.id ?? outlineId
  return relevantLines(ix, at).includes(lineId)
}

export function filterNotes(list: DeskNote[], f: NoteFilter, facts: FilterFacts): DeskNote[] {
  const { ix, plot, pickedId } = facts
  const here = f.where === 'here' ? chapterOf(ix, pickedId)?.id ?? pickedId : null
  const line = plotOf(f.where)
  const under = (id: string | null): boolean => { for (let at = id ? plot.get(id) : undefined, guard = 0; at && guard < 16; at = at.parentId ? plot.get(at.parentId) : undefined, guard += 1) if (at.id === line) return true; return false }
  return list.filter(n => {
    if (n.resolved !== f.resolved) return false
    if (f.phases.length && !f.phases.includes(n.phase)) return false
    if (f.types.length && !f.types.includes(n.type)) return false
    if (f.where === 'here') return !!here && !!n.outlineId && ix.chain(n.outlineId).some(x => x.id === here)
    if (line) return n.plotId ? under(n.plotId) : !!n.outlineId && mattersAt(ix, line, n.outlineId)
    return true
  })
}

// ---- passes: a pass is a named filter with a done mark for each scene

export const filterOfPass = (pass: RevisionPass): NoteFilter => ({ phases: [...(pass.phases ?? [])], types: [...pass.kinds], where: pass.plotIds?.[0] ? `plot:${pass.plotIds[0]}` : '', resolved: false })
export const passOfFilter = (f: NoteFilter): Pick<RevisionPass, 'phases' | 'kinds' | 'plotIds'> => ({ phases: [...f.phases], kinds: [...f.types], plotIds: plotOf(f.where) ? [plotOf(f.where) as string] : [] })

export interface PassUnit { node: OutlineNode; chapter: OutlineNode | null }

// The scenes a pass goes through, in the order of the book: the lowest level in use under each chapter (a chapter with nothing lower is one
// itself). A loose scene is not in a chapter yet, so it is not among them. With plotlines, only where one of them matters.
export function passUnits(ix: OutlineIndex, plotIds: readonly string[] = []): PassUnit[] {
  const out: PassUnit[] = []
  const walk = (id: string | null, chapter: OutlineNode | null) => {
    for (const n of ix.kids(id)) {
      if (n.freeDraft || n.loose) continue
      const at = n.kind === 'chapter' ? n : chapter
      const inside = ix.kids(n.id).filter(x => !x.freeDraft && !x.loose)
      if (inside.length) { walk(n.id, at); continue }
      if (!at) continue
      if (plotIds.length && !plotIds.some(line => relevantLines(ix, at.id).includes(line))) continue
      out.push({ node: n, chapter: at })
    }
  }
  walk(null, null)
  return out
}
