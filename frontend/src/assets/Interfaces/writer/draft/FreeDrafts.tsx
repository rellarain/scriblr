import { useMemo, useRef, useState } from 'react'
import type { OutlineNode } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { putMomentDraft } from '../../../../api/draftFetch'
import { SplitParagraphIcon } from '../../../icons'
import type { ChapterDraft } from './openChapter'
import { countWords, formatWords } from '../wordCount'
import { nodeLabel } from '../plotTree'
import { MomentDraft } from './MomentDraft'
import { useStyleAids } from './useStyleAids'
import { hasHeadings, splitAtHeadings } from './makeChapters'

// The free drafts that are not a chapter's (the four consoles, R5: wui-v1.md, The four consoles): a book's, not tied to any chapter of it, and the
// project's, the whole page while there is no outline. Each is a `freeDraft` moment, made with the first text typed: a book's under the book, its
// text kept under the book's id; the project's at the root, its text kept under its own id (useWriterWorkspace's addOutlineNode takes the id).
// The project's has Make chapters: a book with a chapter for each of its headings, each part that chapter's free draft (makeChapters.ts).
// Their text is the project level's (draft/openChapter.tsx: `free`), so the header's Save and Undo act on it.

const newFreeId = () => `free-${Math.random().toString(36).slice(2, 10)}`

function FreeText({ w, label, placeholder, ownerId, momentId, value, onChange }: {
  w: WriterWorkspace; label: string; placeholder: string; ownerId: string; momentId: string; value: string; onChange: (text: string) => void
}) {
  const [aids] = useStyleAids()
  return (
    <div className="wrFreeArea">
      <MomentDraft
        momentId={momentId} label={label} placeholder={placeholder} value={value} onChange={onChange} aids={aids}
        tools={null} destinations={[]} chapterId={ownerId} pins={[]} onPin={() => {}}
      />
      <span className="wrWordCount">{formatWords(countWords(value))}</span>
      {w.saveStatus.error && <p className="wrPageError" role="alert">{w.saveStatus.error}</p>}
    </div>
  )
}

// A book's free draft: notes and passages for the book, not tied to any chapter.
export function BookFreeDraft({ w, book, draft }: { w: WriterWorkspace; book: OutlineNode; draft: ChapterDraft }) {
  const node = w.outlineNodes.find(n => n.parentId === book.id && n.freeDraft)
  // Made with the first text typed; its id is kept until it shows up in the tree, so fast typing cannot make two.
  const madeRef = useRef<string | null>(null)
  if (node) madeRef.current = node.id
  const type = (text: string) => {
    const id = madeRef.current ?? w.addOutlineNode(book.id, 'moment', { freeDraft: true, order: -1 })
    madeRef.current = id
    draft.setBody(id, text)
  }
  const id = node?.id ?? madeRef.current
  return (
    <div className="wrDraftPage" aria-label={`${nodeLabel(book)}: its free draft`}>
      <h2 className="wrDraftPageTitle">{nodeLabel(book)} · free draft</h2>
      <p className="wrPageMuted">Not tied to any chapter: notes, passages and scraps for the book.</p>
      <FreeText w={w} label={`${nodeLabel(book)} free draft`} placeholder="Draft freely for this book…" ownerId={book.id} momentId={id ?? `${book.id}-free`} value={id ? draft.bodies[id] ?? '' : ''} onChange={type} />
    </div>
  )
}

// The project's free draft, while there is no outline: one page, split into a book's chapters at its headings (Make chapters).
// `id` is known before the node is made (openChapter.tsx), so its text is kept under it from the first key.
export function ProjectFreeDraft({ w, id, draft }: { w: WriterWorkspace; id: string; draft: ChapterDraft }) {
  const body = draft.bodies[id] ?? ''
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const parts = useMemo(() => splitAtHeadings(body), [body])
  const type = (text: string) => {
    if (!w.outlineNodes.some(n => n.id === id)) w.addOutlineNode(null, 'moment', { id, freeDraft: true, order: -1 })
    draft.setBody(id, text)
  }
  async function makeChapters() {
    const projectId = w.activeProjectId
    if (!projectId || parts.length === 0) return
    setBusy(true)
    setError(null)
    try {
      await draft.flush()
      const chapters = parts.map((p, i) => ({ title: p.title || (i === 0 ? '' : `Chapter ${i + 1}`), momentId: newFreeId() }))
      const { chapterIds } = w.addBookOfChapters(w.activeProject?.title ?? '', chapters)
      await Promise.all(chapterIds.map((chapterId, i) => putMomentDraft(projectId, chapterId, chapters[i].momentId, parts[i].body)))
      // The project's free draft is spent: its text is in the chapters now, each part saved before the moment goes.
      w.deleteOutlineNode(id)
      if (chapterIds[0]) w.openChapter(chapterIds[0])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The chapters could not be made')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="wrDraftPage" aria-label="The project's free draft">
      <div className="wrMakeChapters">
        <SplitParagraphIcon size={14} />
        <span>No outline yet: this is the project’s free draft. Headings (a line starting with #) split it into chapters.</span>
        <button
          type="button" className="wrSheetBtn wrSheetBtn--text wrSheetBtn--main" disabled={busy || !hasHeadings(body)}
          title={hasHeadings(body) ? `A book with ${parts.length} ${parts.length === 1 ? 'chapter' : 'chapters'}, one for each part` : 'Start a line with # to make a heading'}
          onClick={() => void makeChapters()}
        >
          Make chapters
        </button>
      </div>
      {error && <p className="wrPageError" role="alert">{error}</p>}
      <FreeText w={w} label="Project free draft" placeholder="Draft freely, no outline needed…" ownerId={id} momentId={id} value={body} onChange={type} />
    </div>
  )
}
