import type { ReactNode } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import BookScope from '../BookScope'
import LevelPanel from '../levels/LevelPanel'
import { Placeholder } from '../shared'
import { nearestOfKind } from '../outlineTree'
import { nodeLabel } from '../plotTree'
import { BagIcon, EyeIcon } from '../../../icons'
import { useStoredState } from '../storage'
import { WithWorkspaceChapter, type OpenChapter } from './openChapter'
import { DraftNav, type DraftPick } from './DraftNav'
import { DraftCards } from './DraftCards'
import { BookFreeDraft, ProjectFreeDraft } from './FreeDrafts'
import { PlotPane, chapterPlotlines } from './PlotPane'
import { chapterHasDraft } from './draftModel'
import { PublishControl } from '../PublishControl'
import { V2_FEATURES } from '../../../../features'

// The Draft console (the four consoles, R5: wui-v1.md, The four consoles): three panes. The outline pane picks what the page shows (a book's free
// draft, a chapter's page, or the project's free draft); the page, in the book's colours, shows the chapter's acts, scenes and moments as faint
// nested boxes (each moment's box is where it is typed; a scene's or a moment's box takes a dropped plotpoint, a sentence a pin) with the chapter's
// free draft after them; and the plot pane holds the chapter's plotlines and their plotpoints to drag, drawn only while it has some. With no
// outline at all, the page is the project's free draft, whole, with Make chapters. Its facts and settings are in the project's Settings (Draft),
// and its Undo and Save in the level's header (the draft text, when the Draft is the console last used).

// A page on paper: its book's colours and its chapter's (the book's own, for a book's free draft; the project's, for the project's free draft or a
// chapter outside any book), with the plot pane (`aside`) beside the text, a shade deeper.
function Sheet({ w, book, chapter, aside = null, children }: { w: WriterWorkspace; book: OutlineNode | null; chapter?: OutlineNode; aside?: ReactNode; children: ReactNode }) {
  const node = chapter ?? book
  const panel = (
    <LevelPanel
      level="draft" size="max" headerless title={node ? nodeLabel(node) : 'Free draft'} className="wrConsoleLevel wrDraftPageLevel"
      hue={node ? w.levelHueOf(node) : w.projectHue} tint={chapter ? w.levelTintOf(chapter) : undefined} fill={chapter ? w.levelFillOf(chapter) : undefined}
      onPromote={() => {}} onSetSize={() => {}}
    >
      <div className="wrPage wrPage--chapter wrDraftSheet">
        <div className="wrDraftSheetScroll">{children}</div>
        {aside}
      </div>
    </LevelPanel>
  )
  return book ? <BookScope book={book} code={w.levelHueOf(book)} flow>{panel}</BookScope> : panel
}

function ChapterHeading({ w, chapter, open, hasDraft, items, onItems }: { w: WriterWorkspace; chapter: OutlineNode; open: OpenChapter; hasDraft: boolean; items: boolean; onItems: () => void }) {
  const number = w.activeBookChapters.findIndex(c => c.id === chapter.id) + 1
  return (
    <header className="wrDraftSheetHead">
      <div>
        <span className="wrPageKicker">{number > 0 ? `Chapter ${number}` : 'Chapter'}</span>
        <h2 className="wrChapterTitle">{chapter.title.trim() || 'Untitled chapter'}</h2>
        {chapter.synopsis?.trim() && <p className="wrChapterSynopsis">{chapter.synopsis}</p>}
      </div>
      {/* The chapter's items, at the foot of the plot pane; and its formatted copy, the Review console's (once there is draft text to read). */}
      <span className="wrDraftSheetTools">
      <button
        type="button" className={`wrSheetBtn${items ? ' wrSheetBtn--on' : ''}`} aria-label="Items in this chapter" aria-pressed={items}
        title={items ? 'Hide the chapter’s items' : 'The chapter’s items: who has each, and the names spotted in the text'} onClick={onItems}
      >
        <BagIcon size={16} />
      </button>
      <button
        type="button" className="wrSheetBtn" disabled={!hasDraft} aria-label="Review"
        title={hasDraft ? 'Review: the chapter as a reader sees it' : 'Write some draft text to review it'} onClick={w.showPreview}
      >
        <EyeIcon size={16} />
      </button>
      {/* Publishing is held back for a later version (V2_FEATURES): what is saved is published, so any waiting edit lands first. */}
      {V2_FEATURES && (
        <PublishControl
          disabled={!hasDraft} busy={open.pubs.publishing}
          title={hasDraft ? 'Publish this chapter' : 'Write some draft text to publish it'}
          onPublish={async () => { await Promise.all([w.saveNow(), open.draft.flush()]); await open.pubs.publish() }}
        />
      )}
      </span>
    </header>
  )
}

export function DraftConsole({ w }: { w: WriterWorkspace }) {
  return <WithWorkspaceChapter w={w}>{open => <DraftTool w={w} open={open} />}</WithWorkspaceChapter>
}

function DraftTool({ w, open }: { w: WriterWorkspace; open: OpenChapter }) {
  const chapter = w.activeChapter
  const [items, setItems] = useStoredState<boolean>('scriblr.writer.draft.items', false)
  const freeBook = open.freeKind === 'book' && open.freeKey ? w.outlineNodes.find(n => n.id === open.freeKey && n.kind === 'book') ?? null : null
  const projectFree = open.freeKind === 'project' && open.freeKey ? open.freeKey : null
  const outlined = w.outlineNodes.some(n => !(n.parentId === null && n.freeDraft))
  const picked: DraftPick | null = open.freeKind && open.freeKey
    ? { kind: open.freeKind, id: open.freeKey }
    : chapter ? { kind: 'chapter', id: chapter.id } : null
  const onPick = (pick: DraftPick) => {
    if (pick.kind === 'chapter') {
      open.setFreePick(null)
      w.selectChapter(pick.id)
    } else {
      open.setFreePick({ kind: pick.kind, id: pick.id })
    }
  }

  let page: ReactNode
  if (projectFree) {
    page = <Sheet w={w} book={null}><ProjectFreeDraft w={w} id={projectFree} draft={open.free} /></Sheet>
  } else if (freeBook) {
    page = <Sheet w={w} book={freeBook}><BookFreeDraft w={w} book={freeBook} draft={open.free} /></Sheet>
  } else if (chapter) {
    // A chapter is opened with its book (selectChapter); a chapter outside any book (not made by the Writer) shows on the project's paper.
    const book = w.activeBook ?? nearestOfKind(w.outlineNodes, chapter.id, 'book') ?? null
    const body = (
      <>
        <ChapterHeading w={w} chapter={chapter} open={open} hasDraft={chapterHasDraft(open.draft.bodies)} items={items} onItems={() => setItems(v => !v)} />
        {open.draft.error && <p className="wrPageError" role="alert">{open.draft.error}</p>}
        <DraftCards key={chapter.id} w={w} chapter={chapter} draft={open.draft} />
      </>
    )
    const pane = items || chapterPlotlines(w, chapter).length > 0 ? <PlotPane w={w} chapter={chapter} bodies={open.draft.bodies} items={items} /> : null
    page = <Sheet w={w} book={book} chapter={chapter} aside={pane}>{body}</Sheet>
  } else {
    page = <Placeholder title="Draft" body="Pick a chapter in the outline pane to draft it, or a book to draft freely for it." />
  }

  return (
    <div className="wrDraftConsole">
      <div className={`wrDraftTool${outlined ? '' : ' wrDraftTool--free'}`}>
        {outlined && <DraftNav w={w} picked={picked} onPick={onPick} />}
        <div className="wrDraftPageCol">{page}</div>
      </div>
    </div>
  )
}

export default DraftConsole
