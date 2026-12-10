import { useMemo, useState } from 'react'
import type { TimeSystem, TimeUnit, TimeUnitKind } from '../../../api/types'
import type { WriterWorkspace } from './useWriterWorkspace'
import { ChevronDownIcon, LinkIcon, PlusIcon } from '../../icons'
import { DeleteControl } from './shared'
import { STANDARD_SYSTEM_ID, TIME_PRESETS, dropLinksTo, formatTime, formatUnit, linkOf, linkable, standardSystem, systemForBook } from './timeSystem'
import { timelineBooks } from './shelf/timeline'

// The Project Editor: the project's time systems. A system is an ordered list
// of units, largest to smallest (Year > Month > Day > Time, or Week > Day...),
// each a number, a named list (months, seasons) or a clock time. A book picks
// a system for its scenes' Time (Book editor); scenes sort by comparing units
// from the first to the last. Standard date & time is the default.

const KIND_LABEL: Record<TimeUnitKind, string> = { number: 'Number', named: 'Named list', clock: 'Time of day' }

const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`

// A sample value so the preview shows how a scene's Time would read.
function sampleValue(system: TimeSystem): Record<string, number> {
  const out: Record<string, number> = {}
  for (const u of system.units) out[u.id] = u.kind === 'clock' ? 570 : u.kind === 'named' ? Math.min(2, Math.max(0, u.names.length - 1)) : 3
  return out
}

export function SystemCard({ system, canDelete, onChange, onDelete }: {
  system: TimeSystem
  canDelete: boolean
  onChange: (next: TimeSystem, immediate: boolean) => void
  onDelete: () => void
}) {
  const setUnit = (index: number, patch: Partial<TimeUnit>, immediate = false) =>
    onChange({ ...system, units: system.units.map((u, i) => (i === index ? { ...u, ...patch } : u)) }, immediate)

  function move(index: number, by: -1 | 1) {
    const to = index + by
    if (to < 0 || to >= system.units.length) return
    const units = [...system.units]
    ;[units[index], units[to]] = [units[to], units[index]]
    onChange({ ...system, units }, true)
  }

  return (
    <div className="wrCardPanel wrTimeSystem">
      <div className="wrCardPanelHead">
        <span className="wrKindBadge">time system</span>
        <input
          className="wrTitleField" value={system.name} placeholder="System name" aria-label="Time system name"
          onChange={e => onChange({ ...system, name: e.target.value }, false)}
        />
        {canDelete && <DeleteControl tone="dark" message={`Delete ${system.name || 'this system'}?`} onConfirm={onDelete} />}
      </div>

      <div className="wrLabel">Units, largest to smallest</div>
      <div className="wrTimeUnits">
        {system.units.length === 0 && <p className="wrMuted">No units yet. Add one.</p>}
        {system.units.map((u, i) => (
          <div key={u.id} className="wrTimeUnit">
            <span className="wrTimeUnitMove">
              <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ChevronDownIcon size={12} className="wrFlip" /></button>
              <button type="button" aria-label="Move down" disabled={i === system.units.length - 1} onClick={() => move(i, 1)}><ChevronDownIcon size={12} /></button>
            </span>
            <input
              className="wrTitleField" value={u.label} placeholder="Unit name (Day, Week...)" aria-label="Unit name"
              onChange={e => setUnit(i, { label: e.target.value })}
            />
            <select
              className="wrTimeKind" value={u.kind} aria-label="Unit type"
              onChange={e => setUnit(i, { kind: e.target.value as TimeUnitKind }, true)}
            >
              {(Object.keys(KIND_LABEL) as TimeUnitKind[]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
            <DeleteControl
              tone="dark" message={`Remove ${u.label || 'this unit'}?`}
              onConfirm={() => onChange({ ...system, units: system.units.filter((_, j) => j !== i) }, true)}
            />
            {u.kind === 'named' && (
              <input
                className="wrTitleField wrTimeNames" value={u.names.join(', ')} aria-label={`${u.label} names`}
                placeholder="Names, separated by commas (Spring, Summer, ...)"
                onChange={e => setUnit(i, { names: e.target.value.split(',').map(n => n.trim()).filter(Boolean) })}
              />
            )}
          </div>
        ))}
      </div>
      <div className="wrTimeSystemFoot">
        <button
          type="button" className="wrSmallBtn"
          onClick={() => onChange({ ...system, units: [...system.units, { id: newId('unit'), label: '', kind: 'number', names: [] }] }, true)}
        >
          <PlusIcon size={13} /> Unit
        </button>
        <span className="wrOutlineMeta">Example: {formatTime(system, sampleValue(system)) || 'no units yet'}</span>
      </div>
    </div>
  )
}

// A new system for the project: from a preset (by its key), or blank (null), with an id no other system has.
export function newSystem(systems: TimeSystem[], preset: string | null): TimeSystem {
  const base: TimeSystem = preset === null
    ? { id: '', name: 'New time system', units: [{ id: newId('unit'), label: 'Day', kind: 'number', names: [] }] }
    : (TIME_PRESETS.find(p => p.key === preset) ?? TIME_PRESETS[0]).build()
  let id = base.id || newId('sys')
  while (systems.some(s => s.id === id)) id = newId('sys')
  return { ...base, id }
}

// Linking a system's largest unit to another's ("Year 412 is Year 1871 in Standard date & time"), so the Timeline puts their chapters in one
// order (out of the Outline console's Time systems tile since the four consoles' R4).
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

// A system's link, and the books dated in it.
function SystemLink({ system, systems, dates, onSave }: { system: TimeSystem; systems: TimeSystem[]; dates: string[]; onSave: (next: TimeSystem[]) => void }) {
  const [linking, setLinking] = useState(false)
  const link = linkOf(systems, system)
  const other = link ? systems.find(x => x.id === link.systemId) : undefined
  return (
    <div className="wrTimeSysLinks">
      <p className="wrHint">{dates.length > 0 ? `Dates ${dates.join(', ')}` : 'No book is dated in it'}</p>
      {link && other && system.units[0] && other.units[0] ? (
        <div className="wrTimeSysLink">
          <LinkIcon size={14} />
          <span>{formatUnit(system.units[0], link.at)} is {formatUnit(other.units[0], link.equals)} in {other.name}</span>
          <button type="button" className="wrSmallBtn" onClick={() => setLinking(true)}>Change</button>
          <button type="button" className="wrSmallBtn" onClick={() => onSave(systems.map(x => (x.id === system.id ? { ...x, link: null } : x)))}>Unlink</button>
        </div>
      ) : (
        <div className="wrTimeSysLink">
          <span>{linkable(system) ? 'Not linked: in an order of its own' : 'Its largest unit is not a number, so it cannot be linked'}</span>
          {linkable(system) && !linking && <button type="button" className="wrSmallBtn" onClick={() => setLinking(true)}><LinkIcon size={13} /> Link</button>}
        </div>
      )}
      {linking && linkable(system) && <LinkForm system={system} systems={systems} onSave={next => { onSave(next); setLinking(false) }} onCancel={() => setLinking(false)} />}
    </div>
  )
}

export default function TimeSystemEditor({ w }: { w: WriterWorkspace }) {
  const systems = useMemo(() => w.activeProject?.settings.timeSystems ?? [], [w.activeProject?.settings.timeSystems])
  const books = useMemo(() => timelineBooks(w.outlineNodes, systems), [w.outlineNodes, systems])
  const [preset, setPreset] = useState(TIME_PRESETS[0].key)

  const replace = (index: number, next: TimeSystem, immediate: boolean) =>
    w.updateTimeSystems(systems.map((s, i) => (i === index ? next : s)), immediate)

  const addSystem = (blank: boolean) => w.updateTimeSystems([...systems, newSystem(systems, blank ? null : preset)], true)

  return (
    <div className="wrTimeSystems">
      <div className="wrCardPanel">
        <div className="wrCardPanelHead"><strong>Time</strong></div>
        <p className="wrHint">
          Scenes have a Time that orders the story. Define how it is structured: a system is a list of units from the largest
          to the smallest (for example Year, Month, Day, Time of day, or Week and Day). A book chooses the system its scenes use;
          scenes are ordered by comparing units from the first to the last. Link a system's largest unit to another's to put their
          chapters in one order on the Timeline.
        </p>
        <div className="wrTimeAdd">
          <select value={preset} aria-label="Start from" onChange={e => setPreset(e.target.value)}>
            {TIME_PRESETS.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
          <button type="button" className="wrSmallBtn" onClick={() => addSystem(false)}><PlusIcon size={13} /> Add system</button>
          <button type="button" className="wrSmallBtn" onClick={() => addSystem(true)}><PlusIcon size={13} /> Blank system</button>
        </div>
      </div>
      {systems.map((s, i) => (
        <section key={s.id} className="wrTimeSysEntry" aria-label={s.name || 'Untitled system'}>
          <SystemCard
            system={s} canDelete={systems.length > 1}
            onChange={(next, immediate) => replace(i, next, immediate)}
            onDelete={() => w.updateTimeSystems(dropLinksTo(systems.filter((_, j) => j !== i), s.id), true)}
          />
          <SystemLink
            system={s} systems={systems} onSave={next => w.updateTimeSystems(next, true)}
            dates={books.filter(b => systemForBook(systems, b.node).id === s.id).map(b => b.label)}
          />
        </section>
      ))}
    </div>
  )
}
