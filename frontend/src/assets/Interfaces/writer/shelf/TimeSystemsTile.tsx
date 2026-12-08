import { useMemo, useState } from 'react'
import type { TimeSystem } from '../../../../api/types'
import { LinkIcon, PencilIcon, PlusIcon } from '../../../icons'
import { SystemCard, newSystem } from '../TimeSystemEditor'
import { STANDARD_SYSTEM_ID, TIME_PRESETS, dropLinksTo, formatUnit, linkOf, linkable, standardSystem, systemForBook } from '../timeSystem'
import type { WriterWorkspace } from '../useWriterWorkspace'
import { timelineBooks } from './timeline'

// The Outline console's Time systems tile (SL7; wui-v1.md, The Shelf level's consoles): the project's time systems side by side, the built-in standard
// calendar and the project's own (two worlds, a ship's clock), each with its units, the books dated in it and its link: its largest unit counted in
// another's ("Year 412 is Year 1871 in Standard date & time"), so the Timeline puts their chapters in one order. Edit opens a system's units.

function LinkForm({ system, systems, onSave, onCancel }: { system: TimeSystem; systems: TimeSystem[]; onSave: (next: TimeSystem[]) => void; onCancel: () => void }) {
  // The systems it can be linked to: the others counted in a number, and the standard calendar even when the project has put it away.
  const targets = [
    ...systems.filter(s => s.id !== system.id && linkable(s)),
    ...(systems.some(s => s.id === STANDARD_SYSTEM_ID) ? [] : [standardSystem()]),
  ]
  const current = linkOf(systems, system)
  const [target, setTarget] = useState(current?.systemId ?? targets[0]?.id ?? '')
  const [at, setAt] = useState(String(current?.at ?? 1))
  const [equals, setEquals] = useState(String(current?.equals ?? 1))
  const other = targets.find(s => s.id === target)
  const whole = (v: string) => /^-?\d+$/.test(v.trim())
  const ready = Boolean(other) && whole(at) && whole(equals)
  const save = () => {
    if (!other || !ready) return
    const withTarget = systems.some(s => s.id === other.id) ? systems : [...systems, other]
    onSave(withTarget.map(s => (s.id === system.id ? { ...s, link: { systemId: other.id, at: Number(at), equals: Number(equals) } } : s)))
  }
  if (targets.length === 0) return <p className="wrHint">No other system counts in a number to link it to.</p>
  const top = system.units[0]
  return (
    <div className="wrTimeSysForm" role="group" aria-label={`Link ${system.name}`}>
      <label>
        <span>Linked to</span>
        <select className="wrField" value={target} onChange={e => setTarget(e.target.value)}>
          {targets.map(s => <option key={s.id} value={s.id}>{s.name}{systems.some(x => x.id === s.id) ? '' : ' (built in)'}</option>)}
        </select>
      </label>
      <label>
        <span>{top?.label || 'Unit'} in {system.name}</span>
        <input className="wrField" inputMode="numeric" value={at} onChange={e => setAt(e.target.value)} />
      </label>
      <label>
        <span>is {other?.units[0]?.label || 'unit'} in {other?.name ?? 'the other'}</span>
        <input className="wrField" inputMode="numeric" value={equals} onChange={e => setEquals(e.target.value)} />
      </label>
      <div className="wrTimeSysFormFoot">
        <button type="button" className="wrSmallBtn" disabled={!ready} onClick={save}><LinkIcon size={13} /> Link</button>
        <button type="button" className="wrSmallBtn" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

export default function TimeSystemsTile({ w }: { w: WriterWorkspace }) {
  const systems = useMemo(() => w.activeProject?.settings.timeSystems ?? [], [w.activeProject?.settings.timeSystems])
  const books = useMemo(() => timelineBooks(w.outlineNodes, systems), [w.outlineNodes, systems])
  const [editing, setEditing] = useState<string | null>(null)
  const [linking, setLinking] = useState<string | null>(null)
  const [preset, setPreset] = useState(TIME_PRESETS[0].key)
  const save = (next: TimeSystem[]) => w.updateTimeSystems(next, true)
  const add = () => {
    const made = newSystem(systems, preset)
    save([...systems, made])
    setEditing(made.id)
  }
  return (
    <div className="wrTimeSys">
      {systems.map(s => {
        const link = linkOf(systems, s)
        const other = link ? systems.find(x => x.id === link.systemId) : undefined
        const used = books.filter(b => systemForBook(systems, b.node).id === s.id).map(b => b.label)
        return (
          <section key={s.id} className="wrTimeSysCard" aria-label={s.name || 'Untitled system'}>
            <div className="wrTimeSysHead">
              <b>{s.name || 'Untitled system'}</b>
              <small>{s.id === STANDARD_SYSTEM_ID ? 'built in' : 'this project’s'}</small>
              <button type="button" className="wrIconBtn" aria-label={`Edit ${s.name || 'the system'}`} title="Edit its units" aria-expanded={editing === s.id} onClick={() => setEditing(editing === s.id ? null : s.id)}><PencilIcon size={14} /></button>
            </div>
            <p className="wrHint">{s.units.length > 0 ? s.units.map(u => u.label || 'Unnamed').join(' › ') : 'No units yet'}</p>
            <p className="wrHint">{used.length > 0 ? `Dates ${used.join(', ')}` : 'No book is dated in it'}</p>
            {link && other && s.units[0] && other.units[0] ? (
              <div className="wrTimeSysLink">
                <LinkIcon size={14} />
                <span>{formatUnit(s.units[0], link.at)} is {formatUnit(other.units[0], link.equals)} in {other.name}</span>
                <button type="button" className="wrSmallBtn" onClick={() => setLinking(s.id)}>Change</button>
                <button type="button" className="wrSmallBtn" onClick={() => save(systems.map(x => (x.id === s.id ? { ...x, link: null } : x)))}>Unlink</button>
              </div>
            ) : (
              <div className="wrTimeSysLink">
                <span>{linkable(s) ? 'Not linked: in an order of its own' : 'Its largest unit is not a number, so it cannot be linked'}</span>
                {linkable(s) && linking !== s.id && <button type="button" className="wrSmallBtn" onClick={() => setLinking(s.id)}><LinkIcon size={13} /> Link</button>}
              </div>
            )}
            {linking === s.id && linkable(s) && (
              <LinkForm system={s} systems={systems} onSave={next => { save(next); setLinking(null) }} onCancel={() => setLinking(null)} />
            )}
            {editing === s.id && (
              <SystemCard
                system={s} canDelete={systems.length > 1}
                onChange={(next, immediate) => w.updateTimeSystems(systems.map(x => (x.id === s.id ? next : x)), immediate)}
                onDelete={() => { save(dropLinksTo(systems.filter(x => x.id !== s.id), s.id)); setEditing(null) }}
              />
            )}
          </section>
        )
      })}
      <div className="wrTimeSysAdd">
        <select className="wrField" aria-label="Start from" value={preset} onChange={e => setPreset(e.target.value)}>
          {TIME_PRESETS.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
        </select>
        <button type="button" className="wrSmallBtn" onClick={add}><PlusIcon size={13} /> Time system</button>
      </div>
    </div>
  )
}
