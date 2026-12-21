import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { Pledge } from '../../api/scheduleApi'
import { clock } from '../../lib/schedule/dates'
import { pledgedOn } from '../../lib/schedule/pledge'
import { fillColorCss } from '../../theme/bookColors'
import type { Board, BoardEntry } from './board'
import { dayName, kindIcon } from './words'

interface Props {
  days: string[]
  board: Board
  /** Now, in minutes from midnight (the line on today). */
  now: number
  from: number
  to: number
  pledge: Pledge | null
  anyArea: boolean
  onOpen: (entry: BoardEntry) => void
  /** A stretch of a day dragged across: what to make there, opened beside where the pointer was let go. */
  onMake: (day: string, from: number, to: number, at: { x: number; y: number }) => void
  /** The day a day's name opens (from the week). */
  onDay?: (day: string) => void
}

const SNAP = 15
const status = (e: BoardEntry) => ['sgBlk', `sgBlk--${e.status}`, e.moved && 'sgBlk--moved'].filter(Boolean).join(' ')
const said = (e: BoardEntry) => (e.status === 'missed' ? ' · missed' : e.status === 'done' ? ' · done' : e.status === 'carried' ? ' · carried' : e.moved ? ' · moved' : '')

// The day or the week (docs/requirements/schedule-v1.md, The grid): the hours shown share the tile's height; each day has its anytime area; the
// pledged hours stand out (emphasised by the zone), the rest steps back. Dragging across a stretch of a day makes something there.
export default function DayGrid({ days, board, now, from, to, pledge, anyArea, onOpen, onMake, onDay }: Props) {
  const [sel, setSel] = useState<{ day: string; a: number; b: number } | null>(null)
  const dragging = useRef(false)
  const pct = (m: number) => ((m - from) / (to - from)) * 100
  const hours: number[] = []
  for (let h = from; h < to; h += 60) hours.push(h)
  const one = days.length === 1

  const down = (e: ReactPointerEvent<HTMLDivElement>, day: string) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.sgBlk')) return
    const col = e.currentTarget.getBoundingClientRect()
    const at = (y: number) => Math.round((from + Math.max(0, Math.min(1, (y - col.top) / Math.max(1, col.height))) * (to - from)) / SNAP) * SNAP
    const a = at(e.clientY)
    dragging.current = true
    setSel({ day, a, b: a + 30 })
    const move = (ev: PointerEvent) => { const b = at(ev.clientY); setSel({ day, a, b: b === a ? a + SNAP : b }) }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      dragging.current = false
      const b = at(ev.clientY)
      const lo = Math.min(a, b), hi = Math.max(a, b, lo + SNAP)
      setSel(null)
      onMake(day, lo, hi, { x: ev.clientX, y: ev.clientY })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div className={one ? 'sgGrid sgGrid--day' : 'sgGrid'} role="group" aria-label={one ? `The day: ${dayName(days[0], true)}` : 'The week'}>
      <div className="sgGHead">
        <div className="sgGut" />
        {days.map(day => {
          const phases = board.phases.filter(p => day >= p.span.start && day <= p.span.end)
          const stones = board.phases.flatMap(p => p.span.ms.filter(m => !m.shared && (m.reached ?? m.date) === day).map(m => ({ key: `${p.projectId}:${m.key}`, t: m.key, title: `${m.key} ${m.title}` })))
          return (
            <div key={day} className={day === board.today ? 'sgGDay sgGDay--today' : 'sgGDay'}>
              {onDay && !one ? <button type="button" className="sgDayName" onClick={() => onDay(day)} title={`Open ${dayName(day, true)}`}>{dayName(day, one)}</button> : <b>{dayName(day, one)}</b>}
              <div className="sgStrip">{phases.map(p => <i key={`${p.projectId}:${p.phase.id}`} style={{ '--c': fillColorCss(p.hue) } as CSSProperties} title={`${p.phase.id} ${p.phase.title}`} />)}</div>
              <div className="sgMsRow">{stones.map(m => <span key={m.key} className="sgMsTag" title={m.title}>{m.t}</span>)}</div>
            </div>
          )
        })}
      </div>
      {anyArea && (
        <div className="sgAny">
          <div className="sgGut">Any time</div>
          {days.map(day => (
            <div key={day} className="sgAnyCell">
              {board.entriesOn(day).filter(e => !e.time && e.status !== 'skipped').map(e => (
                <button key={e.key} type="button" className={status(e).replace('sgBlk', 'sgChip')} style={{ '--c': fillColorCss(e.hue) } as CSSProperties} onClick={() => onOpen(e)} title={e.title + said(e)}>
                  {kindIcon(e.item.kind)}<span className="sgClip">{e.title}</span>{e.status === 'carried' && <span className="sgTag">carried</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="sgHours">
        <div className="sgHoursGut" aria-hidden="true">{hours.map(h => <span key={h} style={{ top: `${pct(h)}%` }}>{clock(h)}</span>)}</div>
        {days.map(day => (
          <div key={day} className="sgCol" role="group" aria-label={`${dayName(day, true)}: drag across a stretch of time to make something there`} onPointerDown={e => down(e, day)}>
            {pledge && pledgedOn(pledge, day).map((t, k) => (
              <i key={k} className="sgPledged" style={{ top: `${pct(Math.max(from, t.time.start))}%`, height: `${pct(Math.min(to, t.time.end)) - pct(Math.max(from, t.time.start))}%` }} />
            ))}
            {hours.slice(1).map(h => <i key={h} className="sgHl" style={{ top: `${pct(h)}%` }} />)}
            {board.entriesOn(day).filter(e => e.time && e.status !== 'skipped' && e.time.end > from && e.time.start < to).map(e => {
              const top = pct(Math.max(from, e.time!.start)), bottom = pct(Math.min(to, e.time!.end))
              const steps = one && e.step === null && e.item.steps.length && bottom - top > 6 ? e.item.steps.slice(0, 4) : []
              return (
                <button
                  key={e.key} type="button" className={status(e)} style={{ top: `${top}%`, height: `${Math.max(2.4, bottom - top)}%`, '--c': fillColorCss(e.hue) } as CSSProperties}
                  onClick={() => onOpen(e)} title={`${e.title}, ${clock(e.time!.start)} to ${clock(e.time!.end)}${said(e)}`}
                >
                  <span className="sgTm">{clock(e.time!.start)}–{clock(e.time!.end)}{said(e)}</span>
                  <span className="sgBt">{e.title}</span>
                  {steps.map(s => <span key={s.id} className={s.done ? 'sgStep sgStep--done' : 'sgStep'}>{s.text}</span>)}
                </button>
              )
            })}
            {day === board.today && now >= from && now <= to && <i className="sgNow" style={{ top: `${pct(now)}%` }} aria-hidden="true" />}
            {sel && sel.day === day && (
              <div className="sgSel" style={{ top: `${pct(Math.min(sel.a, sel.b))}%`, height: `${Math.abs(pct(sel.b) - pct(sel.a))}%` }}>{clock(Math.min(sel.a, sel.b))} – {clock(Math.max(sel.a, sel.b))}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
