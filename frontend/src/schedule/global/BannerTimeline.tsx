import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Item } from '../../api/scheduleApi'
import { ONGOING_LANE } from '../../api/scheduleApi'
import { addDays, daysBetween, maxDay, minDay, weekdayOf } from '../../lib/schedule/dates'
import { repeats } from '../../lib/schedule/repeats'
import { itemWindow, type MilestoneSpan, type PhaseSpan, type RoundSpan } from '../../lib/schedule/spans'
import { fillColorCss } from '../../theme/bookColors'
import type { Board, BoardEntry, BoardPhase } from './board'
import { KIND, shortDate } from './words'

interface Props {
  board: Board
  /** Down the left of a wide tile (the weeks as rows), or across the top of a tall one (the weeks as columns). */
  down: boolean
}

interface Run { p: BoardPhase; start: string; end: string; len: number; ms: MilestoneSpan[]; round: RoundSpan | null; span: PhaseSpan }
// `projectId` is kept beside the key: an id can hold a colon itself (the Office's plan, a role's plan), so it is never read back out of the key.
interface Slot { key: string; projectId: string; lane: string; laneTitle: string; group: string; hue: number; first: boolean; runs: Run[]; loose: Item[] }
interface Square { on: boolean }

const WEEK_DOWN = 84
const WEEK_ACROSS = 96
const COL = 44
const ROW = 38
const PITCH = 14
const HD = 13
const hue = (h: number): CSSProperties => ({ '--c': fillColorCss(h) } as CSSProperties)

// The timeline as the banner, out of focus (docs/requirements/schedule-v1.md, Schedule and timeline together; roadmap GS7): each lane a column (a
// row across the top), named and kept in view; its phases as bands with their ids and milestone strips; and week by week inside them, a card for
// each process, checklist and routine with its tasks as 12px squares, and a task on its own a square. A square still to do is emphasised, one done
// steps back; a week too full for its cards says +n. Read-only: clicking it brings the timeline into focus.
export default function BannerTimeline({ board, down }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const [scroll, setScroll] = useState({ l: 0, t: 0 })
  const today = board.today
  const many = board.projects.length > 1
  const wk = down ? WEEK_DOWN : WEEK_ACROSS
  const pd = wk / 7
  const head = down ? (many ? 34 : 18) : 0
  const off = down ? head + 4 : 92

  const { first, last, slots } = useMemo(() => {
    let a = addDays(today, -21)
    let b = addDays(today, 84)
    for (const p of board.phases) { if (!p.phase.done) a = minDay(a, p.span.start); b = maxDay(b, p.span.rounds.reduce((d, r) => maxDay(d, r.end), p.span.end)) }
    a = addDays(a, -weekdayOf(a))
    const out: Slot[] = []
    for (const project of board.projects) {
      const plan = board.plans[project.id]
      if (!plan) continue
      for (const lane of [...plan.lanes].sort((x, y) => x.order - y.order)) {
        const mine = board.phases.filter(p => p.projectId === project.id && (p.phase.laneId ?? '') === lane.id && !(p.phase.done && p.span.end < a))
        const loose = plan.items.filter(i => !i.phaseId && (i.laneId === lane.id || (!i.laneId && lane.id === ONGOING_LANE)) && i.kind !== 'goal')
        const stacks = [...new Set(mine.map(p => p.phase.stack))].sort((x, y) => x - y)
        if (!stacks.length && !loose.length) continue
        if (!stacks.length) stacks.push(-1)
        stacks.forEach((s, k) => out.push({
          key: `${project.id}:${lane.id}:${s}`, projectId: project.id, lane: lane.id, laneTitle: lane.title, group: many ? project.title : '', hue: lane.hue ?? project.hue, first: k === 0,
          runs: mine.filter(p => p.phase.stack === s).flatMap(p => [
            { p, start: p.span.start, end: p.span.end, len: p.span.len, ms: p.span.ms, round: null, span: p.span },
            ...p.span.rounds.map(r => ({ p, start: r.start, end: r.end, len: r.len, ms: r.ms, round: r, span: p.span })),
          ]),
          loose: k === 0 ? loose : [],
        }))
      }
    }
    return { first: a, last: addDays(b, 14), slots: out }
  }, [board, today, many])

  const tp = (day: string) => off + daysBetween(first, day) * pd
  const size = down ? COL : ROW
  const pos = (k: number) => (down ? 46 : 22) + k * (size + 3)
  const crossEnd = pos(slots.length) + 4
  const rect = (k: number, a: number, b: number): CSSProperties => (down
    ? { left: pos(k), top: a, width: size, height: Math.max(6, b - a) }
    : { top: pos(k), left: a, height: ROW, width: Math.max(6, b - a) })
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const at = tp(today) - (down ? 100 : 140)
    if (down) el.scrollTop = Math.max(0, at)
    else el.scrollLeft = Math.max(0, at)
  }, [first, down]) // eslint-disable-line react-hooks/exhaustive-deps

  // Week by week: the cards and squares of each slot.
  const weeks: string[] = []
  for (let d = first; d <= last; d = addDays(d, 7)) weeks.push(d)
  const cells: Array<{ key: string; left: number; top: number; cards: Array<{ key: string; title: string; cols: number; sq: Square[]; hue: number; at: { x: number; y: number } }>; tasks: Array<{ key: string; title: string; on: boolean; hue: number; at: { x: number; y: number } }>; more: number; box: { x: number; y: number; w: number; h: number } }> = []
  for (const d of weeks) {
    const de = addDays(d, 6)
    const isNow = today >= d && today <= de
    const byItem = new Map<string, BoardEntry[]>()
    for (let j = 0; j < 7; j += 1) for (const e of board.entriesOn(addDays(d, j))) if (e.step === null && e.status !== 'skipped') byItem.set(`${e.projectId}:${e.item.id}`, [...(byItem.get(`${e.projectId}:${e.item.id}`) ?? []), e])
    slots.forEach((sl, k) => {
      const segs: Array<{ run: Run | null; a: number; z: number; loose: boolean }> = []
      for (const run of sl.runs) {
        if (run.start > de || run.end < d) continue
        const a = Math.max(tp(d), tp(run.start) + (run.start >= d ? HD : 0)), z = Math.min(tp(d) + wk, tp(addDays(run.end, 1)))
        if (z - a >= 18) segs.push({ run, a, z, loose: false })
      }
      if (sl.loose.length) { if (segs.length) segs[0].loose = true; else segs.push({ run: null, a: tp(d), z: tp(d) + wk, loose: true }) }
      for (const sg of segs) {
        const projectId = sl.projectId
        const fresh = !!sg.run?.round
        const plan = board.plans[projectId]
        const items = [...(sg.run ? plan.items.filter(i => i.phaseId === sg.run!.p.phase.id) : []), ...(sg.loose ? sl.loose : [])]
        const boxes: Array<{ i: Item; sq: Square[] }> = []
        const singles: Array<{ i: Item; on: boolean; t: string }> = []
        for (const i of items) {
          if (i.kind === 'goal') continue
          const win = i.phaseId && sg.run ? itemWindow(i, { start: sg.run.start, len: sg.run.len }) : null
          const inWeek = !win || (win[0] <= de && win[1] >= d)
          const occ = fresh ? [] : byItem.get(`${projectId}:${i.id}`) ?? []
          if (i.kind === 'process' || i.kind === 'checklist') {
            if (win ? !inWeek : !(isNow || i.steps.some(s => s.date && s.date >= d && s.date <= de))) continue
            boxes.push({ i, sq: i.steps.map(s => ({ on: fresh || !s.done })) })
          } else if (i.kind === 'routine' || (i.kind === 'exercise' && repeats(i.repeat))) {
            const sq = fresh ? (inWeek ? [{ on: true }] : []) : occ.map(e => ({ on: e.status !== 'done' }))
            if (sq.length) boxes.push({ i, sq })
          } else if (occ.length) {
            for (const e of occ) singles.push({ i, on: e.status !== 'done', t: `${KIND[i.kind]}: ${i.title}, ${shortDate(e.day)}${e.status === 'done' ? ', done' : e.status === 'carried' ? ', carried over' : ''}` })
          } else if (!i.date && win && win[0] >= d && win[0] <= de) {
            singles.push({ i, on: fresh || !i.done, t: `${KIND[i.kind]}: ${i.title}${!fresh && i.done ? ', done' : ''}` })
          }
        }
        if (!boxes.length && !singles.length) continue
        const cell = down ? { x: pos(k) + 2, y: sg.a + 2, w: size - 4, h: sg.z - sg.a - 4 } : { x: sg.a + 2, y: pos(k) + 2, w: sg.z - sg.a - 4, h: size - 4 }
        const fill = sg.run ? sg.run.p.hue : sl.hue
        const maxC = Math.max(1, Math.floor((cell.w - 2) / PITCH)), maxR = Math.max(1, Math.floor((cell.h - 2) / PITCH))
        let cx = cell.x, cy = cell.y, lineH = 0, skipped = 0
        const put = (w: number, h: number) => {
          if (cx > cell.x && cx + w > cell.x + cell.w) { cx = cell.x; cy += lineH + 2; lineH = 0 }
          if (w > cell.w || cy + h > cell.y + cell.h) return null
          const at = { x: cx, y: cy }
          cx += w + 2
          lineH = Math.max(lineH, h)
          return at
        }
        const out = { key: `${sl.key}:${d}:${sg.run?.p.phase.id ?? 'loose'}${sg.run?.round ? `:${sg.run.round.r}` : ''}`, left: cell.x, top: cell.y, cards: [] as typeof cells[number]['cards'], tasks: [] as typeof cells[number]['tasks'], more: 0, box: cell }
        for (const bx of boxes) {
          const m = bx.sq.length
          let cols: number, rows: number
          if (m <= maxC) { cols = m; rows = 1 } else { rows = Math.min(maxR, Math.ceil(m / maxC)); cols = Math.min(maxC, Math.ceil(m / rows)) }
          const shown = Math.min(m, cols * rows)
          const at = put(cols * PITCH + 2, rows * PITCH + 2)
          if (!at) { skipped += 1; continue }
          const left = bx.sq.filter(z => z.on).length
          out.cards.push({
            key: bx.i.id, cols, sq: bx.sq.slice(0, shown), hue: fill, at,
            title: `${KIND[bx.i.kind]}: ${bx.i.title}, ${m - left} of ${m}${bx.i.kind === 'routine' ? ' this week' : ''} done${fresh ? ' (a new round)' : ''}${shown < m ? `; ${m - shown} more than shown` : ''}`,
          })
        }
        singles.forEach((t, n) => { const at = put(12, 12); if (!at) { skipped += 1; return } out.tasks.push({ key: `${t.i.id}:${n}`, title: t.t, on: t.on, hue: fill, at }) })
        out.more = skipped
        cells.push(out)
      }
    })
  }

  const label = slots.map(s => s.laneTitle).filter((t, k, all) => all.indexOf(t) === k).join(', ')
  return (
    <div ref={scroller} className={down ? 'sgBn sgBn--down' : 'sgBn'} onScroll={e => setScroll({ l: e.currentTarget.scrollLeft, t: e.currentTarget.scrollTop })} role="group" aria-label={`The timeline, week by week${label ? `: ${label}` : ''}`} tabIndex={0}>
      <div className="sgBnIn" style={down ? { height: tp(last) + 10, width: crossEnd } : { width: tp(last) + 10, height: crossEnd }}>
        {weeks.map(d => {
          const now = today >= d && today <= addDays(d, 6)
          return (
            <span key={d}>
              <i className="sgBnLine" style={down ? { left: 0, width: crossEnd, top: tp(d), height: 1 } : { top: 0, height: crossEnd, left: tp(d), width: 1 }} />
              <span className={now ? 'sgBnWeek sgBnWeek--now' : 'sgBnWeek'} style={down ? { left: 4, top: tp(d) + 3 } : { left: tp(d) + 3, top: 4 }}>{shortDate(d)}</span>
            </span>
          )
        })}
        {slots.map((sl, k) => sl.runs.length ? sl.runs.map(run => (
          <span key={`${sl.key}:${run.p.phase.id}:${run.round?.r ?? 1}`} className={['sgBnBand', !down && 'sgBnBand--x', run.round && 'sgBnBand--round', run.round?.ghost && 'sgBnBand--ghost'].filter(Boolean).join(' ')}
            style={{ ...rect(k, tp(run.start), tp(addDays(run.end, 1))), ...hue(run.p.hue) }} title={`${run.p.phase.id} ${run.p.phase.title}${run.round ? `, round ${run.round.r}${run.round.ghost ? ', if it is needed' : ''}` : ''}: ${shortDate(run.start)} to ${shortDate(run.end)}`}>
            <b className="sgBnId">{run.p.phase.id}{run.round ? `·${run.round.r}` : ''}</b>
          </span>
        )) : <span key={`${sl.key}:loose`} className="sgBnBand sgBnBand--loose" style={{ ...rect(k, tp(first), tp(last)), ...hue(sl.hue) }} title={sl.laneTitle} />)}
        {slots.flatMap((sl, k) => sl.runs.flatMap(run => run.ms.filter(m => !m.shared).map(m => {
          let k0 = k, k1 = k
          for (const id of m.sharedBy) { const j = slots.findIndex(x => x.runs.some(r => r.p.phase.id === id && r.p.projectId === run.p.projectId)); if (j >= 0) { k0 = Math.min(k0, j); k1 = Math.max(k1, j) } }
          const q = tp(addDays(m.reached ?? m.date, 1)), a = pos(k0), w = pos(k1) + size - a
          return (
            <span key={`${sl.key}:${m.key}:${run.round?.r ?? 1}`} className={['sgBnMs', !down && 'sgBnMs--v', m.sharedBy.length && 'sgBnMs--shared', m.reached && 'sgBnMs--reached'].filter(Boolean).join(' ')}
              style={down ? { left: a, top: q - 12, width: w, height: 12 } : { left: q - 12, top: a, width: 12, height: w }}
              title={`${m.key}${m.title ? ` ${m.title}` : ''}, ${shortDate(m.reached ?? m.date)}${m.reached ? ', reached' : ''}${m.sharedBy.length ? `, shared with ${m.sharedBy.join(', ')}` : ''}`}>{m.key}</span>
          )
        })))}
        {cells.flatMap(c => [
          ...c.cards.map(card => (
            <span key={`${c.key}:${card.key}`} className="sgBnCard" style={{ left: card.at.x, top: card.at.y, gridTemplateColumns: `repeat(${card.cols}, 12px)`, ...hue(card.hue) }} title={card.title}>
              {card.sq.map((z, n) => <i key={n} className={z.on ? 'sgBnSq sgBnSq--on' : 'sgBnSq'} />)}
            </span>
          )),
          ...c.tasks.map(t => <i key={`${c.key}:${t.key}`} className={t.on ? 'sgBnSq sgBnSq--on sgBnTask' : 'sgBnSq sgBnTask'} style={{ left: t.at.x, top: t.at.y, ...hue(t.hue) }} title={t.title} />),
          ...(c.more ? [<span key={`${c.key}:more`} className="sgBnMore" style={{ left: c.box.x + c.box.w - 16, top: c.box.y + c.box.h - 12 }} title={`${c.more} more this week: bring the timeline into focus to see them`}>+{c.more}</span>] : []),
        ])}
        <i className="sgBnToday" style={down ? { left: 42, width: crossEnd - 42, top: tp(today) - 1, height: 2 } : { top: 18, height: crossEnd - 18, left: tp(today) - 1, width: 2 }} aria-hidden="true" />
        {/* the lanes' names, and at the writer level their projects', kept in view */}
        <div className="sgBnHeads" style={down ? { top: scroll.t, left: 0, width: crossEnd, height: head } : { left: scroll.l, top: 0, width: 90, height: crossEnd }}>
          {slots.map((sl, k) => {
            if (!sl.first) return null
            let e = k
            while (e + 1 < slots.length && slots[e + 1].lane === sl.lane && slots[e + 1].projectId === sl.projectId) e += 1
            const a = pos(k), b = pos(e) + size
            return <span key={sl.key} className="sgBnHead" style={{ ...(down ? { left: a, top: many ? 17 : 1, width: b - a, height: 16 } : { top: a, left: 2, width: 86, height: b - a }), ...hue(sl.hue) }} title={`${sl.laneTitle}${sl.group ? `, ${sl.group}` : ''}`}>{sl.laneTitle}</span>
          })}
          {down && many && board.projects.map(project => {
            const ks = slots.map((sl, k) => (sl.projectId === project.id ? k : -1)).filter(k => k >= 0)
            if (!ks.length) return null
            const a = pos(ks[0]), b = pos(ks[ks.length - 1]) + size
            return <span key={project.id} className="sgBnHead sgBnHead--group" style={{ left: a, top: 1, width: b - a, height: 15, ...hue(project.hue) }} title={project.title}>{project.title}</span>
          })}
        </div>
      </div>
    </div>
  )
}
