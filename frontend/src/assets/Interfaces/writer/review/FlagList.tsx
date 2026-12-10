import { useState } from 'react'
import type { FlagType } from '../../../../api/types'
import type { RevisionFlag } from '../schedule/scheduleApi'
import { CheckIcon, CloseIcon, EyeIcon, RestoreIcon, TrashIcon } from '../../../icons'
import { FLAG_TYPES, flagLabel } from './flagKinds'
import { flagWhat, flagWhere, inOrder, type Trees } from './flagModel'

// A list of revision flags (Review's notes tabs and the formatted copy's flag pane, the four consoles R8): the open ones first, then the resolved
// with what was done. Each: its kind (changed in place), what it is on and where, its note (edited in place), and Open (where it is), Resolve (with
// what was done) or Reopen, and Delete (asked first).

export interface FlagActions {
  update: (id: string, body: { type?: FlagType; note?: string }) => void
  resolve: (id: string, outcome: string) => void
  reopen: (id: string) => void
  remove: (id: string) => void
}

function FlagRow({ f, trees, actions, onOpen }: { f: RevisionFlag; trees: Trees; actions: FlagActions; onOpen?: ((f: RevisionFlag) => void) | null }) {
  const done = f.resolvedAt !== null
  const what = flagWhat(f, trees)
  const where = flagWhere(f, trees)
  const [resolving, setResolving] = useState(false)
  const [outcome, setOutcome] = useState('')
  const [deleting, setDeleting] = useState(false)
  const resolve = () => { actions.resolve(f.id, outcome.trim()); setResolving(false) }
  return (
    <li className={`wrNote4${done ? ' wrNote4--done' : ''}`}>
      <div className="wrNote4Head">
        <select className="wrNote4Kind" aria-label={`Kind of flag on ${what}`} value={f.type} disabled={done} onChange={e => actions.update(f.id, { type: e.target.value as FlagType })}>
          {FLAG_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <b className="wrNote4What" title={what}>{what}</b>
        {where && <small className="wrNote4Where">{where}</small>}
      </div>
      {done
        ? (
          <p className="wrNote4Text">
            {f.note && <span>{f.note} · </span>}
            <span className="wrNote4Outcome">{flagLabel(f.type)} done{f.outcome ? `: ${f.outcome}` : ''}</span>
          </p>
        )
        : (
          <textarea
            key={`${f.id}:${f.note}`} className="wrNote4Note" rows={1} aria-label={`Note on ${what}`} placeholder="What to come back to" maxLength={1000} defaultValue={f.note}
            onBlur={e => { if (e.target.value !== f.note) actions.update(f.id, { note: e.target.value }) }}
          />
        )}
      {resolving && (
        <div className="wrNote4Resolve">
          <input
            className="wrNote4Note" aria-label="What was done" placeholder="What was done" maxLength={1000} autoFocus value={outcome}
            onChange={e => setOutcome(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') resolve(); if (e.key === 'Escape') setResolving(false) }}
          />
          <button type="button" className="wrNote4Btn" aria-label="Confirm resolved" title="Resolved" onClick={resolve}><CheckIcon size={14} /></button>
          <button type="button" className="wrNote4Btn" aria-label="Cancel" title="Cancel" onClick={() => setResolving(false)}><CloseIcon size={14} /></button>
        </div>
      )}
      <div className="wrNote4Tools">
        {onOpen && <button type="button" className="wrNote4Btn" aria-label={`Open ${what}`} title="Open it where it is" onClick={() => onOpen(f)}><EyeIcon size={14} /><span>Open</span></button>}
        {done
          ? <button type="button" className="wrNote4Btn" aria-label={`Reopen the flag on ${what}`} title="Open it again" onClick={() => actions.reopen(f.id)}><RestoreIcon size={14} /><span>Reopen</span></button>
          : !resolving && <button type="button" className="wrNote4Btn" aria-label={`Resolve the flag on ${what}`} title="Resolve it, with what was done" onClick={() => { setResolving(true); setOutcome('') }}><CheckIcon size={14} /><span>Resolve</span></button>}
        {deleting
          ? (
            <>
              <button type="button" className="wrNote4Btn wrNote4Btn--alert" aria-label={`Delete the flag on ${what}`} title="Delete it" onClick={() => actions.remove(f.id)}><TrashIcon size={14} /><span>Delete</span></button>
              <button type="button" className="wrNote4Btn" aria-label="Keep it" title="Keep it" onClick={() => setDeleting(false)}><CloseIcon size={14} /></button>
            </>
          )
          : <button type="button" className="wrNote4Btn" aria-label={`Delete the flag on ${what}?`} title="Delete" onClick={() => setDeleting(true)}><TrashIcon size={14} /></button>}
      </div>
    </li>
  )
}

export function FlagList({ flags, trees, actions, onOpen, openable = () => true, empty, label }: {
  flags: RevisionFlag[]
  trees: Trees
  actions: FlagActions
  onOpen?: (f: RevisionFlag) => void
  // Which flags have somewhere to open (the project's own have not).
  openable?: (f: RevisionFlag) => boolean
  empty: string
  label: string
}) {
  const { open, resolved } = inOrder(flags)
  const openOf = (f: RevisionFlag) => (onOpen && openable(f) ? onOpen : null)
  if (flags.length === 0) return <p className="wrHint">{empty}</p>
  return (
    <div className="wrNotes4" aria-label={label}>
      <h4 className="wrReviewSecHead">Open · {open.length}</h4>
      {open.length > 0 && <ul className="wrNotes4List" aria-label="Open">{open.map(f => <FlagRow key={f.id} f={f} trees={trees} actions={actions} onOpen={openOf(f)} />)}</ul>}
      {resolved.length > 0 && (
        <>
          <h4 className="wrReviewSecHead">Resolved · {resolved.length}</h4>
          <ul className="wrNotes4List" aria-label="Resolved">{resolved.map(f => <FlagRow key={f.id} f={f} trees={trees} actions={actions} onOpen={openOf(f)} />)}</ul>
        </>
      )}
    </div>
  )
}

export default FlagList
