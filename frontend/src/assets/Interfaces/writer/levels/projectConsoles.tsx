import type { ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import BookScope from '../BookScope'
import PreviewPane from '../draft/PreviewPane'
import { ExportTool } from '../draft/ExportTool'
import { WithOpenChapter } from '../draft/openChapter'
import LevelPanel from './LevelPanel'
import { ComparePane } from '../review/ComparePane'
import { ReviewConsole as ReviewFrame, type ReviewPick, type ReviewTab } from '../review/ReviewConsole'
import { BookPasses, ChapterPasses } from '../review/ReviewPasses'
import TimelineTile from '../shelf/TimelineTile'
import ShelfAnalytics from '../shelf/ShelfAnalytics'
import { HistoryTab } from '../history/HistoryTab'
import { NotesTab } from '../review/NotesTab'
import { NOTES_LABEL, type NotesKind } from '../review/flagModel'
import { buildChildIndex, descendantsOf, nearestOfKind } from '../outlineTree'
import { nodeLabel } from '../plotTree'

// The project's Draft and Review consoles (the four consoles: wui-v1.md, The four consoles). The Draft console is draft/DraftConsole.tsx (R5);
// Review's frame (its pick pane, the tabs, the jump buttons) is review/ReviewConsole.tsx, and what each of its tabs shows is here (R6):
// - the project: Analytics (out of Settings), Project export, the project's, the plot's and the series' revisions/notes, the Timeline (out of the
//   Outline console) and Compare (out of the Plot console);
// - a book: its own and its arcs' revisions/notes, its revision history with the revision passes (out of the Schedule), its chapters' progress
//   through the passes, Book export;
// - a chapter: its own revisions/notes, its revision history (each revision to compare with the chapter now, or restore), its acts', scenes',
//   moments' and draft's revisions/notes, and its formatted copy (the old Preview: the chapter as a reader sees it, with the Reaction, Flag,
//   Footnote and Export tools; the Flag tool opens the flag pane in the margin).
// A revisions/notes tab (R8, review/NotesTab.tsx) lists that kind's flags under the level, open first, then resolved.
export { DraftConsole } from '../draft/DraftConsole'

// A book's or a chapter's own panel inside a console: the colours its level had (the book's scope; the chapter's paper).
function OwnPanel({ w, book, chapter, title, children }: { w: WriterWorkspace; book: OutlineNode; chapter?: OutlineNode; title: string; children: ReactNode }) {
  const node = chapter ?? book
  return (
    <BookScope book={book} code={w.levelHueOf(book)} flow>
      <LevelPanel
        level="draft" size="max" headerless title={title} className="wrConsoleLevel"
        hue={w.levelHueOf(node)} tint={chapter ? w.levelTintOf(chapter) : undefined} fill={chapter ? w.levelFillOf(chapter) : undefined}
        onPromote={() => {}} onSetSize={() => {}}
      >
        {children}
      </LevelPanel>
    </BookScope>
  )
}

// The chapter's formatted copy (as a reader sees it), with the Reaction, Flag, Footnote and Export tools, on its paper.
function ChapterCopy({ w, chapter, pagesComponent, onPagesComponent }: { w: WriterWorkspace; chapter: OutlineNode; pagesComponent: string; onPagesComponent: (key: string) => void }) {
  const book = nearestOfKind(w.outlineNodes, chapter.id, 'book')
  const copy = (
    <div className="wrDraftLevel wrReviewCopy">
      <WithOpenChapter projectId={w.activeProjectId} chapterId={chapter.id}>
        {({ draft, pubs }) => (
          <PreviewPane key={chapter.id} w={w} chapter={chapter} draft={draft} pubs={pubs} component={pagesComponent} onComponent={onPagesComponent} />
        )}
      </WithOpenChapter>
    </div>
  )
  return book ? <OwnPanel w={w} book={book} chapter={chapter} title={nodeLabel(chapter)}>{copy}</OwnPanel> : copy
}

const pad = (node: ReactNode) => <div className="wrReviewPad">{node}</div>
// A revisions/notes tab.
const notes = (w: WriterWorkspace, kind: NotesKind, under: { kind: 'project' } | { kind: 'book' | 'chapter'; id: string }): ReviewTab => ({
  id: `notes-${kind}`, label: `${NOTES_LABEL[kind]} revisions/notes`, render: () => pad(<NotesTab w={w} kind={kind} under={under} />),
})
// The export tool on the day paper (the page's inks, which it was made for: it sat in the formatted copy).
const paper = (node: ReactNode) => pad(<div className="wrPage wrPage--day wrReviewSheet">{node}</div>)

// What each level of Review shows, tab by tab.
export function reviewTabs(w: WriterWorkspace, pick: ReviewPick, node: OutlineNode | null, pages: { pagesComponent: string; onPagesComponent: (key: string) => void }): ReviewTab[] {
  const projectId = w.activeProjectId
  const projectTitle = w.activeProject?.title ?? ''
  const books = w.outlineNodes.filter(n => n.kind === 'book')
  if (pick.kind === 'book' && node) {
    const chapterCount = descendantsOf(buildChildIndex(w.outlineNodes), node.id).filter(n => n.kind === 'chapter').length
    const target = { id: node.id, title: nodeLabel(node), number: books.findIndex(b => b.id === node.id) + 1, chapterCount }
    const under = { kind: 'book' as const, id: node.id }
    return [
      notes(w, 'book', under),
      notes(w, 'arc', under),
      { id: 'history', label: 'Book revision history/passes', render: () => pad(<><HistoryTab w={w} bookId={node.id} /><BookPasses w={w} /></>) },
      { id: 'passes', label: 'Chapter revision passes', render: () => pad(<ChapterPasses w={w} book={node} />) },
      ...(projectId ? [{ id: 'export', label: 'Book export', render: () => paper(<ExportTool projectId={projectId} projectTitle={projectTitle} bookCount={books.length} book={target} only="book" />) }] : []),
    ]
  }
  if (pick.kind === 'chapter' && node) {
    const under = { kind: 'chapter' as const, id: node.id }
    return [
      notes(w, 'chapter', under),
      { id: 'history', label: 'Chapter revision history', render: () => pad(<HistoryTab w={w} chapterId={node.id} />) },
      notes(w, 'act', under),
      notes(w, 'scene', under),
      notes(w, 'moment', under),
      notes(w, 'draft', under),
      { id: 'copy', label: 'Formatted copy', first: true, render: () => <ChapterCopy w={w} chapter={node} {...pages} /> },
    ]
  }
  return [
    { id: 'analytics', label: 'Analytics', render: () => pad(<ShelfAnalytics w={w} />) },
    ...(projectId ? [{ id: 'export', label: 'Project export', render: () => paper(<ExportTool projectId={projectId} projectTitle={projectTitle} bookCount={books.length} book={null} only="project" />) }] : []),
    notes(w, 'project', { kind: 'project' }),
    notes(w, 'plot', { kind: 'project' }),
    notes(w, 'series', { kind: 'project' }),
    { id: 'timeline', label: 'Timeline', render: () => <div className="wrReviewTimeline"><TimelineTile w={w} /></div> },
    { id: 'compare', label: 'Compare', render: () => <ComparePane w={w} /> },
  ]
}

// The Review console: its own pick of the project, a book or a chapter, and that level's tabs.
export function ReviewConsole({ w, pagesComponent, onPagesComponent }: { w: WriterWorkspace; pagesComponent: string; onPagesComponent: (key: string) => void }) {
  return <ReviewFrame w={w} tabsOf={(pick, node) => reviewTabs(w, pick, node, { pagesComponent, onPagesComponent })} />
}
