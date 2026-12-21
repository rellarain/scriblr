import { useState, type CSSProperties, type ReactNode } from 'react'
import { emptyItem, type Item, type SchedulePlan } from '../../api/scheduleApi'
import { addDays, clock } from '../../lib/schedule/dates'
import { pledgedOn, type Meter } from '../../lib/schedule/pledge'
import { rates, streak, activityOf, type FacetTotals } from '../../lib/schedule/tracking'
import { ClipboardIcon, CloseIcon, MoonIcon, SunriseIcon } from '../../assets/icons'
import { fillColorCss } from '../../theme/bookColors'
import { OWN, minutesOf, type Board, type BoardEntry } from './board'
import { freshId } from './edits'
import { updatePhase } from './planEdits'
import type { ScheduleData } from './useScheduleData'
import { dayName, duration, shortDate } from './words'

export type Ritual = 'plan' | 'wrap' | 'review'

interface Props {
  ritual: Ritual
  board: Board
  data: ScheduleData
  today: string
  now: number
  /** The first day of this week (as the writer's week starts). */
  weekFirst: string
  meter: Meter | null
  /** The activity log's days, every project in scope added together (null until read). */
  daily: Record<string, FacetTotals> | null
  say: (text: string) => void
  onClose: () => void
}

const hue = (h: number): CSSProperties => ({ '--c': fillColorCss(h) } as CSSProperties)
const REPEATING = (i: Item) => !!i.repeat && (i.repeat.type === 'regular' || i.repeat.type === 'irregular')

// The writer's own routines of the Schedule (docs/requirements/schedule-v1.md, Tracking and the day's routines; roadmap GS8): Plan today (what was
// carried and what is any time, placed in the free pledged time; this week's aims), Wrap up the day (what was done, what moves on and what stays
// missed, a note for tomorrow), and the Weekly review (the aims, the loose deadlines whose review day has come, the phases, the routines, the pledge).
export default function Rituals({ ritual, board, data, today, now, weekFirst, meter, daily, say, onClose }: Props) {
  const [note, setNote] = useState('')
  const [dates, setDates] = useState<Record<string, string>>({})
  const list = board.entriesOn(today).filter(e => e.status !== 'skipped' && e.step === null)
  const running = board.phases.filter(p => !p.phase.done && p.span.start <= today)
  const changePlan = (projectId: string, fn: (plan: SchedulePlan) => SchedulePlan) => data.setPlan(projectId, fn)
  const changeItem = (e: BoardEntry, fn: (item: Item) => Item) => {
    if (e.projectId === OWN) data.setOwn(o => ({ ...o, items: o.items.map(i => (i.id === e.item.id ? fn(i) : i)) }))
    else changePlan(e.projectId, p => ({ ...p, items: p.items.map(i => (i.id === e.item.id ? fn(i) : i)) }))
  }

  // The free stretches of today's pledged time (from now on), half an hour or more.
  const free: Array<[number, number]> = []
  if (data.writer) {
    const busy = list.filter(e => e.time).map(e => e.time!).sort((a, b) => a.start - b.start)
    for (const t of pledgedOn(data.writer.pledge, today)) {
      let a = Math.max(t.time.start, Math.ceil(now / 15) * 15)
      for (const b of busy) {
        if (b.end <= a || b.start >= t.time.end) continue
        if (b.start - a >= 30) free.push([a, b.start])
        a = Math.max(a, b.end)
      }
      if (t.time.end - a >= 30) free.push([a, t.time.end])
    }
  }
  const place = (e: BoardEntry, at: number) => {
    const len = Math.max(30, e.item.estimateMinutes ?? 30)
    changeItem(e, i => ({ ...i, date: today, time: { start: at, end: at + len } }))
    say(`Placed ${e.item.title} at ${clock(at)} today.`)
  }
  const placeButtons = (e: BoardEntry) => (e.item.kind === 'task' || (e.item.kind === 'exercise' && !REPEATING(e.item))
    ? free.slice(0, 2).map(([a]) => <button key={a} type="button" className="sgBtn" onClick={() => place(e, a)}>At {clock(a)}</button>)
    : [])

  const aims = running.flatMap(p => p.phase.aims.map(a => (
    <label key={`${p.projectId}:${p.phase.id}:${a.id}`} className={a.done ? 'sgCk sgCk--done' : 'sgCk'}>
      <input type="checkbox" checked={a.done} onChange={() => changePlan(p.projectId, pl => updatePhase(pl, p.phase.id, x => ({ ...x, aims: x.aims.map(z => (z.id === a.id ? { ...z, done: !z.done, week: weekFirst } : z)) })))} />
      <span className="sgNum">{p.phase.id}</span><span className="sgGrow">{a.text || 'An aim'}</span>
    </label>
  )))
  const row = (e: BoardEntry, right: string, acts: ReactNode[] = []) => (
    <div key={e.key} className="sgRtRow" style={hue(e.hue)}>
      <i className="sgDot" /><span className="sgClip sgGrow">{e.time ? `${clock(e.time.start)} ` : ''}{e.title}</span>
      {right && <span className="sgHint sgNoWrap">{right}</span>}{acts}
    </div>
  )

  let head: string
  let icon: ReactNode
  let body: ReactNode
  let foot: string
  if (ritual === 'plan') {
    head = `Plan today · ${dayName(today, true)}`
    icon = <SunriseIcon size={16} />
    const carried = list.filter(e => e.status === 'carried')
    body = (
      <>
        <Sec lab="Carried over">{carried.length ? carried.map(e => row(e, `from ${shortDate(e.due)}`, placeButtons(e))) : <span className="sgHint">Nothing carried over.</span>}</Sec>
        <Sec lab="Any time today">{list.filter(e => !e.time && e.status !== 'carried').map(e => row(e, e.status === 'done' ? 'done' : '', placeButtons(e)))}</Sec>
        <Sec lab="Free in your pledged time"><span className="sgHint">{free.length ? `${free.map(([a, b]) => `${clock(a)}–${clock(b)}`).join(', ')}. Place an item there, or drag across the time on the grid.` : 'Your pledged time today is full, or over.'}</span></Sec>
        <Sec lab="This week’s aims">{aims.length ? aims : <span className="sgHint">No aims set: a phase’s editor holds three to five.</span>}</Sec>
      </>
    )
    foot = 'What you place shows on today’s grid.'
  } else if (ritual === 'wrap') {
    head = `Wrap up · ${dayName(today, true)}`
    icon = <MoonIcon size={16} />
    const done = list.filter(e => e.status === 'done')
    const open = list.filter(e => e.status !== 'done')
    const regular = (e: BoardEntry) => e.item.repeat?.type === 'regular'
    const tomorrow = addDays(today, 1)
    const act = daily?.[today]
    body = (
      <>
        <Sec lab="Today">
          <div className="sgStats">
            <span><b>{done.length} of {list.length}</b>Done</span>
            <span><b>{duration(done.reduce((n, e) => n + minutesOf(e), 0))}</b>Time worked</span>
            {act && <span><b>{Math.max(0, act.draft).toLocaleString()}</b>Words</span>}
            {act && <span><b>{act.plot}</b>Plot changes</span>}
          </div>
        </Sec>
        <Sec lab="Done">{done.length ? done.map(e => row(e, 'done')) : <span className="sgHint">Nothing ticked today yet.</span>}</Sec>
        <Sec lab="Carried to tomorrow" hint="Tasks, irregular and eventual items not done move on by themselves.">{open.filter(e => !regular(e)).map(e => row(e, `to ${dayName(tomorrow)}`))}</Sec>
        <Sec lab="Missed, if not done by tonight" hint="A regular item stays on its day, missed, until you move it.">{open.filter(regular).map(e => row(e, `stays on ${dayName(today)}`))}</Sec>
        <Sec lab="A note for tomorrow">
          <textarea rows={2} value={note} placeholder="Where to start tomorrow" onChange={e => setNote(e.target.value)} aria-label="A note for tomorrow" />
          <button type="button" className="sgBtn" disabled={!note.trim() || !data.writer} onClick={() => {
            const item: Item = { ...emptyItem(freshId('note'), 'task', `Where to start: ${note.trim()}`.slice(0, 200)), date: tomorrow, notes: note.trim(), addedOn: today }
            data.setOwn(o => ({ ...o, items: [...o.items, item] }))
            setNote('')
            say(`Kept for ${dayName(tomorrow, true)}: it is in tomorrow’s any-time items.`)
          }}>Keep it for tomorrow</button>
        </Sec>
      </>
    )
    foot = 'The note is kept as a task on tomorrow, among your own items.'
  } else {
    head = `Weekly review · ${shortDate(weekFirst)} – ${shortDate(addDays(weekFirst, 6))}`
    icon = <ClipboardIcon size={16} />
    const due = board.phases.filter(p => !p.phase.done && p.phase.deadline.kind === 'loose' && p.phase.deadline.review && p.phase.deadline.review <= today)
    const routines = board.projects.flatMap(pr => (board.plans[pr.id]?.items ?? []).filter(i => i.kind === 'routine' && REPEATING(i)).map(i => ({ projectId: pr.id, item: i, plan: board.plans[pr.id] })))
    const own = (data.writer?.own.items ?? []).filter(i => i.kind === 'routine' && REPEATING(i)).map(i => ({ projectId: OWN, item: i, plan: null }))
    body = (
      <>
        <Sec lab="This week’s aims">{aims.length ? aims : <span className="sgHint">No aims set this week.</span>}</Sec>
        {due.map(p => {
          const key = `${p.projectId}:${p.phase.id}`
          const setDeadline = (date: string, review: string, done: string) => { changePlan(p.projectId, pl => updatePhase(pl, p.phase.id, x => ({ ...x, deadline: { ...x.deadline, date, review } }))); say(done) }
          return (
            <Sec key={key} lab={`Review day: ${p.phase.id} ${p.phase.title}`}>
              <span className={p.span.late ? 'sgHint sgHint--late' : 'sgHint'}>It aims for {shortDate(p.phase.deadline.date!)}. At your pace it ends {shortDate(p.span.rlo)} – {shortDate(p.span.rhi)}.</span>
              <div className="sgWrap">
                <button type="button" className="sgBtn" onClick={() => setDeadline(p.phase.deadline.date!, addDays(today, 7), `Kept ${shortDate(p.phase.deadline.date!)}; reviewed again on ${shortDate(addDays(today, 7))}.`)}>Keep it, review in a week</button>
                <button type="button" className="sgBtn" onClick={() => setDeadline(p.span.rhi, addDays(p.span.rhi, -5), `${p.phase.id} now aims for ${shortDate(p.span.rhi)}.`)}>Move to {shortDate(p.span.rhi)}</button>
                <input type="date" aria-label={`A new deadline for ${p.phase.id}`} value={dates[key] ?? ''} onChange={e => setDates({ ...dates, [key]: e.target.value })} />
                <button type="button" className="sgBtn" disabled={!dates[key]} onClick={() => setDeadline(dates[key], addDays(dates[key], -5), `${p.phase.id} now aims for ${shortDate(dates[key])}.`)}>Set</button>
              </div>
            </Sec>
          )
        })}
        <Sec lab="Phases">
          {board.phases.filter(p => !p.phase.done).map(p => {
            const pct = Math.round(p.span.prog * 100)
            const next = p.span.ms.find(m => !m.reached)
            return (
              <div key={`${p.projectId}:${p.phase.id}`} className="sgRtRow" style={hue(p.hue)}>
                <i className="sgDot" /><span className="sgClip sgGrow">{p.phase.id} {p.phase.title}</span>
                <span className="sgRtBar"><i style={{ width: `${pct}%` }} /></span>
                <span className="sgHint sgNoWrap">{pct}%{next ? ` · ${next.key} ${shortDate(next.date)}` : ''}</span>
              </div>
            )
          })}
        </Sec>
        <Sec lab="Routines">
          {[...routines, ...own].map(({ projectId, item, plan }) => {
            const occurrences = plan ? plan.occurrences : data.writer?.own.occurrences ?? []
            const r = rates(item, weekFirst, { today, occurrences, rest: plan?.restDays })
            return (
              <div key={`${projectId}:${item.id}`} className="sgRtRow" style={hue(board.hueOfItem(projectId, item))}>
                <i className="sgDot" /><span className="sgClip sgGrow">{item.title}</span>
                <span className="sgHint sgNoWrap">{r.week[0]} of {r.week[1]} this week · streak {streak(item, { today, occurrences, rest: plan?.restDays })}</span>
              </div>
            )
          })}
        </Sec>
        {meter && (
          <Sec lab="Your pledge">
            <div className="sgStats">
              <span><b>{duration(meter.usedMinutes)}</b>This week</span>
              <span><b>{Math.round(meter.low * 10) / 10}–{Math.round(meter.high * 10) / 10} h</b>Pledged</span>
              {meter.shares.filter(s => board.projects.some(p => p.id === s.projectId)).map(s => <span key={s.projectId}><b>{duration(s.usedMinutes)}</b>{board.projects.find(p => p.id === s.projectId)?.title}</span>)}
            </div>
          </Sec>
        )}
        {daily && <span className="sgHint">Activity this week: {Array.from({ length: 7 }, (_, k) => activityOf(daily[addDays(weekFirst, k)])).reduce((a, b) => a + b, 0).toLocaleString()} (words and changes).</span>}
      </>
    )
    foot = 'The review comes each week on the day the week starts, or when you open it.'
  }

  return (
    <section className="sgFloat sgRt" aria-label={head}>
      <div className="sgFHead">{icon}<h3 className="sgGrow sgClip">{head}</h3>
        <button type="button" className="sgIb" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button></div>
      <div className="sgFBody">{body}</div>
      <div className="sgFFoot"><span className="sgHint">{foot}</span></div>
    </section>
  )
}

function Sec({ lab, hint, children }: { lab: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="sgSec"><span className="sgLab">{lab}</span>{children}{hint && <span className="sgHint">{hint}</span>}</div>
  )
}
