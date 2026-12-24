import { useEffect, useMemo, useState } from 'react'
import type { TimeAnchor, TimeCycle, TimeLeap, TimeSystem, TimeUnit, TimeUnitKind } from '../../../api/types'
import type { WriterWorkspace } from './useWriterWorkspace'
import { AnchorIcon, CalendarIcon, ChevronDownIcon, ChevronUpIcon, PlusIcon } from '../../icons'
import { DeleteControl } from './shared'
import { TIME_PRESETS, WEEKDAY_NAMES, dropAnchorsTo } from './timeSystem'
import { TimePicker } from './TimePicker'
import { formatValues, patternOf, positionOf, sampleValues, startOf } from '../../../lib/calendar'

// The project's time systems (Setting and Timeline ST9; docs/requirements/setting-timeline-v1.md, Time systems), on the Timeline element's pane.
// Each is a calendar: its units from the largest to the smallest, each holding so many of the next (a named unit's names each their own number:
// the months' days), leap rules, weekdays, the smallest unit a moment is told apart by, the id's pattern, and how long its smallest unit is in the
// project's base unit (an hour), so calendars running side by side (Earth's beside Venus's) meet at one anchor and are compared. Every time in the
// project is given in one of them; the selector starts in the first.

const KIND_LABEL: Partial<Record<TimeUnitKind, string>> = { number: 'Numbered', named: 'Named' }
const TOKEN = /\{([A-Za-z0-9_-]+)(?::([^}]*))?\}/g

const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`

// A unit's name, for "Hours in a day".
export function plural(label: string): string {
  const l = label.trim() || 'unit'
  if (/um$/i.test(l)) return `${l.slice(0, -2)}a`
  if (/[^aeiou]y$/i.test(l)) return `${l.slice(0, -1)}ies`
  if (/(s|x|ch|sh)$/i.test(l)) return `${l}es`
  return `${l}s`
}
const lower = (label: string) => label.trim().toLowerCase() || 'unit'

// The pattern as the writer reads it: a unit by its name ({year}, {month:#}), not its id; and back.
const keyOf = (u: TimeUnit) => u.label.toLowerCase().replace(/[^a-z0-9]+/g, '') || u.id
export const patternShown = (s: TimeSystem): string =>
  (s.pattern ?? '').replace(TOKEN, (all, id: string, opt?: string) => { const u = s.units.find(x => x.id === id); return u ? `{${keyOf(u)}${opt !== undefined ? `:${opt}` : ''}}` : all })
export const patternSaved = (s: TimeSystem, text: string): string =>
  text.replace(TOKEN, (all, key: string, opt?: string) => {
    const u = s.units.find(x => x.id === key) ?? s.units.find(x => keyOf(x) === key.toLowerCase())
    return u ? `{${u.id}${opt !== undefined ? `:${opt}` : ''}}` : all
  })

// A length in the base unit, written as the writer would ("1/60" of an hour, "24"), and read back.
export function readLength(text: string): number | null {
  const t = text.trim()
  const frac = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(t)
  const n = frac ? Number(frac[1]) / Number(frac[2]) : /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}
export function showLength(n: number): string {
  if (n > 0 && n < 1 && Math.abs(1 / n - Math.round(1 / n)) < 1e-9) return `1/${Math.round(1 / n)}`
  return String(Number(n.toFixed(6)))
}

// A whole number typed in a box: none when it is blank.
const whole = (v: string): number | null => { const n = parseInt(v, 10); return v.trim() === '' || !Number.isFinite(n) ? null : n }

// A text kept as it is typed, saved when it reads (a length, the pattern).
function Typed({ value, read, onSave, label, placeholder, className }: {
  value: string; read: (t: string) => boolean; onSave: (t: string) => void; label: string; placeholder?: string; className?: string
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <input
      className={className ?? 'wrField'} aria-label={label} value={text} placeholder={placeholder}
      onChange={e => { setText(e.target.value); if (read(e.target.value)) onSave(e.target.value) }}
      onBlur={() => { if (!read(text)) setText(value) }}
    />
  )
}

// The systems a system's anchors pass through go round to it.
function goesRound(systems: TimeSystem[], s: TimeSystem): boolean {
  const seen = new Set<string>()
  for (let cur: TimeSystem | undefined = s; cur?.anchor; cur = systems.find(x => x.id === cur!.anchor!.system)) {
    if (seen.has(cur.id)) return true
    seen.add(cur.id)
  }
  return false
}

function UnitRow({ system, index, onUnit, onMove, onRemove }: {
  system: TimeSystem
  index: number
  onUnit: (patch: Partial<TimeUnit>, immediate?: boolean) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  const u = system.units[index]
  const next = system.units[index + 1]
  const named = u.kind === 'named'
  const holds = u.holds ?? null
  return (
    <div className="wrTimeUnit" role="group" aria-label={u.label || 'A unit'}>
      <span className="wrTimeUnitMove">
        <button type="button" aria-label="Move up" title="Move up" disabled={index === 0} onClick={() => onMove(-1)}><ChevronUpIcon size={12} /></button>
        <button type="button" aria-label="Move down" title="Move down" disabled={index === system.units.length - 1} onClick={() => onMove(1)}><ChevronDownIcon size={12} /></button>
      </span>
      <input className="wrTitleField" value={u.label} placeholder="Unit name (Year, Day...)" aria-label="Unit name" onChange={e => onUnit({ label: e.target.value })} />
      <select className="wrTimeKind" value={named ? 'named' : 'number'} aria-label="Unit type" onChange={e => onUnit({ kind: e.target.value as TimeUnitKind }, true)}>
        {(['number', 'named'] as const).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
      </select>
      <DeleteControl tone="dark" message={`Remove ${u.label || 'this unit'}?`} onConfirm={onRemove} />
      <div className="wrTimeUnitMore">
        {named && (
          <input
            className="wrField wrTimeNames" value={u.names.join(', ')} aria-label={`${u.label || 'Unit'} names`}
            placeholder="Names, separated by commas (Spring, Summer, ...)"
            onChange={e => onUnit({ names: e.target.value.split(',').map(n => n.trim()).filter(Boolean) })}
          />
        )}
        {!named && (
          <label className="wrTimeNum"><span>{index === 0 ? 'Counted from' : 'Starts at'}</span>
            <input type="number" className="wrField" value={startOf(u)} aria-label={`${u.label || 'Unit'} starts at`} onChange={e => onUnit({ start: whole(e.target.value) ?? 0 })} />
          </label>
        )}
        {next && (
          <label className="wrTimeNum"><span>{plural(next.label)} in {named ? 'each' : `a ${lower(u.label)}`}</span>
            <input type="number" min={1} className="wrField" value={holds ?? ''} placeholder="-" aria-label={`${plural(next.label)} in a ${lower(u.label)}`} onChange={e => onUnit({ holds: whole(e.target.value) })} />
          </label>
        )}
        {next && named && u.names.length > 0 && u.names.length <= 60 && (
          <div className="wrTimeLengths" role="group" aria-label={`${plural(next.label)} in each ${lower(u.label)}`}>
            {u.names.map((n, k) => (
              <label key={n + k} className="wrTimeNum"><span>{n}</span>
                <input
                  type="number" min={1} className="wrField" aria-label={`${plural(next.label)} in ${n}`} placeholder={holds ? String(holds) : '-'}
                  value={u.lengths?.[k] ?? ''}
                  onChange={e => {
                    const lengths = u.names.map((_, j) => (j === k ? whole(e.target.value) : u.lengths?.[j] ?? null))
                    onUnit({ lengths: lengths.every(x => x === null) ? [] : lengths.map(x => x ?? holds ?? 1) })
                  }}
                />
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function LeapRow({ system, rule, onRule, onRemove }: { system: TimeSystem; rule: TimeLeap; onRule: (patch: Partial<TimeLeap>) => void; onRemove: () => void }) {
  const at = system.units.findIndex(u => u.id === rule.unit)
  const u = system.units[at]
  const next = system.units[at + 1]
  const num = (label: string, v: number | null | undefined, key: 'add' | 'every' | 'skip' | 'keep', need = true) => (
    <input type="number" min={need ? 1 : 0} className="wrField wrTimeSmall" aria-label={label} value={v ?? ''} placeholder="-"
      onChange={e => { const n = whole(e.target.value); onRule({ [key]: need ? Math.max(1, n ?? 1) : n && n > 0 ? n : null }) }} />
  )
  return (
    <div className="wrTimeLeap" role="group" aria-label="A leap rule">
      <select className="wrTimeKind" aria-label="Unit that leaps" value={rule.unit} onChange={e => onRule({ unit: e.target.value, name: null })}>
        {system.units.slice(0, -1).map(x => <option key={x.id} value={x.id}>{x.label || 'A unit'}</option>)}
      </select>
      {u?.kind === 'named' && (
        <select className="wrTimeKind" aria-label="Which of them" value={rule.name ?? ''} onChange={e => onRule({ name: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">every one</option>
          {u.names.map((n, k) => <option key={n + k} value={k}>{n}</option>)}
        </select>
      )}
      <span>holds</span>{num('How many more', rule.add, 'add')}<span>more {next ? lower(plural(next.label)) : ''} when the</span>
      <select className="wrTimeKind" aria-label="Counted by" value={rule.per} onChange={e => onRule({ per: e.target.value })}>
        {system.units.slice(0, Math.max(at, 0) + 1).map(x => <option key={x.id} value={x.id}>{lower(x.label)}</option>)}
      </select>
      <span>is a multiple of</span>{num('Multiple of', rule.every, 'every')}
      <span>but not of</span>{num('Not when a multiple of', rule.skip, 'skip', false)}
      <span>unless of</span>{num('Still when a multiple of', rule.keep, 'keep', false)}
      <DeleteControl tone="dark" message="Remove this leap rule?" onConfirm={onRemove} />
    </div>
  )
}

function Weekdays({ system, onCycle }: { system: TimeSystem; onCycle: (next: TimeCycle | null) => void }) {
  const c = system.cycle
  if (!c) {
    const day = system.units.find(u => /^day$/i.test(u.label)) ?? system.units[Math.min(system.units.length - 1, Math.max(0, system.units.findIndex(u => u.id === system.precision)))]
    return day ? <button type="button" className="wrSmallBtn" onClick={() => onCycle({ unit: day.id, names: [...WEEKDAY_NAMES], at: {}, index: 0 })}><PlusIcon size={13} /> Weekdays</button> : null
  }
  const known = { ...system, precision: c.unit, cycle: null }
  return (
    <div className="wrTimeCycle" role="group" aria-label="Weekdays">
      <label className="wrTimeNum"><span>Names over each</span>
        <select className="wrTimeKind" aria-label="Weekdays run over" value={c.unit} onChange={e => onCycle({ ...c, unit: e.target.value, at: {} })}>
          {system.units.map(u => <option key={u.id} value={u.id}>{lower(u.label)}</option>)}
        </select>
      </label>
      <input className="wrField wrTimeNames" aria-label="Weekday names" value={c.names.join(', ')} placeholder="Names, separated by commas"
        onChange={e => onCycle({ ...c, names: e.target.value.split(',').map(n => n.trim()).filter(Boolean), index: 0 })} />
      <span>On</span>
      <TimePicker systems={[known]} value={{ system: system.id, values: c.at }} label="A day whose weekday is known" placeholder="A day" onChange={m => onCycle({ ...c, at: m?.values ?? {} })} />
      <span>it was</span>
      <select className="wrTimeKind" aria-label="Its weekday" value={c.index} onChange={e => onCycle({ ...c, index: Number(e.target.value) })}>
        {c.names.map((n, k) => <option key={n + k} value={k}>{n}</option>)}
      </select>
      <DeleteControl tone="dark" message="Take the weekdays away?" onConfirm={() => onCycle(null)} />
    </div>
  )
}

function Anchor({ system, systems, onAnchor }: { system: TimeSystem; systems: TimeSystem[]; onAnchor: (next: TimeAnchor | null) => void }) {
  const others = systems.filter(s => s.id !== system.id)
  if (others.length === 0) return <p className="wrHint">With one calendar there is nothing to anchor it to.</p>
  const a = system.anchor
  if (!a) {
    return (
      <div className="wrTimeAnchor">
        <span className="wrHint">Not anchored: its first {lower(system.units[0]?.label ?? 'unit')} starts where the others start.</span>
        <button type="button" className="wrSmallBtn" onClick={() => onAnchor({ system: others[0].id, at: {}, equals: {} })}><AnchorIcon size={13} /> Anchor it</button>
      </div>
    )
  }
  const other = others.find(s => s.id === a.system) ?? others[0]
  return (
    <div className="wrTimeAnchor" role="group" aria-label={`Where ${system.name || 'it'} meets another calendar`}>
      <TimePicker systems={[system]} value={{ system: system.id, values: a.at }} label={`A moment in ${system.name || 'this calendar'}`} placeholder="A moment" onChange={m => onAnchor({ ...a, at: m?.values ?? {} })} />
      <span>is</span>
      <TimePicker systems={[other]} value={{ system: other.id, values: a.equals }} label={`The same moment in ${other.name || 'the other'}`} placeholder="A moment" onChange={m => onAnchor({ ...a, equals: m?.values ?? {} })} />
      <span>in</span>
      <select className="wrTimeKind" aria-label="Anchored to" value={other.id} onChange={e => onAnchor({ system: e.target.value, at: a.at, equals: {} })}>
        {others.map(s => <option key={s.id} value={s.id}>{s.name || 'A calendar'}</option>)}
      </select>
      <DeleteControl tone="dark" message="Take the anchor away?" onConfirm={() => onAnchor(null)} />
      {goesRound(systems, system) && <p className="wrTimeSays wrTimeSays--problem" role="alert">Its anchors go round in a circle: take one of them away.</p>}
    </div>
  )
}

export function SystemCard({ system, systems, base, first, canDelete, onChange, onDelete, onFirst }: {
  system: TimeSystem
  systems: TimeSystem[]
  // The project's base unit (an hour).
  base: string
  first: boolean
  canDelete: boolean
  onChange: (next: TimeSystem, immediate: boolean) => void
  onDelete: () => void
  onFirst: () => void
}) {
  const units = system.units
  const set = (patch: Partial<TimeSystem>, immediate = false) => onChange({ ...system, ...patch }, immediate)
  const setUnit = (index: number, patch: Partial<TimeUnit>, immediate = false) =>
    set({ units: units.map((u, i) => (i === index ? { ...u, ...patch } : u)) }, immediate)
  function move(index: number, by: -1 | 1) {
    const to = index + by
    if (to < 0 || to >= units.length) return
    const next = [...units]
    ;[next[index], next[to]] = [next[to], next[index]]
    set({ units: next }, true)
  }
  // A unit taken away takes what goes by it (its leap rules, the weekdays over it, the precision).
  function remove(index: number) {
    const gone = units[index].id
    set({
      units: units.filter((_, j) => j !== index),
      leaps: (system.leaps ?? []).filter(r => r.unit !== gone && r.per !== gone),
      cycle: system.cycle?.unit === gone ? null : system.cycle ?? null,
      precision: system.precision === gone ? null : system.precision ?? null,
    }, true)
  }
  const leaps = system.leaps ?? []
  const smallest = units[units.length - 1]
  const sample = units.length > 0 ? formatValues(system, sampleValues(system)) : ''
  const placeable = units.length > 0 && !Number.isNaN(positionOf(systems, { system: system.id, values: {} }))

  return (
    <div className="wrCardPanel wrTimeSystem">
      <div className="wrCardPanelHead">
        <span className="wrKindBadge">{first ? 'first calendar' : 'calendar'}</span>
        <input className="wrTitleField" value={system.name} placeholder="Calendar name" aria-label="Calendar name" onChange={e => set({ name: e.target.value })} />
        {!first && <button type="button" className="wrIconBtn" aria-label="Make it the first calendar" title="Make it the first calendar (the selector starts in it)" onClick={onFirst}><ChevronUpIcon size={14} /></button>}
        {canDelete && <DeleteControl tone="dark" message={`Delete ${system.name || 'this calendar'}? Times given in it are kept but cannot be placed.`} onConfirm={onDelete} />}
      </div>

      <div className="wrLabel">Units, largest to smallest</div>
      <div className="wrTimeUnits">
        {units.length === 0 && <p className="wrMuted">No units yet. Add one.</p>}
        {units.map((u, i) => <UnitRow key={u.id} system={system} index={i} onUnit={(patch, immediate) => setUnit(i, patch, immediate)} onMove={by => move(i, by)} onRemove={() => remove(i)} />)}
      </div>
      <div className="wrTimeSystemFoot">
        <button type="button" className="wrSmallBtn" onClick={() => set({ units: [...units.map((u, i) => (i === units.length - 1 && !u.holds ? { ...u, holds: 10 } : u)), { id: newId('unit'), label: '', kind: 'number', names: [], start: 1 }] }, true)}>
          <PlusIcon size={13} /> Unit
        </button>
      </div>

      {units.length > 0 && (
        <div className="wrTimeGrid">
          <label className="wrTimeNum"><span>Told apart to the</span>
            <select className="wrTimeKind" aria-label="Precision" value={system.precision && units.some(u => u.id === system.precision) ? system.precision : smallest.id} onChange={e => set({ precision: e.target.value === smallest.id ? null : e.target.value }, true)}>
              {units.map(u => <option key={u.id} value={u.id}>{lower(u.label)}</option>)}
            </select>
          </label>
          <label className="wrTimeNum"><span>One {lower(smallest.label)} is</span>
            <Typed className="wrField wrTimeSmall" label={`${smallest.label || 'The smallest unit'} in ${plural(base)}`} value={showLength(system.baseLength ?? 1)} read={t => readLength(t) !== null} onSave={t => set({ baseLength: readLength(t)! })} />
            <span>{lower(plural(base))}</span>
          </label>
        </div>
      )}

      {units.length > 1 && (
        <>
          <div className="wrLabel">Leap rules</div>
          <div className="wrTimeLeaps">
            {leaps.length === 0 && <p className="wrMuted">None: every {lower(units[0].label)} is as long as the next.</p>}
            {leaps.map((r, k) => (
              <LeapRow key={k} system={system} rule={r}
                onRule={patch => set({ leaps: leaps.map((x, j) => (j === k ? { ...x, ...patch } : x)) })}
                onRemove={() => set({ leaps: leaps.filter((_, j) => j !== k) }, true)} />
            ))}
          </div>
          <div className="wrTimeSystemFoot">
            <button type="button" className="wrSmallBtn" onClick={() => {
              const unit = units.slice(0, -1).find(u => u.kind === 'named') ?? units[units.length - 2]
              set({ leaps: [...leaps, { unit: unit.id, name: null, add: 1, per: units[0].id, every: 4, skip: null, keep: null }] }, true)
            }}><PlusIcon size={13} /> Leap rule</button>
          </div>
        </>
      )}

      {units.length > 0 && (
        <>
          <div className="wrLabel">Weekdays</div>
          <Weekdays system={system} onCycle={cycle => set({ cycle }, true)} />
          <div className="wrLabel">The id</div>
          <div className="wrTimePattern">
            <Typed className="wrField" label="The id's pattern" value={patternShown(system)} placeholder={patternShown({ ...system, pattern: patternOf({ ...system, pattern: '' }) })} read={() => true} onSave={t => set({ pattern: patternSaved(system, t) })} />
            <p className="wrHint">
              Units by name in braces: {'{year}'}, {'{month}'} (or {'{month:#}'} as a number, {'{month:abbr}'} cut short), {'{day:00}'} (two digits), {'{hour:12}'} with {'{hour:ampm}'}, {'{weekday}'}.
            </p>
            {sample && <p className="wrTimeSays">Reads: {sample}</p>}
          </div>
          <div className="wrLabel">Anchor</div>
          <Anchor system={system} systems={systems} onAnchor={anchor => set({ anchor }, true)} />
          {!placeable && <p className="wrTimeSays wrTimeSays--problem">Its times cannot be put beside the other calendars&rsquo; until its anchors are fixed.</p>}
        </>
      )}
    </div>
  )
}

// A new calendar for the project: from a preset (by its key), or blank (null), with an id no other calendar has.
export function newSystem(systems: TimeSystem[], preset: string | null): TimeSystem {
  let id = newId('sys')
  while (systems.some(s => s.id === id)) id = newId('sys')
  if (preset === null) return { id, name: 'New calendar', units: [{ id: newId('unit'), label: 'Day', kind: 'number', names: [], start: 1 }], baseLength: 24 }
  const p = TIME_PRESETS.find(x => x.key === preset) ?? TIME_PRESETS[0]
  return p.build(id)
}

export default function TimeSystemEditor({ w }: { w: WriterWorkspace }) {
  const systems = useMemo(() => w.activeProject?.settings.timeSystems ?? [], [w.activeProject?.settings.timeSystems])
  const base = w.activeProject?.settings.timeBase || 'hour'
  const [preset, setPreset] = useState(TIME_PRESETS[0].key)
  const replace = (index: number, next: TimeSystem, immediate: boolean) => w.updateTimeSystems(systems.map((s, i) => (i === index ? next : s)), immediate)
  const addSystem = (blank: boolean) => w.updateTimeSystems([...systems, newSystem(systems, blank ? null : preset)], true)
  return (
    <div className="wrTimeSystems">
      <div className="wrCardPanel">
        <div className="wrCardPanelHead"><CalendarIcon size={16} /><strong>Time systems</strong></div>
        <p className="wrHint">
          The project&rsquo;s calendars. Every time in the project (a scene&rsquo;s, a plotpoint&rsquo;s, a Time field&rsquo;s, a span&rsquo;s ends) is given in one of
          them, unit by unit; the selector starts in the first. Several can run side by side: each says how long its smallest unit is in {lower(plural(base))},
          and where it meets another (its anchor), so their times are put in one order.
        </p>
        <div className="wrTimeAdd">
          <select value={preset} aria-label="Start from" onChange={e => setPreset(e.target.value)}>
            {TIME_PRESETS.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
          <button type="button" className="wrSmallBtn" onClick={() => addSystem(false)}><PlusIcon size={13} /> Add calendar</button>
          <button type="button" className="wrSmallBtn" onClick={() => addSystem(true)}><PlusIcon size={13} /> Blank calendar</button>
        </div>
      </div>
      {systems.map((s, i) => (
        <section key={s.id} className="wrTimeSysEntry" aria-label={s.name || 'Untitled calendar'}>
          <SystemCard
            system={s} systems={systems} base={base} first={i === 0} canDelete={systems.length > 1}
            onChange={(next, immediate) => replace(i, next, immediate)}
            onDelete={() => w.updateTimeSystems(dropAnchorsTo(systems.filter((_, j) => j !== i), s.id), true)}
            onFirst={() => w.updateTimeSystems([s, ...systems.filter((_, j) => j !== i)], true)}
          />
        </section>
      ))}
    </div>
  )
}
