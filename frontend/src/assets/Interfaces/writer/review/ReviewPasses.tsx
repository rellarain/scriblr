import { useMemo } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { emptyPlanner } from '../../../../lib/facets'
import { chapterPlaces, passFlags, passReads, passState, passesInOrder, type PassFacts } from '../../../../lib/revisionPasses'
import { localToday, useSchedule } from '../schedule/useSchedule'
import { useRevisionFlags } from '../useRevisionFlags'
import { PassesCard } from '../schedule/PassesCard'
import { buildChildIndex, nearestOfKind } from '../outlineTree'
import { structureOfBook } from '../outline/outlineModel'
import { nodeLabel } from '../plotTree'

// The revision passes in Review (the four consoles, R6: they left the Schedule's card for here; the Schedule's backlog still lists their open
// flags as work). A pass covers the whole project: its editor (PassesCard) is the book's "Revision history/passes" tab, under the book's history,
// and each of the book's chapters' progress through the passes (the flags of the pass's kinds in it, open and resolved in the pass, and whether
// it was read in the formatted copy while the pass ran) is the book's "Chapter revision passes" tab.

// The project's passes, flags and activity, read as the Schedule reads them (the planners are shared, so an edit here is the Schedule's too).
function usePassData(w: WriterWorkspace) {
  const projectId = w.activeProjectId
  const schedule = useSchedule(projectId ? [projectId] : [])
  const revision = useRevisionFlags(projectId, projectId !== null)
  const places = useMemo(() => chapterPlaces(w.outlineNodes), [w.outlineNodes])
  const today = localToday()
  const facts: PassFacts = useMemo(
    () => ({ flags: revision.flags, daily: schedule.facets.daily, events: schedule.facets.events, chapterIds: places.chapterIds, today }),
    [revision.flags, schedule.facets.daily, schedule.facets.events, places, today],
  )
  const planner = (projectId && schedule.planners[projectId]) || emptyPlanner()
  return { projectId, schedule, revision, facts, planner, today, error: schedule.error ?? revision.error ?? null }
}

export function BookPasses({ w }: { w: WriterWorkspace }) {
  const { projectId, schedule, facts, planner, error } = usePassData(w)
  if (!projectId) return null
  return (
    <section className="wrReviewPasses" aria-label="Revision passes">
      <h4 className="wrReviewSecHead">Revision passes</h4>
      {error && <p className="wrError" role="alert">{error}</p>}
      <PassesCard
        planner={planner} onPlanner={next => schedule.setPlanner(projectId, next)} facts={facts} projectTitle={w.activeProject?.title ?? ''}
        bookCount={w.outlineNodes.filter(n => n.kind === 'book').length}
      />
    </section>
  )
}

// Each of the book's chapters against each pass: its flags of the pass's kinds (open now, resolved in the pass) and whether it was read.
export function ChapterPasses({ w, book }: { w: WriterWorkspace; book: OutlineNode }) {
  const { revision, planner, today, error, facts } = usePassData(w)
  const passes = passesInOrder(planner.passes ?? [])
  const index = useMemo(() => buildChildIndex(w.outlineNodes), [w.outlineNodes])
  const { numbers } = useMemo(() => structureOfBook(index, book.id), [index, book.id])
  const chapters = useMemo(
    () => [...numbers.chapter.entries()].sort((a, b) => a[1] - b[1]).map(([id, n]) => ({ id, n, node: w.outlineNodes.find(x => x.id === id)! })).filter(c => c.node),
    [numbers, w.outlineNodes],
  )
  // The chapter a flag is in: a passage's chapter, or the chapter holding an outline node's flag.
  const chapterOf = (f: (typeof revision.flags)[number]) => f.chapterId ?? (f.tree === 'outline' && f.nodeId ? nearestOfKind(w.outlineNodes, f.nodeId, 'chapter')?.id ?? null : null)
  if (passes.length === 0) {
    return <p className="wrHint">No revision passes yet: plan one in this book’s Revision history/passes tab, and each chapter’s progress through it shows here.</p>
  }
  return (
    <div className="wrChapterPasses">
      {error && <p className="wrError" role="alert">{error}</p>}
      <table className="wrPassTable">
        <thead>
          <tr>
            <th scope="col">Chapter</th>
            {passes.map(p => <th key={p.id} scope="col" title={passState(p, today) === 'upcoming' ? 'Not started' : undefined}>{p.name || 'Untitled pass'}</th>)}
          </tr>
        </thead>
        <tbody>
          {chapters.map(c => (
            <tr key={c.id}>
              <th scope="row">{c.n} · {nodeLabel(c.node)}</th>
              {passes.map(p => {
                if (passState(p, today) === 'upcoming') return <td key={p.id} className="wrPassCell wrPassCell--later">not started</td>
                const { open, resolved } = passFlags(p, revision.flags.filter(f => chapterOf(f) === c.id), today)
                const read = passReads(p, facts.events, today).has(c.id)
                const done = open.length === 0 && read
                return (
                  <td key={p.id} className={`wrPassCell${done ? ' wrPassCell--done' : ''}`}>
                    <span>{open.length} open · {resolved.length} resolved</span>
                    <small>{read ? 'read' : 'not read yet'}</small>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="wrHint">A chapter counts as read when its formatted copy is read in Review while the pass runs.</p>
    </div>
  )
}
