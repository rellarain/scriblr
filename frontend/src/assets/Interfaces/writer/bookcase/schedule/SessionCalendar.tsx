import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { dueDays } from '../../../../../lib/backlog'
import { slotTime } from '../../../../../lib/facets'
import { addDays } from '../../../../../lib/projection'
import { addUnits } from '../../../../../lib/recurrence'
import type { WeekStart } from '../../../../../lib/scheduleCalendar'
import { dragJustEnded } from '../../../../../components/tiles/tileDragBus'
import { fillColorCss } from '../../../../../theme/bookColors'
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../../../../icons'
import { useStoredState } from '../../storage'
import { followPointer } from '../followPointer'
import SessionPanel from './SessionPanel'
import type { PlanDesk, Session } from './usePlanDesk'
import { useSessionEditor } from './useSessionEditor'

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const say = (date: string, o: Intl.DateTimeFormatOptions) => utc(date).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })
const sinceStart = (date: string, start: WeekStart) => (start === 'monday' ? (utc(date).getUTCDay() + 6) % 7 : utc(date).getUTCDay())

// The sessions of a week or a month, each in its project's colour, and what falls due on each day. A session opens to be changed under the days; it is moved to
// another day by dragging it there (or by its Day).
export default function SessionCalendar({ desk, hueOf }: { desk: PlanDesk; hueOf: (ownerId: string) => number | null }) {
  const [view, setView] = useStoredState<'week' | 'month'>('scriblr.writer.bookcase.calendar', 'week')
  const [weekStart] = useStoredState<WeekStart>('scriblr.weekStart', 'monday')
  const [cursor, setCursor] = useState<string | null>(null)
  const at = cursor ?? desk.today
  const editor = useSessionEditor(desk)
  const [over, setOver] = useState<string | null>(null)
  const grid = useRef<HTMLDivElement>(null)

  const first = view === 'week' ? at : `${at.slice(0, 8)}01`
  const from = addDays(first, -sinceStart(first, weekStart))
  const weeks = view === 'week' ? 1 : Math.ceil((sinceStart(first, weekStart) + utc(addDays(addUnits(first, 1, 'month'), -1)).getUTCDate()) / 7)
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i))
  const to = days[days.length - 1]
  const { sessions, owners, today } = desk
  const held = useMemo(() => sessions(from, to), [sessions, from, to])
  const due = useMemo(() => {
    const map = new Map<string, Array<{ key: string; label: string; ownerId: string }>>()
    const add = (day: string | null | undefined, key: string, label: string, ownerId: string) => { if (day && day >= from && day <= to) map.set(day, [...(map.get(day) ?? []), { key, label, ownerId }]) }
    for (const [day, marks] of dueDays(owners, from, to, today)) for (const [i, m] of marks.entries()) if (m.kind === 'task') add(day, `task${i}`, m.label, m.ownerId)
    for (const o of owners) {
      for (const g of o.planner.goals) add(g.deadline, g.id, 'Goal due', o.id)
      for (const p of o.planner.phases) { add(p.start, `${p.id}s`, `${p.title || 'Phase'} starts`, o.id); if (p.end !== p.start) add(p.end, `${p.id}e`, `${p.title || 'Phase'} ends`, o.id) }
    }
    return map
  }, [owners, from, to, today])

  const step = (by: 1 | -1) => setCursor(view === 'week' ? addDays(at, by * 7) : addUnits(first, by, 'month'))
  const title = view === 'month' ? say(first, { month: 'long', year: 'numeric' }) : days.includes(today) ? 'This week' : `${say(from, { day: 'numeric', month: 'short' })} to ${say(to, { day: 'numeric', month: 'short' })}`
  const dayAt = (x: number, y: number) => {
    for (const el of grid.current?.querySelectorAll<HTMLElement>('[data-day]') ?? []) { const r = el.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el.dataset.day! }
    return null
  }
  const drag = (e: PointerEvent, s: Session) => {
    if (e.button !== 0) return
    let target: string | null = null
    followPointer(e, (dx, dy, ev) => { if (Math.hypot(dx, dy) < 6) return; target = dayAt(ev.clientX, ev.clientY); setOver(target) }, commit => { setOver(null); if (commit && target) editor.move(s, target) })
  }
  const addTo = desk.owners.find(o => o.projectId)?.id ?? desk.owners[0]?.id

  return (
    <div className="bkStack">
      <div className="bkRow bkRow--wrap">
        <h3 className="bkLab">{title}</h3>
        <button type="button" className="bkIcon" aria-label={`The ${view} before`} title={`The ${view} before`} onClick={() => step(-1)}><ChevronLeftIcon size={16} /></button>
        <button type="button" className="bkBtn" disabled={days.includes(today)} onClick={() => setCursor(null)}>Today</button>
        <button type="button" className="bkIcon" aria-label={`The ${view} after`} title={`The ${view} after`} onClick={() => step(1)}><ChevronRightIcon size={16} /></button>
        <span className="bkGrow" />
        <div className="bkSeg" role="group" aria-label="Show">{(['week', 'month'] as const).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v === 'week' ? 'Week' : 'Month'}</button>)}</div>
        {addTo && <button type="button" className="bkBtn" onClick={() => editor.create(addTo, days.includes(today) ? today : from)}><PlusIcon size={14} /> Session</button>}
      </div>
      <div ref={grid} className={`bkDays bkDays--${view}`}>
        {days.map(day => {
          const name = say(day, { weekday: 'long', day: 'numeric', month: 'long' })
          return (
            <section key={day} data-day={day} aria-label={name} className={['bkDay', day === today && 'bkDay--now', over === day && 'bkDay--over', view === 'month' && day.slice(0, 7) !== first.slice(0, 7) && 'bkDay--out'].filter(Boolean).join(' ')}>
              <div className="bkDayHead"><b>{say(day, view === 'week' ? { weekday: 'short', day: 'numeric' } : { day: 'numeric' })}</b>{addTo && <button type="button" className="bkIcon" aria-label={`Add a session on ${name}`} title="Add a session" onClick={() => editor.create(addTo, day)}><PlusIcon size={12} /></button>}</div>
              {held.filter(s => s.date === day).map(s => {
                const hue = hueOf(s.ownerId), text = s.title.trim() || 'Untitled session'
                return (
                  <button
                    key={`${s.ownerId}${s.shiftId}`} type="button" className={hue === null ? 'bkEv' : 'bkEv bkEv--hued'} style={hue === null ? undefined : { '--c': fillColorCss(hue) } as CSSProperties}
                    aria-label={`${text}, ${slotTime(s.startSlot)}, ${desk.owner(s.ownerId)?.label ?? ''}`} title={`${text}, ${slotTime(s.startSlot)} to ${slotTime(s.endSlot)}`}
                    aria-pressed={editor.editing?.orig.id === s.shiftId && editor.editing.occurrence === s.date} onPointerDown={e => drag(e, s)} onClick={() => { if (!dragJustEnded()) editor.open(s) }}
                  >
                    <b>{slotTime(s.startSlot)}</b> {text}
                  </button>
                )
              })}
              {(due.get(day) ?? []).map(d => <span key={`${d.ownerId}${d.key}`} className="bkDue" title={`${d.label} (${desk.owner(d.ownerId)?.label ?? ''})`}>{d.label}</span>)}
            </section>
          )
        })}
      </div>
      <SessionPanel key={editor.editing ? `${editor.editing.orig.id}${editor.editing.occurrence}` : 'none'} desk={desk} editor={editor} />
    </div>
  )
}
