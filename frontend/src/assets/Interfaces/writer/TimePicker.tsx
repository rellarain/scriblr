import { useEffect, useRef, useState } from 'react'
import type { TimeMoment, TimeSystem } from '../../../api/types'
import { choicesOf, fitValues, formatMoment, formatValues, isComplete, parseValues, patternOf, precisionIndex, sampleValues, weekdayOf, type Values } from '../../../lib/calendar'
import { firstSystem, hasTime } from './timeSystem'

// The time selector (Setting and Timeline ST9): wherever a time is given (a scene, a chapter's or a book's own times, a plotpoint, a Time field's
// answer, a span's ends). A button with the moment written out, opening a small dialog: the calendar first (when the project has several), then
// each unit, largest first, from what it can be there (only the days that month has), down to the calendar's precision; or the id typed in the
// calendar's pattern, read as it is typed. Set keeps it once every unit is given; Clear takes it away.

// A list of numbers is a select up to this many; past it (a year, the largest unit of anything), a number box.
const MAX_LIST = 400

export function TimePicker({ systems, value, onChange, placeholder = 'Time', label = 'Time', className, autoOpen = false, onClose }: {
  systems: TimeSystem[]
  value: TimeMoment | null | undefined
  onChange: (next: TimeMoment | null) => void
  placeholder?: string
  // What it is the time of, for its button and its dialog (Time of the scene, Start of the span ...).
  label?: string
  className?: string
  // Opened as it is shown (a moment asked for in a list of points), and told when it closes.
  autoOpen?: boolean
  onClose?: () => void
}) {
  const [open, setOpenState] = useState(autoOpen)
  const closing = useRef(onClose)
  closing.current = onClose
  const setOpen = (next: boolean | ((o: boolean) => boolean)) => setOpenState(o => { const v = typeof next === 'function' ? next(o) : next; if (o && !v) window.setTimeout(() => closing.current?.(), 0); return v })
  const wrap = useRef<HTMLDivElement>(null)
  const start = (): { system: string; values: Values } => {
    const s = value && systems.some(x => x.id === value.system) ? value.system : firstSystem(systems).id
    return { system: s, values: value && value.system === s ? { ...value.values } : {} }
  }
  const [draft, setDraft] = useState(start)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const text = hasTime(value) ? formatMoment(systems, value) : ''
  const system = systems.find(s => s.id === draft.system) ?? firstSystem(systems)
  const units = system.units.slice(0, precisionIndex(system) + 1)
  const complete = isComplete(system, draft.values)
  const weekday = weekdayOf(system, draft.values)

  function toggle() {
    if (!open) { setDraft(start()); setTyped(''); setProblem(null) }
    setOpen(o => !o)
  }
  // A unit chosen: the units below it kept where they can be (a day 31 becomes 30 in a shorter month).
  function setUnit(id: string, v: number | undefined) {
    setProblem(null)
    setDraft(d => {
      const values: Values = { ...d.values }
      if (v === undefined) {
        const at = system.units.findIndex(u => u.id === id)
        for (const u of system.units.slice(at)) delete values[u.id]
        return { ...d, values }
      }
      values[id] = v
      return { ...d, values: { ...values, ...fitValues(system, values) } }
    })
  }
  function readTyped(t: string) {
    setTyped(t)
    if (!t.trim()) { setProblem(null); return }
    const r = parseValues(system, t)
    if ('values' in r) { setDraft(d => ({ ...d, values: r.values })); setProblem(null) } else setProblem(r.problem)
  }
  function keep() {
    if (!complete) return
    onChange({ system: system.id, values: fitValues(system, draft.values) })
    setOpen(false)
  }

  return (
    <div className={`wrTimeWrap${className ? ` ${className}` : ''}`} ref={wrap}>
      <button
        type="button" className={`wrSceneField wrSceneField--time wrTimeBtn${text ? '' : ' wrTimeBtn--empty'}`}
        aria-haspopup="dialog" aria-expanded={open} aria-label={text ? `${label}: ${text}` : label} title={text ? `${label}: change it` : `Give the ${label.toLowerCase()}`}
        onClick={toggle}
      >
        {text || placeholder}
      </button>
      {open && (
        <div className="wrTimePopover" role="dialog" aria-label={label}>
          {systems.length > 1 ? (
            <label className="wrTimeRow">
              <span>Calendar</span>
              <select aria-label="Calendar" value={system.id} onChange={e => { setDraft({ system: e.target.value, values: {} }); setTyped(''); setProblem(null) }}>
                {systems.map(s => <option key={s.id} value={s.id}>{s.name || 'A calendar'}</option>)}
              </select>
            </label>
          ) : <div className="wrTimePopoverTitle">{system.name}</div>}
          {units.length === 0 && <p className="wrMuted">This calendar has no units yet: give it some on the Timeline, in Time systems.</p>}
          {units.map((u, i) => {
            // A unit can be chosen once the one above it is.
            const ready = i === 0 || typeof draft.values[units[i - 1].id] === 'number'
            const c = choicesOf(system, i, draft.values)
            const v = draft.values[u.id]
            return (
              <label key={u.id} className="wrTimeRow">
                <span>{u.label}</span>
                {c && 'names' in c ? (
                  <select aria-label={u.label} disabled={!ready} value={typeof v === 'number' ? v : ''} onChange={e => setUnit(u.id, e.target.value === '' ? undefined : Number(e.target.value))}>
                    <option value="">-</option>
                    {c.names.map((n, k) => <option key={n + k} value={k}>{n}</option>)}
                  </select>
                ) : c && c.to - c.from < MAX_LIST ? (
                  <select aria-label={u.label} disabled={!ready} value={typeof v === 'number' ? v : ''} onChange={e => setUnit(u.id, e.target.value === '' ? undefined : Number(e.target.value))}>
                    <option value="">-</option>
                    {Array.from({ length: c.to - c.from + 1 }, (_, k) => c.from + k).map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                ) : (
                  <input
                    type="number" aria-label={u.label} disabled={!ready} value={typeof v === 'number' ? v : ''} placeholder="-" min={c?.from} max={c?.to}
                    onChange={e => { const n = parseInt(e.target.value, 10); setUnit(u.id, e.target.value === '' || !Number.isFinite(n) ? undefined : n) }}
                  />
                )}
              </label>
            )
          })}
          {weekday !== null && system.cycle && <p className="wrTimeSays">A {system.cycle.names[weekday]}</p>}
          <label className="wrTimeRow wrTimeRow--typed">
            <span>Or type it</span>
            <input
              type="text" aria-label="Type the time" value={typed} placeholder={formatValues(system, sampleValues(system), patternOf(system))}
              onChange={e => readTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); keep() } }}
            />
          </label>
          <p className={`wrTimeSays${problem ? ' wrTimeSays--problem' : ''}`} role="status">
            {problem ?? (complete ? formatValues(system, draft.values) : `Choose down to the ${units[units.length - 1]?.label.toLowerCase() ?? 'last unit'}`)}
          </p>
          <div className="wrTimePopoverFoot">
            <button type="button" className="wrSmallBtn wrSmallBtn--light" disabled={!hasTime(value)} onClick={() => { onChange(null); setOpen(false) }}>Clear</button>
            <button type="button" className="wrSmallBtn wrSmallBtn--light" disabled={!complete} onClick={keep}>Set</button>
          </div>
        </div>
      )}
    </div>
  )
}
