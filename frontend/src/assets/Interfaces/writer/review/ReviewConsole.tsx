import type { ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { DraftIcon, OutlineIcon } from '../../../icons'
import { useStoredState } from '../storage'
import { nearestOfKind } from '../outlineTree'
import { nodeLabel } from '../plotTree'
import { Placeholder } from '../shared'
import { PickNav, draftRows, type DraftPick, type Row } from '../draft/DraftNav'
import { useOpenChapter } from '../draft/openChapter'
import { REVIEW_TABS_KEY, reviewPickKey, type ReviewLevel, type ReviewPick } from './reviewNav'

// The Review console (the four consoles, R6: wui-v1.md, The four consoles): its own navigation pane (pick only: the project, a book or a chapter;
// two buttons jump it to what the Draft or the Outline has open) and the picked level's tabs. The tabs each level has are `ReviewTabs`; what
// each shows is given by the caller (levels/projectConsoles.tsx), so this file holds only the frame. Its pick and each level's tab are kept.

export type { ReviewLevel, ReviewPick }
// A tab of a level; `first` is the one shown before any is chosen.
export interface ReviewTab { id: string; label: string; first?: boolean; render: () => ReactNode }

// The rows of Review's pane: the project, then its series, books, arcs and chapters (no free drafts: they are not reviewed).
export function reviewRows(w: WriterWorkspace): Row[] {
  const project: Row = { node: null, depth: 0, label: w.activeProject?.title?.trim() || 'Project', pick: { kind: 'project', id: w.activeProjectId ?? 'project' }, meta: 'project' }
  return [project, ...draftRows(w.outlineNodes, false).map(r => ({ ...r, depth: r.depth + 1 }))]
}

// The pick, if it is still there: a book or a chapter deleted since goes back to the project.
function validPick(w: WriterWorkspace, pick: ReviewPick | null): ReviewPick {
  const project = { kind: 'project' as const, id: w.activeProjectId ?? 'project' }
  if (!pick || pick.kind === 'project') return project
  const node = w.outlineNodes.find(n => n.id === pick.id)
  return node && node.kind === pick.kind ? pick : project
}

export function ReviewConsole({ w, tabsOf }: { w: WriterWorkspace; tabsOf: (pick: ReviewPick, node: OutlineNode | null) => ReviewTab[] }) {
  const open = useOpenChapter()
  const [stored, setPick] = useStoredState<ReviewPick | null>(reviewPickKey(w.activeProjectId), w.activeChapterId ? { kind: 'chapter', id: w.activeChapterId } : null)
  const pick = validPick(w, stored)
  const rows = reviewRows(w)
  const node = pick.kind === 'project' ? null : w.outlineNodes.find(n => n.id === pick.id) ?? null
  const tabs = tabsOf(pick, node)
  const [tabByLevel, setTabByLevel] = useStoredState<Partial<Record<ReviewLevel, string>>>(REVIEW_TABS_KEY, {})
  const tab = tabs.find(t => t.id === tabByLevel[pick.kind]) ?? tabs.find(t => t.first) ?? tabs[0]

  // What the Draft has open (the book of its free draft, or its chapter) and what the Outline has chosen (its chapter, else its book).
  const draftOpen: ReviewPick | null = open?.freeKind === 'book' && open.freeKey ? { kind: 'book', id: open.freeKey }
    : w.activeChapterId ? { kind: 'chapter', id: w.activeChapterId } : null
  const outlineOpen: ReviewPick | null = w.activeChapterId ? { kind: 'chapter', id: w.activeChapterId }
    : w.activeBook ? { kind: 'book', id: w.activeBook.id } : null
  const jump = (to: ReviewPick | null, label: string, title: string, icon: ReactNode) => (
    <button
      type="button" className="wrReviewJump" disabled={!to || (to.kind === pick.kind && to.id === pick.id)} title={to ? title : `Nothing open in the ${label}`}
      aria-label={`Review what the ${label} has open`} onClick={() => to && setPick(to)}
    >
      {icon}<span>{label}</span>
    </button>
  )

  const where = pick.kind === 'project' ? (w.activeProject?.title?.trim() || 'Project')
    : node ? `${pick.kind === 'chapter' ? `${chapterNumber(w, node)}` : ''}${nodeLabel(node)}` : ''
  return (
    <div className="wrReviewConsole">
      <div className="wrReviewTool">
        <PickNav
          label="Review: what to review" head="Review" rows={rows} picked={pick as DraftPick} onPick={p => setPick({ kind: p.kind as ReviewLevel, id: p.id })}
          titleOf={p => (p.kind === 'project' ? 'Review the project' : p.kind === 'book' ? 'Review the book' : 'Review the chapter')}
        />
        <section className="wrReviewMain" aria-label={`Review: ${where}`}>
          <div className="wrReviewHead">
            <div className="wrReviewTabs" role="tablist" aria-label={`What to review of the ${pick.kind}`}>
              {tabs.map(t => (
                <button
                  key={t.id} type="button" role="tab" aria-selected={t.id === tab?.id} className={t.id === tab?.id ? 'on' : undefined}
                  onClick={() => setTabByLevel(prev => ({ ...prev, [pick.kind]: t.id }))}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className="wrReviewJumps">
              {jump(draftOpen, 'Draft', 'Review what the Draft has open', <DraftIcon size={14} />)}
              {jump(outlineOpen, 'Outline', 'Review what the Outline has chosen', <OutlineIcon size={14} />)}
            </span>
          </div>
          <div className="wrReviewBody" role="tabpanel" aria-label={tab?.label}>
            {tab ? tab.render() : <Placeholder title="Review" body="Nothing to review here yet." />}
          </div>
        </section>
      </div>
    </div>
  )
}

// "Chapter 3 · " for a chapter in its book's order.
function chapterNumber(w: WriterWorkspace, chapter: OutlineNode): string {
  const book = nearestOfKind(w.outlineNodes, chapter.id, 'book')
  if (!book) return ''
  const rows = draftRows(w.outlineNodes, false)
  const row = rows.find(r => r.node?.id === chapter.id)
  const n = row?.label.match(/^(\d+) · /)?.[1]
  return n ? `Chapter ${n} · ` : ''
}

export default ReviewConsole
