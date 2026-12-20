import { useState } from 'react'
import { CheckIcon, FlagIcon, PlusIcon, TrashIcon } from '../../../icons'
import type { FlagType } from '../../../../api/types'
import { FLAG_TYPES, flagLabel } from '../review/flagKinds'
import type { useRevisionFlags } from '../useRevisionFlags'

export type Flags = ReturnType<typeof useRevisionFlags>
// The open revision flags on a node of the plot or the outline, each with its note, to resolve or take away; and a new one.
export default function NodeFlags({ flags, tree, nodeId, label }: { flags: Flags; tree: 'plot' | 'outline'; nodeId: string; label: string }) {
  const here = flags.flags.filter(f => f.scope === 'node' && f.tree === tree && f.nodeId === nodeId && !f.resolvedAt)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<FlagType>('review')
  const [note, setNote] = useState('')
  const add = () => { void flags.add({ scope: 'node', type: kind, note: note.trim(), tree, nodeId }); setOpen(false); setNote('') }
  return (
    <div className="bkStack bkFlags">
      {here.map(f => (
        <div key={f.id} className="bkRow">
          <FlagIcon size={14} /><span className="bkGrow"><b>{flagLabel(f.type)}</b>{f.note && <> {f.note}</>}</span>
          <button type="button" className="bkIcon" aria-label={`Resolve the flag ${flagLabel(f.type)}`} title="Resolved" onClick={() => void flags.resolve(f.id, '')}><CheckIcon size={14} /></button>
          <button type="button" className="bkIcon" aria-label={`Delete the flag ${flagLabel(f.type)}`} title="Delete the flag" onClick={() => void flags.remove(f.id)}><TrashIcon size={14} /></button>
        </div>
      ))}
      {open ? (
        <form className="bkRow bkRow--wrap" onSubmit={e => { e.preventDefault(); add() }}>
          <select className="bkShort" aria-label="What to do" value={kind} onChange={e => setKind(e.target.value as FlagType)}>{FLAG_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
          <input className="bkGrow" aria-label="Note" placeholder="What to change" maxLength={500} value={note} onChange={e => setNote(e.target.value)} autoFocus />
          <button type="submit" className="bkBtn bkBtn--main">Add</button><button type="button" className="bkBtn" onClick={() => setOpen(false)}>Cancel</button>
        </form>
      ) : <div><button type="button" className="bkBtn" aria-label={`Flag ${label} for revision`} onClick={() => setOpen(true)}><PlusIcon size={13} /> Flag</button></div>}
      {flags.error && <p role="alert">{flags.error}</p>}
    </div>
  )
}
