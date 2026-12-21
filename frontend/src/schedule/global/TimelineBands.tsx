import { useEffect, useRef, type CSSProperties } from 'react'
import { addDays, daysBetween, minDay, maxDay } from '../../lib/schedule/dates'
import { fillColorCss } from '../../theme/bookColors'
import { slotsOf, type Board } from './board'
import { shortDate } from './words'

interface Props {
  board: Board
  /** Down (the weeks as rows: a banner in a wide tile) or across (the weeks as columns). */
  down: boolean
  /** Pixels for a week. */
  week: number
  label: string
}

// The timeline as bands (roadmap GS6): each lane's phases, with their milestone strips and later rounds, week by week; today marked and found when
// it opens. The banner's cards and squares, and the timeline in focus with its dragging, come with GS7.
export default function TimelineBands({ board, down, week, label }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const slots = slotsOf(board)
  const all = board.phases.flatMap(p => [p.span.start, p.span.end, ...p.span.rounds.map(r => r.end)])
  const from = addDays(minDay(all.reduce(minDay, board.today), addDays(board.today, -28)), 0)
  const first = addDays(from, -((new Date(`${from}T00:00:00Z`).getUTCDay() + 6) % 7))
  const last = addDays(maxDay(all.reduce(maxDay, board.today), addDays(board.today, 84)), 14)
  const perDay = week / 7
  const at = (day: string) => 40 + daysBetween(first, day) * perDay
  const size = at(last)
  // Room for the weeks' dates: a line above the lanes, or a column beside them.
  const across = down ? 50 : 30
  const lane = 34
  // Today is found when it opens, and again when the plans arrive and the weeks shown change.
  const todayAt = at(board.today)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const pos = todayAt - (down ? 120 : 160)
    if (down) el.scrollTop = Math.max(0, pos)
    else el.scrollLeft = Math.max(0, pos)
  }, [todayAt, down])
  const weeks: string[] = []
  for (let d = first; d <= last; d = addDays(d, 7)) weeks.push(d)
  const box = (k: number, a: string, b: string): CSSProperties => {
    const x = at(a), len = Math.max(6, at(b) - at(a))
    const c = across + k * (lane + 4)
    return down ? { top: x, height: len, left: c, width: lane } : { left: x, width: len, top: c, height: lane }
  }
  const strip = (k: number, day: string): CSSProperties => {
    const x = at(day) - 12, c = across + k * (lane + 4)
    return down ? { top: x, height: 12, left: c, width: lane } : { left: x, width: 12, top: c, height: lane }
  }
  const crossSize = across + slots.length * (lane + 4)
  return (
    <div ref={scroller} className={down ? 'sgBands sgBands--down' : 'sgBands'} role="group" aria-label={label} tabIndex={0}>
      <div className="sgBandsIn" style={down ? { height: size, width: Math.max(crossSize, 60) } : { width: size, height: Math.max(crossSize, 60) }}>
        {weeks.map(w => (
          <span key={w} className={board.today >= w && board.today < addDays(w, 7) ? 'sgWk sgWk--now' : 'sgWk'} style={down ? { top: at(w) + 2, left: 2 } : { left: at(w) + 2, top: 2 }}>{shortDate(w)}</span>
        ))}
        {slots.map((slot, k) => slot.title && (
          <span key={slot.key} className="sgSlotName" style={{ ...((down ? { left: across + k * (lane + 4), top: 2, width: lane } : { top: across + k * (lane + 4), left: 2 }) as CSSProperties), '--c': fillColorCss(slot.hue) } as CSSProperties} title={slot.title}>{slot.title}</span>
        ))}
        {slots.flatMap((slot, k) => slot.phases.flatMap(p => [
          <span key={`${slot.key}:${p.phase.id}`} className="sgBand" style={{ ...box(k, p.span.start, p.span.end), '--c': fillColorCss(p.hue) } as CSSProperties} title={`${p.phase.id} ${p.phase.title}: ${shortDate(p.span.start)} to ${shortDate(p.span.end)}`}>
            <b>{p.phase.id}</b>
          </span>,
          ...p.span.rounds.map(r => (
            <span key={`${slot.key}:${p.phase.id}:${r.r}`} className={r.ghost ? 'sgBand sgBand--ghost' : 'sgBand'} style={{ ...box(k, r.start, r.end), '--c': fillColorCss(p.hue) } as CSSProperties} title={`${p.phase.id} ${p.phase.title}, round ${r.r}`}>
              <b>{p.phase.id}·{r.r}</b>
            </span>
          )),
          ...[...p.span.ms, ...p.span.rounds.flatMap(r => r.ms)].filter(m => !m.shared).map(m => (
            <span key={`${slot.key}:${m.key}`} className="sgStripMs" style={strip(k, m.reached ?? m.date)} title={`${m.key} ${m.title}, ${shortDate(m.reached ?? m.date)}${m.sharedBy.length ? `, shared with ${m.sharedBy.join(', ')}` : ''}`}>{m.key}</span>
          )),
        ]))}
        <i className="sgToday" style={down ? { top: at(board.today), left: 0, width: crossSize, height: 2 } : { left: at(board.today), top: 0, height: crossSize, width: 2 }} aria-hidden="true" />
      </div>
    </div>
  )
}
