import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { ProjectNote } from '../../../../../api/notesApi'
import { CheckIcon, RestoreIcon, SwapIcon, TrashIcon } from '../../../../icons'
import { useStoredState } from '../../storage'
import type { WriterWorkspace } from '../../useWriterWorkspace'
import type { TileMode } from '../columns'
import { useNotesHere, useShelfMarks } from '../draft/DraftsProvider'
import { useAssigning } from '../plot/assignTool'
import MakeInto from './MakeInto'
import RemovedTexts from './RemovedTexts'
import { REVISION_FILTERS, filterRevisions, revisionsOf, type Revision, type RevisionFilter } from './revisions'
import { useRemoved } from './useRemoved'
import './scratch.scss'

// The Scratchpad tile: the project's notes (jotted, read over, made into something else), and its Revisions: every note and revision on the text, the plot and the
// outline, each opening where it is. What was removed from the draft is kept beside them until it is put back or deleted.
const OLD_NOTES = 'scriblr.writer.scratchpad'
interface OldNote { title?: string; body?: string }

export default function ScratchTile({ w, mode, onOpen, show }: {
  w: WriterWorkspace
  mode: TileMode
  onOpen: (r: Revision) => void
  // A note or a list asked for from elsewhere (the search); `n` goes up with each asking.
  show: { tab: 'notes' | 'revisions'; id?: string; n: number } | null
}) {
  const notes = useNotesHere(), { passages, flags, marks } = useShelfMarks()
  const ix = useAssigning()!.index
  const [tab, setTab] = useState<'notes' | 'revisions' | 'removed'>('notes')
  const [fresh, setFresh] = useState('')
  const [making, setMaking] = useState<string | null>(null)
  const [filter, setFilter] = useState<RevisionFilter>('open')
  const [gone, setGone] = useState<{ note: ProjectNote; at: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const removed = useRemoved(w.activeProjectId, w.savedAt)
  const [old, setOld] = useStoredState<OldNote[]>(OLD_NOTES, [])
  const list = useMemo(() => revisionsOf(ix, w.plotNodeById, passages, flags.flags), [ix, w.plotNodeById, passages, flags.flags])
  const open = list.filter(r => !r.resolved).length
  const shown = filterRevisions(list, filter, ix, w.pickedId)
  const at = tab === 'removed' && removed.list.length === 0 ? 'notes' : tab

  useEffect(() => {
    if (!show) return undefined
    setTab(show.tab)
    if (show.tab === 'revisions') setFilter('open')
    const t = setTimeout(() => { const el = show.id ? box.current?.querySelector<HTMLElement>(`[data-note="${show.id}"]`) : null; el?.scrollIntoView?.({ block: 'center' }); el?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true }) }, 0)
    return () => clearTimeout(t)
  }, [show])
  useEffect(() => { if (!gone) return undefined; const t = setTimeout(() => setGone(null), 12_000); return () => clearTimeout(t) }, [gone])

  const jot = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key !== 'Enter' || !fresh.trim()) return; e.preventDefault(); notes.add(fresh.trim()); setFresh('') }
  const drop = (note: ProjectNote) => { setGone({ note, at: notes.list.findIndex(n => n.id === note.id) }); notes.remove(note.id) }
  const settle = (r: Revision) => { if (r.from === 'mark') void marks.patch(r.id, { resolved: !r.resolved }); else void (r.resolved ? flags.reopen(r.id) : flags.resolve(r.id, '')) }
  const tabs: Array<['notes' | 'revisions' | 'removed', string]> = [['notes', `Notes ${notes.list.length || ''}`], ['revisions', `Revisions ${open || ''}`], ...(removed.list.length ? [['removed', `Removed ${removed.list.length}`] as ['removed', string]] : [])]
  return (
    <div ref={box} className={mode === 'mini' ? 'bkScratch bkScratch--mini' : 'bkScratch'}>
      <div className="bkSeg bkSeg--wrap" role="group" aria-label="Lists">{tabs.map(([key, label]) => <button key={key} type="button" aria-pressed={at === key} onClick={() => setTab(key)}>{label.trim()}</button>)}</div>
      {at === 'notes' && (
        <>
          <input aria-label="New note" placeholder="Jot a note, then Enter" maxLength={300} value={fresh} onChange={e => setFresh(e.target.value)} onKeyDown={jot} />
          {old.length > 0 && (
            <div className="bkCard" role="note"><p>{old.length} {old.length === 1 ? 'note' : 'notes'} from the old Scratchpad, which was the same for every project.</p>
              <div className="bkRow bkRow--wrap"><button type="button" className="bkBtn bkBtn--main" onClick={() => { for (const n of [...old].reverse()) notes.add((n.title ?? '').slice(0, 300), n.body ?? ''); setOld([]) }}>Bring them in here</button></div></div>
          )}
          {gone && <p className="bkRow" role="status"><span className="bkGrow">Deleted {`\u201c${gone.note.title.trim() || 'a note'}\u201d`}.</span><button type="button" className="bkBtn" onClick={() => { notes.restore(gone.note, gone.at); setGone(null) }}><RestoreIcon size={13} /> Put it back</button></p>}
          {notes.status === 'error' && <div role="alert"><p>{notes.error}</p><button type="button" className="bkBtn" onClick={notes.reload}>Try again</button></div>}
          {notes.status === 'ready' && notes.list.length === 0 && <p className="bkSoft">No notes yet.</p>}
          <div className="bkNotes">
            {notes.list.map(n => {
              const name = n.title.trim() || 'this note'
              return (
                <div key={n.id} className="bkCard bkNoteCard" data-note={n.id}>
                  <input className="bkSerif" aria-label="Note title" placeholder="Title" maxLength={300} value={n.title} onChange={e => notes.edit(n.id, { title: e.target.value })} />
                  <textarea className="bkSerif" rows={mode === 'mini' ? 2 : 3} aria-label={`${name}: its words`} value={n.body} onChange={e => notes.edit(n.id, { body: e.target.value })} />
                  {n.became && <p className="bkSoft">Became: {n.became}</p>}
                  {making === n.id ? <MakeInto w={w} note={n} onClose={() => setMaking(null)} onDone={(became, keep) => { setMaking(null); if (keep) notes.edit(n.id, { became }); else drop(n) }} /> : (
                    <div className="bkRow"><button type="button" className="bkBtn" aria-label={`Make ${name} into something else`} onClick={() => setMaking(n.id)}><SwapIcon size={13} /> Make it into{'\u2026'}</button><span className="bkGrow" />
                      <button type="button" className="bkIcon" aria-label={`Delete ${name}`} title="Delete" onClick={() => drop(n)}><TrashIcon size={14} /></button></div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
      {at === 'revisions' && (
        <>
          <div className="bkChips" role="group" aria-label="Filter">{REVISION_FILTERS.map(f => <button key={f.key} type="button" className="bkBtn" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>{f.label}</button>)}</div>
          {shown.length === 0 && <p className="bkSoft">{list.length ? 'Nothing here.' : 'Highlight words in the Draft to note something on them, or flag a node of the plot or the outline.'}</p>}
          {shown.map(r => (
            <div key={r.id} className="bkCard" data-note={r.id}>
              <div className="bkRow"><b>{r.label}</b><button type="button" className="bkGrow bkClip bkWhere" disabled={r.on === 'project'} title={r.on === 'project' ? undefined : 'Open it'} onClick={() => onOpen(r)}>{r.where}</button>
                <button type="button" className="bkIcon" aria-label={`${r.resolved ? 'Reopen' : 'Resolve'}: ${r.text || r.label}`} title={r.resolved ? 'Reopen' : 'Resolved'} onClick={() => settle(r)}>{r.resolved ? <RestoreIcon size={14} /> : <CheckIcon size={14} />}</button></div>
              {r.quote && <q className="bkSerif">{r.quote.length > 140 ? `${r.quote.slice(0, 140).trimEnd()}\u2026` : r.quote}</q>}
              {r.text && <p>{r.text}</p>}
            </div>
          ))}
        </>
      )}
      {at === 'removed' && <RemovedTexts w={w} removed={removed} />}
      {(flags.error ?? marks.error) && <p role="alert">{flags.error ?? marks.error}</p>}
    </div>
  )
}
