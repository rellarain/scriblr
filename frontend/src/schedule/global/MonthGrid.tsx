import type { CSSProperties } from 'react'
import { addDays, clock, daysInMonth, weekdayOf } from '../../lib/schedule/dates'
import { fillColorCss } from '../../theme/bookColors'
import type { Board, BoardEntry } from './board'
import { DAYS, dayName } from './words'

interface Props {
  /** A day in the month shown. */
  anchor: string
  board: Board
  onOpen: (entry: BoardEntry) => void
  onDay: (day: string) => void
}

const SHOWN = 3

// The month (docs/requirements/schedule-v1.md, The views): every day of it, Monday first, with the phases running and the milestones on each
// day, its first items and how many more; a day's number opens that day.
export default function MonthGrid({ anchor, board, onOpen, onDay }: Props) {
  const first = `${anchor.slice(0, 8)}01`
  const start = addDays(first, -weekdayOf(first))
  const last = `${anchor.slice(0, 8)}${String(daysInMonth(anchor)).padStart(2, '0')}`
  const weeks = Math.ceil((Math.round((Date.parse(last) - Date.parse(start)) / 86_400_000) + 1) / 7)
  const cells: string[] = []
  for (let k = 0; k < weeks * 7; k += 1) cells.push(addDays(start, k))
  return (
    <div className="sgMonth" role="group" aria-label="The month">
      <div className="sgMHead" aria-hidden="true">{DAYS.map(d => <span key={d}>{d}</span>)}</div>
      <div className="sgMCells" style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {cells.map(day => {
          const entries = board.entriesOn(day).filter(e => e.status !== 'skipped')
          const phases = board.phases.filter(p => day >= p.span.start && day <= p.span.end)
          const stones = board.phases.flatMap(p => p.span.ms.filter(m => !m.shared && (m.reached ?? m.date) === day).map(m => ({ key: `${p.projectId}:${m.key}`, t: m.key, title: `${m.key} ${m.title}` })))
          const cls = ['sgMCell', day.slice(0, 7) !== anchor.slice(0, 7) && 'sgMCell--out', day === board.today && 'sgMCell--today'].filter(Boolean).join(' ')
          return (
            <div key={day} className={cls}>
              <div className="sgMDay">
                <button type="button" onClick={() => onDay(day)} aria-label={`Open ${dayName(day, true)}`} title={`Open ${dayName(day, true)}`}>{Number(day.slice(8, 10))}</button>
                <div className="sgStrip">{phases.map(p => <i key={`${p.projectId}:${p.phase.id}`} style={{ '--c': fillColorCss(p.hue) } as CSSProperties} title={`${p.phase.id} ${p.phase.title}`} />)}</div>
              </div>
              {stones.map(m => <span key={m.key} className="sgMsTag" title={m.title}>{m.t}</span>)}
              {entries.slice(0, SHOWN).map(e => (
                <button key={e.key} type="button" className={`sgChip sgChip--${e.status}`} style={{ '--c': fillColorCss(e.hue) } as CSSProperties} onClick={() => onOpen(e)} title={e.title}>
                  <span className="sgClip">{e.time ? `${clock(e.time.start)} ` : ''}{e.title}</span>
                </button>
              ))}
              {entries.length > SHOWN && <button type="button" className="sgMore" onClick={() => onDay(day)}>{entries.length - SHOWN} more</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
