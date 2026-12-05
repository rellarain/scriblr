import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { Planner, Shift } from '../lib/facets'
import { addDays } from '../lib/projection'
import { editShift, type EditScope } from '../lib/shiftEdit'
import { ROLE_COLOR, ROLE_HUES } from '../theme/zoneLooks'
import { saveSchedule } from '../support/supportStores'
import type { ScheduleBlock } from '../support/supportTypes'
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, ForwardIcon, PlusIcon, TrashIcon } from '../assets/icons'
import { saveBlocks } from './calendarStore'
import {
  KINDS_OF, KIND_LABEL, ROLE_LABEL, SLOTS_A_DAY, blockEntries, editBlock, helperEntries, hoursOf, lanesOf, mondayOf, planEntries, readingDues,
  removeBlock, slotOfTime, timeOfSlot, weekDays, weeklyOn, writingEntries,
  type BlockKind, type CalendarRole, type Entry, type RoleBlock, type RoleKey,
} from './roleCalendar'
import { ACCOUNT_OWNER, useRoleSources } from './useRoleSources'
import '../feedback/feedback.scss'
import './roleSchedule.scss'

// The Schedule console (UUI U5): one week (or one day) of the roles it is given, as a calendar. UUI shows and edits every role; each interface's
// own Schedule shows and edits its own (the Reader reading, Learning learning, HUI helper time, AUI admin work; the Writer keeps its Agenda).
// A block opens beside the calendar to be changed, every field applied as it is set; a block that repeats asks which days a change is for.

const HOUR_PX = 28
const SLOT_PX = HOUR_PX / 6
const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayName = (d: string, long = false) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, long ? { weekday: 'long', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric' })
const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`
const roleVars = (role: RoleKey): CSSProperties => ({ '--rs-role': `color-mix(in srgb, hsl(${ROLE_HUES[role]} ${ROLE_COLOR.s}% ${ROLE_COLOR.l}%) ${ROLE_COLOR.mix}%, var(--ink))` }) as CSSProperties
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

type AddChoice = { role: RoleKey; kind?: BlockKind; label: string }
const ADD_CHOICES: AddChoice[] = [
  { role: 'writing', label: 'Writing session' },
  { role: 'reading', kind: 'session', label: 'Reading session' }, { role: 'reading', kind: 'club', label: 'Book club' },
  { role: 'learning', kind: 'study', label: 'Study session' }, { role: 'learning', kind: 'deadline', label: 'Learning deadline' },
  { role: 'helper', label: 'Helper shift (next week)' },
  { role: 'admin', kind: 'block', label: 'Admin block' }, { role: 'admin', kind: 'deadline', label: 'Admin deadline' },
]

function Scope({ value, onChange }: { value: EditScope; onChange: (s: EditScope) => void }) {
  const items: Array<[EditScope, string]> = [['this', 'This day'], ['following', 'This and following'], ['all', 'Every day']]
  return (
    <div className="rsSeg" role="group" aria-label="Change which days">
      {items.map(([k, label]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  )
}

// The day, start and end of an entry, applied as they are set.
function Times({ date, startSlot, endSlot, allDay, onChange }: { date: string; startSlot: number; endSlot: number; allDay: boolean; onChange: (p: { date?: string; startSlot?: number; endSlot?: number }) => void }) {
  return (
    <div className="rsTimes">
      <label className="rsField"><span>Day</span><input className="fbField" type="date" value={date} onChange={e => e.target.value && onChange({ date: e.target.value })} /></label>
      {!allDay && (
        <>
          <label className="rsField"><span>From</span><input className="fbField" type="time" step={600} value={timeOfSlot(startSlot)} onChange={e => { const s = slotOfTime(e.target.value); if (s < endSlot) onChange({ startSlot: s }) }} /></label>
          <label className="rsField"><span>To</span><input className="fbField" type="time" step={600} value={timeOfSlot(endSlot === SLOTS_A_DAY ? 0 : endSlot)} onChange={e => { const s = slotOfTime(e.target.value) || SLOTS_A_DAY; if (s > startSlot) onChange({ endSlot: s }) }} /></label>
        </>
      )}
    </div>
  )
}

// A text field that applies when it is left (or Enter), not on each key.
function TextField({ label, value, onCommit, multiline }: { label: string; value: string; onCommit: (v: string) => void; multiline?: boolean }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const commit = () => { if (text !== value) onCommit(text) }
  return (
    <label className="rsField">
      <span>{label}</span>
      {multiline
        ? <textarea className="fbField" rows={3} value={text} onChange={e => setText(e.target.value)} onBlur={commit} />
        : <input className="fbField" value={text} onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }} />}
    </label>
  )
}

function BlockEditor({ entry, blocks, onError, onClose }: { entry: Entry; blocks: RoleBlock[]; onError: (e: string | null) => void; onClose: () => void }) {
  const src = entry.source as Extract<Entry['source'], { kind: 'block' }>
  const b = blocks.find(x => x.id === src.blockId)
  const [scope, setScope] = useState<EditScope>('this')
  if (!b) return null
  const save = (next: RoleBlock[]) => void saveBlocks(next).then(onError)
  const patch = (p: { title?: string; date?: string; startSlot?: number; endSlot?: number }) => save(editBlock(blocks, b.id, entry.date, p, scope, () => newId('blk')))
  const whole = (p: Partial<RoleBlock>) => save(blocks.map(x => (x.id === b.id ? { ...x, ...p } : x)))
  const days = b.recurrence?.kind === 'weekly' ? b.recurrence.days : []
  return (
    <>
      {src.repeats && <Scope value={scope} onChange={setScope} />}
      <label className="rsField">
        <span>Kind</span>
        <select className="fbSelect" value={b.kind} onChange={e => {
          const kind = e.target.value as BlockKind
          whole(kind === 'deadline' ? { kind, allDay: true, startSlot: 0, endSlot: SLOTS_A_DAY } : { kind, allDay: false, ...(b.allDay ? { startSlot: 54, endSlot: 60 } : {}) })
        }}>
          {KINDS_OF[b.role].map(k => <option key={k} value={k}>{KIND_LABEL[b.role][k]}</option>)}
        </select>
      </label>
      <TextField label="Title" value={entry.title === (KIND_LABEL[b.role][b.kind] ?? '') ? '' : entry.title} onCommit={title => patch({ title })} />
      <Times date={entry.date} startSlot={entry.startSlot} endSlot={entry.endSlot} allDay={b.allDay} onChange={patch} />
      <div className="rsField" role="group" aria-label="Repeats on">
        <span>Repeats</span>
        <div className="rsChips">
          {WEEKDAYS.map((d, i) => (
            <button key={d} type="button" className="rsChip" aria-pressed={days.includes(i)} onClick={() => whole({ recurrence: weeklyOn(days.includes(i) ? days.filter(x => x !== i) : [...days, i], b.date) })}>{d}</button>
          ))}
        </div>
      </div>
      <TextField label="Note" value={b.note} multiline onCommit={note => whole({ note })} />
      <div className="rsButtons">
        {src.repeats && <button type="button" className="fbIconBtn" onClick={() => { save(removeBlock(blocks, b.id, entry.date)); onClose() }}><TrashIcon size={14} /> Remove this day</button>}
        <button type="button" className="fbIconBtn" onClick={() => { save(removeBlock(blocks, b.id, null)); onClose() }}><TrashIcon size={14} /> {src.repeats ? 'Remove every day' : 'Remove'}</button>
      </div>
    </>
  )
}

function ShiftEditor({ entry, planner, onSave, onClose }: { entry: Entry; planner: Planner; onSave: (p: Planner) => void; onClose: () => void }) {
  const src = entry.source as Extract<Entry['source'], { kind: 'shift' }>
  const s = planner.shifts.find(x => x.id === src.shiftId)
  const [scope, setScope] = useState<EditScope>('this')
  if (!s) return null
  const replace = (next: Shift[]) => onSave({ ...planner, shifts: planner.shifts.flatMap(x => (x.id === s.id ? next : [x])) })
  const patch = (p: { title?: string; date?: string; startSlot?: number; endSlot?: number }) => replace(editShift(s, entry.date, p, scope, () => newId('sh')))
  return (
    <>
      {src.repeats && <Scope value={scope} onChange={setScope} />}
      <TextField label="Title" value={s.overrides[entry.date]?.title ?? s.title} onCommit={title => patch({ title })} />
      <Times date={entry.date} startSlot={entry.startSlot} endSlot={entry.endSlot} allDay={false} onChange={patch} />
      <p className="fbMuted">Its facet, target and what it is about are set in the Writer’s Agenda.</p>
      <div className="rsButtons">
        <button type="button" className="fbIconBtn" onClick={() => window.dispatchEvent(new CustomEvent('scriblr:open-notice', { detail: { page: 'writer', target: 'schedule', label: 'Open the Writer' } }))}><ForwardIcon size={14} /> Open the Writer</button>
        {src.repeats && <button type="button" className="fbIconBtn" onClick={() => { replace([{ ...s, skipped: [...s.skipped, entry.date] }]); onClose() }}><TrashIcon size={14} /> Remove this day</button>}
        <button type="button" className="fbIconBtn" onClick={() => { replace([]); onClose() }}><TrashIcon size={14} /> {src.repeats ? 'Remove every day' : 'Remove'}</button>
      </div>
    </>
  )
}

function HelperEditor({ entry, next, allotment, onError, onClose }: { entry: Entry; next: ScheduleBlock[]; allotment: number | null; onError: (e: string | null) => void; onClose: () => void }) {
  const src = entry.source as Extract<Entry['source'], { kind: 'helper' }>
  if (src.week === 'this') return <p className="fbMuted">This week is fixed. Next week’s helper time is set here, within the hours the Office allots.</p>
  const b = next.find(x => x.day === src.day)
  if (!b) return null
  const total = next.reduce((n, x) => n + x.hours, 0)
  const cap = allotment ?? 0
  const set = (patch: Partial<ScheduleBlock> | null) => {
    const blocks = patch ? next.map(x => (x.day === b.day ? { ...x, ...patch } : x)) : next.filter(x => x.day !== b.day)
    void saveSchedule(blocks).then(ok => onError(ok ? null : 'The helper time could not be saved.'))
    if (!patch) onClose()
  }
  return (
    <>
      <div className="rsTimes">
        <label className="rsField"><span>Starts</span>
          <select className="fbSelect" value={b.start} onChange={e => set({ start: Number(e.target.value) })}>
            {Array.from({ length: 24 - b.hours + 1 }, (_, h) => <option key={h} value={h}>{h}:00</option>)}
          </select>
        </label>
        <label className="rsField"><span>Hours</span>
          <select className="fbSelect" value={b.hours} onChange={e => set({ hours: Number(e.target.value) })}>
            {Array.from({ length: Math.min(12, 24 - b.start) }, (_, i) => i + 1).filter(h => total - b.hours + h <= cap).map(h => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
      </div>
      <Allotment total={total} allotment={allotment} />
      <div className="rsButtons"><button type="button" className="fbIconBtn" onClick={() => set(null)}><TrashIcon size={14} /> Remove the day</button></div>
    </>
  )
}

function Allotment({ total, allotment }: { total: number; allotment: number | null }) {
  if (allotment === null) return <p className="fbMuted">{total} hours next week.</p>
  return (
    <div className="rsAllot">
      <span className="fbMuted">Within the Office’s allotment: {total} of {allotment} hours next week</span>
      <span className="rsMeter" role="progressbar" aria-label="Helper hours next week" aria-valuemin={0} aria-valuemax={allotment} aria-valuenow={total}><i style={{ width: `${Math.min(100, (total / Math.max(1, allotment)) * 100)}%` }} /></span>
    </div>
  )
}

export default function RoleSchedule({ roles, label }: { roles: RoleKey[]; label: string }) {
  const { calendar, reader, plan, me, writing } = useRoleSources(roles)
  const [monday, setMonday] = useState(() => mondayOf(today()))
  const [view, setView] = useState<'week' | 'day'>('week')
  const [day, setDay] = useState(today)
  const [shown, setShown] = useState<RoleKey[]>(roles)
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const many = roles.length > 1
  const days = view === 'week' ? weekDays(monday) : [day]
  const from = days[0]
  const to = days[days.length - 1]
  const on = (r: RoleKey) => roles.includes(r) && shown.includes(r)

  const entries = useMemo(() => {
    const out: Entry[] = []
    const own = calendar.blocks.filter(b => on(b.role))
    out.push(...blockEntries(own, from, to))
    if (on('writing')) out.push(...writingEntries(writing.owners, from, to))
    if (on('helper') && me) out.push(...helperEntries([{ week: 'this', value: me.thisWeek }, { week: 'next', value: me.nextWeek }], from, to))
    if (on('reading') && reader.reader) out.push(...readingDues(reader.reader.holdings, id => reader.bookById(id)?.title ?? 'a book', from, to))
    if (on('admin') && plan.view) out.push(...planEntries(plan.view.items, plan.view.me, from, to))
    return out
  }, [calendar.blocks, writing.owners, me, reader, plan.view, from, to, shown, roles])  // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = entries.find(e => e.id === selected) ?? null
  const hours = hoursOf(entries)
  const height = (hours.to - hours.from) * HOUR_PX

  // Helper shifts only for a person with hours allotted by the Office.
  const allotted = !!me && (me.allotment ?? 0) > 0
  const choices = ADD_CHOICES.filter(c => roles.includes(c.role) && (c.role !== 'helper' || allotted))
  async function add(choice: AddChoice) {
    const date = view === 'day' ? day : (from <= today() && today() <= to ? today() : from)
    setError(null)
    if (choice.role === 'writing') {
      const account = writing.owners.find(o => o.id === ACCOUNT_OWNER)
      if (!account) return
      const shift: Shift = { id: newId('sh'), title: '', facet: 'draft', date, startSlot: 54, endSlot: 60, targetNodeId: null, targetTree: null, target: null, recurrence: null, pauses: [], skipped: [], overrides: {} }
      setError(await writing.savePlanner(ACCOUNT_OWNER, { ...account.planner, shifts: [...account.planner.shifts, shift] }))
      setSelected(`shift:${ACCOUNT_OWNER}:${shift.id}:${date}`)
      return
    }
    if (choice.role === 'helper') {
      if (!me) return
      const nextBlocks = me.nextWeek.blocks
      const left = (me.allotment ?? 0) - nextBlocks.reduce((n, x) => n + x.hours, 0)
      const free = [0, 1, 2, 3, 4, 5, 6].find(d => !nextBlocks.some(x => x.day === d))
      if (left <= 0 || free === undefined) { setError('Next week is full: the Office’s allotment is used.'); return }
      const ok = await saveSchedule([...nextBlocks, { day: free, start: 9, hours: Math.min(4, left) }].sort((a, b) => a.day - b.day))
      if (!ok) { setError('The helper time could not be saved.'); return }
      setView('week')
      setMonday(me.nextWeek.start)
      setSelected(`helper:next:${free}`)
      return
    }
    const role = choice.role as CalendarRole
    const kind = choice.kind ?? KINDS_OF[role][0]
    const allDay = kind === 'deadline'
    const block: RoleBlock = { id: newId('blk'), role, kind, title: '', date, startSlot: allDay ? 0 : 54, endSlot: allDay ? SLOTS_A_DAY : 60, allDay, recurrence: null, pauses: [], skipped: [], overrides: {}, note: '' }
    setError(await saveBlocks([...calendar.blocks, block]))
    setSelected(`block:${block.id}:${date}`)
  }

  const move = (by: number) => {
    if (view === 'week') setMonday(m => addDays(m, by * 7))
    else setDay(d => addDays(d, by))
    setSelected(null)
  }
  const shiftOwner = chosen?.source.kind === 'shift' ? writing.owners.find(o => o.id === (chosen.source as { ownerId: string }).ownerId) : undefined

  return (
    <div className="rsConsole fbScope" aria-label={label}>
      <div className="rsBar">
        <div className="rsBarGroup">
          <button type="button" className="fbIconBtn" aria-label={view === 'week' ? 'The week before' : 'The day before'} title="Back" onClick={() => move(-1)}><ChevronLeftIcon size={14} /></button>
          <span className="rsRange">{view === 'week' ? `${dayName(from)} – ${dayName(to)}` : dayName(day, true)}</span>
          <button type="button" className="fbIconBtn" aria-label={view === 'week' ? 'The week after' : 'The day after'} title="Forward" onClick={() => move(1)}><ChevronRightIcon size={14} /></button>
          <button type="button" className="fbIconBtn" onClick={() => { setMonday(mondayOf(today())); setDay(today()); setSelected(null) }}>Today</button>
          <div className="rsSeg" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'day'} onClick={() => { setView('day'); if (day < monday || day > addDays(monday, 6)) setDay(monday) }}>Day</button>
            <button type="button" aria-pressed={view === 'week'} onClick={() => { setView('week'); setMonday(mondayOf(day)) }}>Week</button>
          </div>
        </div>
        <div className="rsBarGroup">
          {many && (
            <div className="rsRoles" role="group" aria-label="Roles shown">
              {roles.map(r => (
                <label key={r} className="rsRole" style={roleVars(r)}>
                  <input type="checkbox" checked={shown.includes(r)} onChange={e => setShown(s => (e.target.checked ? [...s, r] : s.filter(x => x !== r)))} />
                  <span className="rsDot" aria-hidden="true" />{ROLE_LABEL[r]}
                </label>
              ))}
            </div>
          )}
          {choices.length === 1
            ? <button type="button" className="fbIconBtn fbIconBtn--primary" onClick={() => void add(choices[0])}><PlusIcon size={14} /> {choices[0].label}</button>
            : choices.length > 1 && (
              <select className="fbSelect rsAdd" aria-label="Add" value="" onChange={e => { const c = choices[Number(e.target.value)]; if (c) void add(c) }}>
                <option value="">+ Add…</option>
                {choices.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}
              </select>
            )}
        </div>
      </div>
      {(error || calendar.error) && <p className="fbError" role="alert">{error ?? calendar.error}</p>}
      {roles.includes('helper') && me && !allotted && <p className="fbMuted">No helper hours are allotted to you.</p>}
      <div className="rsMain">
        <div className="rsCal" style={{ '--rs-days': days.length } as CSSProperties}>
          <span />
          {days.map(d => <span key={d} className={`rsDayHead${d === today() ? ' rsDayHead--today' : ''}`}>{dayName(d)}</span>)}
          <span className="rsDueHead">Due</span>
          {days.map(d => (
            <div key={d} className="rsAllDay">
              {entries.filter(e => e.allDay && e.date === d).map(e => (
                <button key={e.id} type="button" className="rsDue" style={roleVars(e.role)} aria-pressed={selected === e.id} aria-label={`${e.title}, ${ROLE_LABEL[e.role]}, ${dayName(d, true)}`} onClick={() => setSelected(selected === e.id ? null : e.id)}>
                  {e.title}
                </button>
              ))}
            </div>
          ))}
          <div className="rsHours" style={{ height }} aria-hidden="true">
            {Array.from({ length: hours.to - hours.from }, (_, i) => <span key={i} style={{ top: i * HOUR_PX }}>{String(hours.from + i).padStart(2, '0')}:00</span>)}
          </div>
          {days.map(d => {
            const mine = entries.filter(e => !e.allDay && e.date === d)
            const lanes = lanesOf(mine)
            return (
              <div key={d} className={`rsDay${d === today() ? ' rsDay--today' : ''}`} style={{ height, backgroundSize: `100% ${HOUR_PX}px` }}>
                {mine.map(e => {
                  const l = lanes.get(e.id) ?? { lane: 0, lanes: 1 }
                  const style = {
                    ...roleVars(e.role), top: (e.startSlot - hours.from * 6) * SLOT_PX, height: Math.max(SLOT_PX * 2, (e.endSlot - e.startSlot) * SLOT_PX - 2),
                    left: `calc(${(l.lane / l.lanes) * 100}% + 2px)`, width: `calc(${100 / l.lanes}% - 4px)`,
                  } as CSSProperties
                  return (
                    <button key={e.id} type="button" className="rsBlock" style={style} aria-pressed={selected === e.id} aria-label={`${e.title}, ${ROLE_LABEL[e.role]}, ${e.sub}, ${dayName(d, true)}`} onClick={() => setSelected(selected === e.id ? null : e.id)}>
                      <b>{e.title}</b><span>{ROLE_LABEL[e.role]} · {e.sub}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
        {chosen && (
          <aside className="rsEditor" aria-label={`The chosen ${ROLE_LABEL[chosen.role].toLowerCase()} block`} style={roleVars(chosen.role)}>
            <div className="rsEditorHead">
              <span className="rsRoleName"><span className="rsDot" aria-hidden="true" /><b>{chosen.title}</b></span>
              <button type="button" className="fbIconBtn" aria-label="Close" title="Close" onClick={() => setSelected(null)}><CloseIcon size={14} /></button>
            </div>
            <p className="fbMuted">{ROLE_LABEL[chosen.role]} · {chosen.sub} · {dayName(chosen.date, true)}</p>
            {chosen.source.kind === 'block' && <BlockEditor key={chosen.id} entry={chosen} blocks={calendar.blocks} onError={setError} onClose={() => setSelected(null)} />}
            {chosen.source.kind === 'shift' && shiftOwner && (
              <ShiftEditor key={chosen.id} entry={chosen} planner={shiftOwner.planner} onSave={p => void writing.savePlanner(shiftOwner.id, p).then(setError)} onClose={() => setSelected(null)} />
            )}
            {chosen.source.kind === 'helper' && me && <HelperEditor key={chosen.id} entry={chosen} next={me.nextWeek.blocks} allotment={me.allotment} onError={setError} onClose={() => setSelected(null)} />}
            {chosen.source.kind === 'due' && (
              <div className="rsButtons">
                <button type="button" className="fbIconBtn" onClick={() => window.dispatchEvent(new CustomEvent('scriblr:open-notice', { detail: { page: (chosen.source as { page: string }).page, target: '', label: '' } }))}>
                  <ForwardIcon size={14} /> {(chosen.source as { label: string }).label}
                </button>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
