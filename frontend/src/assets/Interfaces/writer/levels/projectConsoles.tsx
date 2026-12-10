import type { ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import BookScope from '../BookScope'
import { Placeholder } from '../shared'
import OutlineMax from '../outline/OutlineMax'
import DraftLevel from '../draft/DraftLevel'
import PreviewPane from '../draft/PreviewPane'
import { WithOpenChapter } from '../draft/openChapter'
import LevelPanel from './LevelPanel'

// The open book and chapter in the project's consoles (the four consoles, R2: wui-v1.md, The four consoles). The Book and Draft levels are gone;
// until their consoles are rebuilt (the Outline in R4, the Draft in R5, Review in R6) what they showed is drawn here, in the book's colours, as it was.

// A book's or a chapter's own panel inside a console: the colours its level had (the book's scope; the chapter's paper).
function OwnPanel({ w, book, chapter, level, title, children }: {
  w: WriterWorkspace; book: OutlineNode; chapter?: OutlineNode; level: 'outline' | 'draft'; title: string; children: ReactNode
}) {
  const node = chapter ?? book
  return (
    <BookScope book={book} code={w.levelHueOf(book)} flow>
      <LevelPanel
        level={level} size="max" headerless title={title} className="wrConsoleLevel"
        hue={w.levelHueOf(node)} tint={chapter ? w.levelTintOf(chapter) : undefined} fill={chapter ? w.levelFillOf(chapter) : undefined}
        onPromote={() => {}} onSetSize={() => {}}
      >
        {children}
      </LevelPanel>
    </BookScope>
  )
}

// The Outline console's Book tile: the open book's cover (its editor, goals, stats and its arcs and chapters, the open one unfolding its acts,
// scenes and moments), as the Book level showed it.
export function OpenBookTile({ w }: { w: WriterWorkspace }) {
  const book = w.activeBook
  if (!book) return <Placeholder title="Book" body="Open a book in Structure to outline it here." />
  return <OwnPanel w={w} book={book} level="outline" title={book.title || 'Book'}><OutlineMax w={w} /></OwnPanel>
}

// The Draft console: the open chapter's page.
export function DraftConsole({ w }: { w: WriterWorkspace }) {
  const chapter = w.activeChapter
  // A chapter is opened with its book (selectChapter).
  const book = w.activeBook
  if (!chapter || !book) return <Placeholder title="Draft" body="Open a chapter from the Outline to draft it." />
  return <OwnPanel w={w} book={book} chapter={chapter} level="draft" title={chapter.title || 'Chapter'}><DraftLevel w={w} /></OwnPanel>
}

// The Review console: the open chapter's formatted copy (as a reader sees it), with the Reaction, Flag, Footnote and Export tools.
export function ReviewConsole({ w, pagesComponent, onPagesComponent }: { w: WriterWorkspace; pagesComponent: string; onPagesComponent: (key: string) => void }) {
  const chapter = w.activeChapter
  // A chapter is opened with its book (selectChapter).
  const book = w.activeBook
  if (!chapter || !book) return <Placeholder title="Review" body="Open a chapter from the Outline or the Draft to review it." />
  return (
    <OwnPanel w={w} book={book} chapter={chapter} level="draft" title={chapter.title || 'Chapter'}>
      <div className="wrDraftLevel wrReviewCopy">
        <WithOpenChapter projectId={w.activeProjectId} chapterId={chapter.id}>
          {({ draft, pubs }) => (
            <PreviewPane key={chapter.id} w={w} chapter={chapter} draft={draft} pubs={pubs} component={pagesComponent} onComponent={onPagesComponent} />
          )}
        </WithOpenChapter>
      </div>
    </OwnPanel>
  )
}
