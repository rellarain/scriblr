import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { CloseIcon, SearchIcon } from '../../../../icons'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import { useDraftsHere, useNotesHere, useShelfMarks } from '../draft/DraftsProvider'
import { useAssigning } from '../plot/assignTool'
import { textsOf } from '../scratch/MakeInto'
import { revisionsOf } from '../scratch/revisions'
import { searchShelf, type Found } from './searchShelf'

// The search of the open shelf: one box over the plot, the outline, the draft and the notes. A result opens its place. The up and down keys go through the results.
export default function ShelfSearch({ w, onOpen, onClose }: { w: WriterWorkspace; onOpen: (found: Found, query: string) => void; onClose: () => void }) {
  const ix = useAssigning()!.index, drafts = useDraftsHere(), notes = useNotesHere(), { passages, flags } = useShelfMarks()
  const [query, setQuery] = useState('')
  const asked = useDeferredValue(query)
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null)
  const from = useRef(document.activeElement as HTMLElement | null)
  useEffect(() => { input.current?.focus() }, [])
  // Every text is read once the search opens, so it finds what is in chapters not looked at yet.
  const { need, status } = drafts
  const chapters = useMemo(() => [...new Set(textsOf(ix).flatMap(t => (t.at.momentId ? t.at.chapterId : [])))], [ix])
  useEffect(() => { need(chapters) }, [chapters, need])
  const reading = chapters.some(id => status(id) === 'loading' || status(id) === undefined)
  const revisions = useMemo(() => revisionsOf(ix, w.plotNodeById, passages, flags.flags), [ix, w.plotNodeById, passages, flags.flags])
  const groups = searchShelf(asked, { ix, plot: w.plotNodeById, body: drafts.body, notes: notes.list, revisions })
  const close = () => { onClose(); from.current?.focus?.({ preventScroll: true }) }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const list = [input.current!, ...(box.current?.querySelectorAll<HTMLElement>('.bkResult') ?? [])], at = list.indexOf(document.activeElement as HTMLElement)
    list[Math.max(0, Math.min(list.length - 1, at + by))]?.focus()
  }
  return (
    <div ref={box} className="bkSearch" role="dialog" aria-label="Search the project" onKeyDown={keys}>
      <div className="bkRow"><label className="bkFind bkGrow"><SearchIcon size={14} /><input ref={input} aria-label="Search the plot, the outline, the draft and the notes" placeholder="Search everything in this project" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); box.current?.querySelector<HTMLElement>('.bkResult')?.click() } }} /></label>
        <button type="button" className="bkIcon" aria-label="Close the search" title="Close" onClick={close}><CloseIcon size={14} /></button></div>
      {asked.trim().length >= 2 && (
        <div className="bkResults">
          {groups.map(g => (
            <section key={g.name} className="bkStack bkStack--close" aria-label={g.name}><span className="bkLab">{g.name}</span>
              {g.results.map(r => (
                <button key={r.key} type="button" className="bkResult" onClick={() => onOpen(r.open, asked.trim())}><b className="bkClip">{r.text.slice(0, r.at)}<mark>{r.text.slice(r.at, r.at + r.length)}</mark>{r.text.slice(r.at + r.length)}</b><span>{r.where}</span></button>
              ))}
              {g.more > 0 && <span className="bkSoft">And {g.more} more. Add a word to narrow it.</span>}
            </section>
          ))}
          {groups.length === 0 && <p role="status">{reading ? 'Reading the draft\u2026' : `Nothing has \u201c${asked.trim()}\u201d in it.`}</p>}
        </div>
      )}
    </div>
  )
}
