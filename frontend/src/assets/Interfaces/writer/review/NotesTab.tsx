import { useState } from 'react'
import type { FlagType } from '../../../../api/types'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { useRevisionFlags } from '../useRevisionFlags'
import { FlagIcon } from '../../../icons'
import { FLAG_HINT, FLAG_TYPES } from './flagKinds'
import { FlagList } from './FlagList'
import { NOTES_LABEL, notesFor, type NotesKind } from './flagModel'
import { canOpen, openFlag } from './openFlag'

// A Review "revisions/notes" tab (the four consoles, R8): the flags of one kind under the level picked (the project, a book, a chapter), open first,
// then resolved, each to open where it is, edit, resolve or reopen. The project's own tab also takes a new flag on the project as a whole (what the
// old Flag tool's "Flag the project" did); every other flag is made in the formatted copy, on its text or on what holds it.

const EMPTY: Record<NotesKind, string> = {
  project: 'No flags on the project as a whole.',
  plot: 'No flags on the plot yet: flag a plotpoint or a plotline from a chapter’s formatted copy.',
  series: 'No flags on a series yet.',
  book: 'No flags on this book yet: flag it from one of its chapters’ formatted copy.',
  arc: 'No flags on this book’s arcs yet.',
  chapter: 'No flags on this chapter yet: flag it from its formatted copy.',
  act: 'No flags on this chapter’s acts yet.',
  scene: 'No flags on this chapter’s scenes yet.',
  moment: 'No flags on this chapter’s moments yet.',
  draft: 'No flags on this chapter’s draft yet: click a sentence in its formatted copy (with the Flag tool) to flag it.',
}

function ProjectFlagForm({ onAdd }: { onAdd: (type: FlagType, note: string) => void }) {
  const [type, setType] = useState<FlagType>('review')
  const [note, setNote] = useState('')
  return (
    <div className="wrNote4Add" role="group" aria-label="Flag the project">
      <select className="wrNote4Kind" aria-label="Kind of flag" value={type} onChange={e => setType(e.target.value as FlagType)}>
        {FLAG_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
      </select>
      <input className="wrNote4Note" aria-label="Note on the project" placeholder={FLAG_HINT[type]} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
      <button type="button" className="wrNote4Btn wrNote4Btn--main" onClick={() => { onAdd(type, note.trim()); setNote('') }}><FlagIcon size={14} /><span>Flag the project</span></button>
    </div>
  )
}

export function NotesTab({ w, kind, under }: { w: WriterWorkspace; kind: NotesKind; under: { kind: 'project' } | { kind: 'book' | 'chapter'; id: string } }) {
  const revision = useRevisionFlags(w.activeProjectId, true, { undoable: true })
  const flags = notesFor(revision.flags, w, kind, under)
  const actions = {
    update: (id: string, body: { type?: FlagType; note?: string }) => void revision.update(id, body),
    resolve: (id: string, outcome: string) => void revision.resolve(id, outcome),
    reopen: (id: string) => void revision.reopen(id),
    remove: (id: string) => void revision.remove(id),
  }
  return (
    <section className="wrNotesTab" aria-label={`${NOTES_LABEL[kind]} revisions/notes`}>
      {kind === 'project' && <ProjectFlagForm onAdd={(type, note) => void revision.add({ scope: 'project', type, note })} />}
      {revision.error && <p className="wrError" role="alert">{revision.error}</p>}
      <FlagList flags={flags} trees={w} actions={actions} onOpen={f => openFlag(w, f)} openable={canOpen} empty={EMPTY[kind]} label={`${NOTES_LABEL[kind]} flags`} />
    </section>
  )
}

export default NotesTab
