import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { Item, SchedulePlan } from '../../api/scheduleApi'
import { addDays, daysBetween } from '../../lib/schedule/dates'
import { repeatShort } from '../../lib/schedule/repeats'
import {
  ChevronDownIcon, ChevronRightIcon, CloseIcon, HistoryIcon, LibraryIcon, PlusIcon, TodayIcon, TrashIcon, ZoomInIcon, ZoomOutIcon,
} from '../../assets/icons'
import { useStoredState } from '../../assets/Interfaces/writer/storage'
import { fillColorCss } from '../../theme/bookColors'
import { OWN, type Board } from './board'
import { setDone, tickStep } from './edits'
import GoalBuilder from './GoalBuilder'
import { itemEntry, phaseEntry } from './libraryEdits'
import { roleOf } from './rolePlans'
import type { ExtraPlans, ItemAction } from './useEverySchedule'
import PhaseEditor from './PhaseEditor'
import {
  addLane, addPhase, linkAfter, moveItemToPhase, moveMilestone, movePhase, placeItem, refused, setPhaseEnd, shareMilestone, type Edit,
} from './planEdits'
import type { ProjectFacts } from './projectFacts'
import { layoutTimeline, type Axis, type CardBox, type MsMark, type PhaseBox, type Rect, type Shared } from './timelineLayout'
import type { ScheduleData } from './useScheduleData'
import { KIND, cardCount, deadlineSays, kindIcon, shortDate } from './words'

interface Props {
  board: Board
  axis: Axis
  data: ScheduleData
  today: string
  /** The writer's own items shown as a group (every project in scope, none open). */
  showOwn: boolean
  facts: Record<string, ProjectFacts | undefined>
  needFacts: (projectId: string) => void
  say: (text: string) => void
  /** What an opened card offers when it is changed elsewhere (the Office's Claim and Done). */
  actionsFor?: ExtraPlans['actions']
}

// A plan worked out from elsewhere (a role's, the Office's): its lanes are not renamed or added to here.
const fixedPlan = (projectId: string) => !!roleOf(projectId) || projectId.startsWith('office:')

const ZOOM_MIN = 42
const ZOOM_MAX = 280
const cssRect = (r: Rect): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h })
const hue = (h: number): CSSProperties => ({ '--c': fillColorCss(h) } as CSSProperties)

type Float =
  | { kind: 'phase'; projectId: string; phaseId: string }
  | { kind: 'card'; projectId: string; itemId: string }
  | { kind: 'lane'; projectId: string; laneId: string }
  | null

// The timeline in focus (docs/requirements/schedule-v1.md, The timeline; roadmap GS7): lanes and their phases, the cards in them, milestone strips
// (shared across lanes), the dotted estimate; dragged to move and resize phases, move items, move milestones along or share them across, and link a
// phase to start at a milestone. The plan is set up here, in the phase editor that opens from a phase.
export default function FocusTimeline({ board, axis, data, today, showOwn, facts, needFacts, say, actionsFor }: Props) {
  const x = axis === 'x'
  const [perWeek, setPerWeek] = useStoredState<number>('scriblr.schedule.zoom', 140)
  const [folded, setFolded] = useStoredState<Record<string, boolean>>('scriblr.schedule.folded', {})
  const [past, setPast] = useState(false)
  const [float, setFloat] = useState<Float>(null)
  const [goal, setGoal] = useState<{ projectId: string; phaseId: string | null; itemId: string | null } | null>(null)
  const [ghost, setGhost] = useState<{ x: number; y: number; text: string } | null>(null)
  const [scroll, setScroll] = useState({ l: 0, t: 0 })
  const scroller = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const own = useMemo(() => (showOwn ? data.writer?.own.items ?? [] : []), [showOwn, data.writer])
  const perDay = perWeek / 7
  const layout = useMemo(() => layoutTimeline({ board, axis, perDay, folded, past, own }), [board, axis, perDay, folded, past, own])
  const along = (p: { x: number; y: number }) => (x ? p.x : p.y)
  const across = (p: { x: number; y: number }) => (x ? p.y : p.x)

  // Today is found when it opens, and when the zoom or the direction changes.
  const toToday = () => {
    const el = scroller.current
    if (!el) return
    const pos = Math.max(0, layout.today - (x ? el.clientWidth * 0.3 : el.clientHeight * 0.3))
    if (x) el.scrollLeft = pos
    else el.scrollTop = pos
  }
  useLayoutEffect(() => { const el = scroller.current; if (el) { el.scrollLeft = 0; el.scrollTop = 0 } toToday() }, [axis, perWeek, past]) // eslint-disable-line react-hooks/exhaustive-deps
  // Escape closes what is open over the timeline, wherever the focus is.
  useEffect(() => {
    if (!float && !goal) return undefined
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { if (goal) setGoal(null); else setFloat(null) } }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [float, goal])
  useEffect(() => {
    const el = scroller.current
    if (!el) return undefined
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      setPerWeek(w => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(w * (e.deltaY < 0 ? 1.15 : 1 / 1.15)))))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [setPerWeek])

  // ---- changing the plan
  const planOf = (pid: string): SchedulePlan | undefined => data.plans[pid]
  const apply = (pid: string, fn: (plan: SchedulePlan) => Edit, done?: string): boolean => {
    const plan = planOf(pid)
    if (!plan) return false
    const next = fn(plan)
    if (refused(next)) { say(next.refused); return false }
    data.setPlan(pid, () => next)
    if (done) say(done)
    return true
  }
  const keepItem = (item: Item) => {
    const entry = itemEntry(item, data.writer?.library ?? [])
    if (!entry) { say(`${item.title} is in your library already.`); return }
    data.setLibrary(l => [...l, entry])
    say(`${item.title} is in your library, in the Writer's settings.`)
  }
  const point =(ev: { clientX: number; clientY: number }) => {
    const r = inner.current?.getBoundingClientRect()
    return r ? { x: ev.clientX - r.left, y: ev.clientY - r.top } : { x: 0, y: 0 }
  }
  const hit = (pt: { x: number; y: number }): PhaseBox | null => {
    for (let k = layout.phases.length - 1; k >= 0; k -= 1) {
      const b = layout.phases[k]
      if (!b.round && pt.x >= b.rect.x && pt.x <= b.rect.x + b.rect.w && pt.y >= b.rect.y && pt.y <= b.rect.y + b.rect.h) return b
    }
    return null
  }
  // A drag: what moves while it lasts (from where it began), and what happens when it is let go (or a click, when it did not move).
  const drag = (e: ReactPointerEvent, move: (d: { x: number; y: number }, ev: PointerEvent) => void, up: (moved: boolean, ev: PointerEvent) => void) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    const sx = e.clientX, sy = e.clientY
    let moved = false
    const mv = (ev: PointerEvent) => {
      const d = { x: ev.clientX - sx, y: ev.clientY - sy }
      if (!moved && Math.hypot(d.x, d.y) < 4) return
      moved = true
      move(d, ev)
    }
    const end = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setGhost(null)
      up(moved, ev)
    }
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  // A change while dragging, made from the plan as it was when the drag began; what refused it is said when it is let go.
  const live = (pid: string) => {
    const orig = planOf(pid)
    let why: string | null = null
    return {
      orig,
      set: (fn: (plan: SchedulePlan) => Edit) => {
        if (!orig) return
        const next = fn(orig)
        if (refused(next)) { why = next.refused; return }
        why = null
        data.setPlan(pid, () => next)
      },
      why: () => why,
    }
  }
  const openPhase = (b: PhaseBox) => { setFloat({ kind: 'phase', projectId: b.projectId, phaseId: b.phase.id }); setGoal(null) }

  const phaseDown = (e: ReactPointerEvent, b: PhaseBox) => {
    if (b.round) { drag(e, () => {}, moved => { if (moved) say(`Round ${b.round!.r} follows the round before it by itself: move the first round.`); else openPhase(b) }); return }
    const l = live(b.projectId)
    drag(e, d => l.set(p => movePhase(p, b.phase.id, Math.round(along(d) / perDay))), moved => {
      if (!moved) openPhase(b)
      else if (l.why()) say(l.why()!)
      else say(`Moved ${b.phase.id} ${b.phase.title}. What follows it moves too.`)
    })
  }
  const endDown = (e: ReactPointerEvent, b: PhaseBox) => {
    const l = live(b.projectId)
    drag(e, (_d, ev) => l.set(p => setPhaseEnd(p, b.phase.id, addDays(layout.dayAt(along(point(ev))), -1), b.span.start)), moved => {
      if (moved && l.why()) say(l.why()!)
    })
  }
  const msDown = (e: ReactPointerEvent, mk: { projectId: string; phaseId: string; m: MsMark['m']; round: number | null }) => {
    if ((e.target as HTMLElement).closest('.sgKnob')) return
    if (mk.round) { drag(e, () => {}, moved => { if (moved) say(`${mk.m.key} is in a later round: move it in the first.`) }); return }
    const l = live(mk.projectId)
    const span = board.spanOf(mk.projectId, mk.phaseId)
    let mode: 'move' | 'share' | null = null
    drag(e, (d, ev) => {
      if (!mode) mode = Math.abs(across(d)) > Math.abs(along(d)) ? 'share' : 'move'
      if (mode === 'share') { const pt = point(ev); setGhost({ ...pt, text: `Share ${mk.m.key}: drop it on a phase in another lane` }); return }
      if (!span) return
      const day = layout.dayAt(along(point(ev)))
      if (mk.m.last) l.set(p => setPhaseEnd(p, mk.phaseId, day, span.start))
      else l.set(p => moveMilestone(p, mk.phaseId, mk.m.n, daysBetween(span.start, day) / Math.max(1, span.len)))
    }, (moved, ev) => {
      if (!moved) { const b = layout.phases.find(q => q.projectId === mk.projectId && q.phase.id === mk.phaseId && !q.round); if (b) openPhase(b); return }
      if (mode === 'share') {
        const b = hit(point(ev))
        if (!b) { say(`Drop it on a phase in another lane to share ${mk.m.key}.`); return }
        if (b.projectId !== mk.projectId) { say('A milestone is shared within its project.'); return }
        apply(mk.projectId, p => shareMilestone(p, mk.m.key, b.phase.id, !!mk.m.reached), `${b.phase.id} ${b.phase.title} now ends at ${mk.m.key}: one date for both lanes, reached when both are.`)
      } else if (l.why()) say(l.why()!)
    })
  }
  const knobDown = (e: ReactPointerEvent, mk: { projectId: string; m: MsMark['m'] }) => {
    drag(e, (_d, ev) => { const pt = point(ev); setGhost({ ...pt, text: `Start a phase after ${mk.m.key}` }) }, (moved, ev) => {
      if (!moved) { say(`Drag the dot onto a phase to make it start after ${mk.m.key}.`); return }
      const b = hit(point(ev))
      if (!b || b.projectId !== mk.projectId) { say(`Drop it on a phase of this project to make it start after ${mk.m.key}.`); return }
      apply(mk.projectId, p => linkAfter(p, mk.m.key, b.phase.id), `${b.phase.id} now starts the day after ${mk.m.key} is reached.`)
    })
  }
  const cardDown = (e: ReactPointerEvent, c: CardBox, box: PhaseBox | null) => {
    const open = () => setFloat(f => (f?.kind === 'card' && f.itemId === c.item.id ? null : { kind: 'card', projectId: c.projectId, itemId: c.item.id }))
    if (c.fresh) { drag(e, () => {}, moved => { if (moved) say(`${c.item.title} is fresh in this round: change it in the first round.`); else if (box) openPhase(box) }); return }
    if (c.projectId === OWN) { drag(e, () => {}, moved => { if (!moved) open() }); return }
    const l = live(c.projectId)
    const len = box ? (x ? box.rect.w : box.rect.h - 26) : 1
    let into: PhaseBox | null = null
    drag(e, (d, ev) => {
      const pt = point(ev)
      const over = hit(pt)
      into = over && over.projectId === c.projectId && over.phase.id !== c.item.phaseId ? over : null
      if (into || !box) { setGhost({ ...pt, text: into ? `Move ${c.item.title} into ${into.phase.id}` : `Drop ${c.item.title} on a phase to move it there` }); return }
      setGhost(null)
      const row = Math.max(0, c.item.row + Math.round(across(d) / (x ? 30 : 104)))
      l.set(p => placeItem(p, c.item.id, c.item.at[0] + along(d) / Math.max(1, len), row))
    }, moved => {
      if (!moved) { open(); return }
      if (into) {
        const target = into
        apply(c.projectId, p => moveItemToPhase(l.orig ?? p, c.item.id, target.phase.id), `Moved ${c.item.title} into ${target.phase.id}.`)
      }
    })
  }

  // ---- the keyboard: a phase, a milestone or a card moves by a day (a week with Shift) with Alt and the arrows along the timeline
  const step = (e: KeyboardEvent) => {
    if (!e.altKey) return 0
    const back = x ? e.key === 'ArrowLeft' : e.key === 'ArrowUp'
    const on = x ? e.key === 'ArrowRight' : e.key === 'ArrowDown'
    return back || on ? (on ? 1 : -1) * (e.shiftKey ? 7 : 1) : 0
  }
  const phaseKey = (e: KeyboardEvent, b: PhaseBox) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPhase(b); return }
    const days = step(e)
    if (days && !b.round) { e.preventDefault(); apply(b.projectId, p => movePhase(p, b.phase.id, days)) }
  }
  const msKey = (e: KeyboardEvent, mk: MsMark | Shared, phaseId: string) => {
    const days = step(e)
    if (!days || ('round' in mk && mk.round)) return
    e.preventDefault()
    const span = board.spanOf(mk.projectId, phaseId)
    if (!span) return
    const day = addDays(mk.m.reached ?? mk.m.date, days)
    if (mk.m.last) apply(mk.projectId, p => setPhaseEnd(p, phaseId, day, span.start))
    else apply(mk.projectId, p => moveMilestone(p, phaseId, mk.m.n, daysBetween(span.start, day) / Math.max(1, span.len)))
  }
  const cardKey = (e: KeyboardEvent, c: CardBox, box: PhaseBox | null) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFloat({ kind: 'card', projectId: c.projectId, itemId: c.item.id }); return }
    const days = step(e)
    if (!days || !box || c.fresh) return
    e.preventDefault()
    apply(c.projectId, p => placeItem(p, c.item.id, c.item.at[0] + days / Math.max(1, box.span.len)))
  }

  // ---- lanes and phases made here
  const newPhase = (pid: string, laneId: string) => {
    const plan = planOf(pid)
    if (!plan) return
    const made = addPhase(plan, laneId, 'A new phase', today)
    data.setPlan(pid, () => made.plan)
    setFloat({ kind: 'phase', projectId: pid, phaseId: made.phase.id })
    say(`Made ${made.phase.id}: name it and set it up here.`)
  }
  const newLane = (pid: string) => {
    const plan = planOf(pid)
    if (!plan) return
    const made = addLane(plan, 'A new lane')
    data.setPlan(pid, () => made.plan)
    setFloat({ kind: 'lane', projectId: pid, laneId: made.lane.id })
  }

  // What is written on a phase or card kept in view as the timeline scrolls: its start along, or (a phase's head, time running down) the head itself.
  const keepAlong = (r: Rect, room: number, head = false): CSSProperties => {
    if (x) return { paddingLeft: 6 + Math.max(0, Math.min(r.w - room, scroll.l - r.x)) }
    const by = Math.max(0, Math.min(r.h - 40, scroll.t - r.y + layout.origin))
    return head ? { top: by } : { paddingTop: 3 + by }
  }
  const floatPhase = float?.kind === 'phase' ? planOf(float.projectId)?.phases.find(p => p.id === float.phaseId) ?? null : null
  const floatItem = float?.kind === 'card'
    ? (float.projectId === OWN ? data.writer?.own.items : planOf(float.projectId)?.items)?.find(i => i.id === float.itemId) ?? null
    : null
  const floatLane = float?.kind === 'lane' ? planOf(float.projectId)?.lanes.find(l => l.id === float.laneId) ?? null : null
  useEffect(() => { if (float?.kind === 'phase') needFacts(float.projectId) }, [float, needFacts])

  const lanesById = (pid: string) => new Map((planOf(pid)?.lanes ?? []).map(l => [l.id, l]))
  return (
    <div className={`sgTl sgTl--${axis}`}>
      <div className="sgTlBar">
        <button type="button" className="sgIb" aria-label="Zoom out" title="Zoom out (Ctrl and the wheel)" onClick={() => setPerWeek(Math.max(ZOOM_MIN, Math.round(perWeek / 1.25)))}><ZoomOutIcon size={16} /></button>
        <input type="range" min={ZOOM_MIN} max={ZOOM_MAX} value={perWeek} onChange={e => setPerWeek(Number(e.target.value))} aria-label="Zoom" title="Zoom: how wide a week is" className="sgZoom" />
        <button type="button" className="sgIb" aria-label="Zoom in" title="Zoom in (Ctrl and the wheel)" onClick={() => setPerWeek(Math.min(ZOOM_MAX, Math.round(perWeek * 1.25)))}><ZoomInIcon size={16} /></button>
        <button type="button" className="sgBtn" onClick={toToday} title="Find today"><TodayIcon size={14} />Today</button>
        {(layout.pastCount > 0 || past) && (
          <button type="button" className="sgBtn" aria-pressed={past} onClick={() => setPast(!past)} title={past ? 'Fold the past away' : 'Show the phases done before these weeks'}>
            <HistoryIcon size={14} />{past ? 'Fold the past' : `The past (${layout.pastCount})`}
          </button>
        )}
        <span className="sgGrow" />
        <span className="sgHint sgNoWrap">Drag a phase to move it, its end to change its deadline; drag a milestone along to move it, or across to share it.</span>
      </div>
      <div ref={scroller} className="sgTlScroll" onScroll={e => setScroll({ l: e.currentTarget.scrollLeft, t: e.currentTarget.scrollTop })} role="group" aria-label="The timeline" tabIndex={0}>
        <div ref={inner} className="sgTlIn" style={x ? { width: layout.length, height: Math.max(layout.cross, 120) } : { height: layout.length, width: Math.max(layout.cross, 120) }}>
          {layout.ticks.map(t => <i key={t.key} className={t.month ? 'sgTlWk sgTlWk--mo' : 'sgTlWk'} style={x ? { left: t.at, top: 0, width: 1, height: layout.cross } : { top: t.at, left: 0, height: 1, width: layout.cross }} />)}
          {layout.lanes.map(l => (
            <div key={l.key} className={['sgTlLane', l.kind === 'group' && 'sgTlLane--group', l.separate && 'sgTlLane--sep'].filter(Boolean).join(' ')}
              style={{ ...(x ? { left: 0, top: l.at, width: layout.length, height: l.size } : { top: 0, left: l.at, height: layout.length, width: l.size }), ...hue(l.hue) }}>
              {l.bars.map(b => <span key={b.key} className="sgTlBar1" style={{ ...cssRect({ ...b.rect, [x ? 'y' : 'x']: (x ? b.rect.y : b.rect.x) - l.at }), ...hue(b.hue) }} title={b.title} />)}
            </div>
          ))}
          <i className="sgTlToday" style={x ? { left: layout.today - 1, top: layout.axisSize, width: 2, height: layout.cross - layout.axisSize } : { top: layout.today - 1, left: layout.axisSize, height: 2, width: layout.cross - layout.axisSize }} aria-hidden="true" />
          {layout.estimates.map(est => <i key={est.key} className={est.late ? 'sgEst sgEst--late' : 'sgEst'} style={cssRect(est.rect)} title={est.title} />)}
          {layout.phases.map(b => {
            const pct = Math.round(b.span.prog * 100)
            const label = b.round ? `${b.phase.id} ${b.phase.title}, round ${b.round.r}${b.round.ghost ? ', if it is needed' : ''}` : `${b.phase.id} ${b.phase.title}, ${deadlineSays(b.phase, b.span.end)}, ${pct}% done`
            const chosen = float?.kind === 'phase' && float.projectId === b.projectId && float.phaseId === b.phase.id
            return (
              <div key={b.key} className={['sgPh', b.round && 'sgPh--round', b.round?.ghost && 'sgPh--ghost', chosen && 'sgPh--sel', b.phase.done && 'sgPh--done'].filter(Boolean).join(' ')}
                style={{ ...cssRect(b.rect), ...hue(b.hue) }} role="button" tabIndex={0} aria-label={`Phase ${label}: open it`} title={b.round ? `${label}: its items fresh` : `${label}. Click to open it, drag to move it.`}
                onPointerDown={e => phaseDown(e, b)} onKeyDown={e => phaseKey(e, b)}>
                <div className="sgPhHead" style={keepAlong(b.rect, 220, true)}>
                  <b>{b.phase.id}{b.round ? `·${b.round.r}` : ''}</b><span className="sgClip">{b.phase.title}</span>
                  {!b.round && <span className={b.span.late ? 'sgPhDl sgPhDl--late' : 'sgPhDl'}>{deadlineSays(b.phase, b.span.end)}</span>}
                  {!b.round && b.phase.after.length > 0 && <span className="sgPhDl">after {b.phase.after.join(', ')}</span>}
                  {!b.round && <span className="sgNum sgPhDl">{pct}%</span>}
                  {!b.round && <i className="sgPhProg" style={{ width: `${pct}%` }} />}
                </div>
                {!b.round && !b.phase.done && <i className="sgPhEnd" onPointerDown={e => endDown(e, b)} title={b.phase.shareEnd ? `It ends at ${b.phase.shareEnd}, shared: move that milestone` : b.phase.deadline.kind === 'free' ? 'A free phase ends when its work is done' : 'Drag to change the deadline'} />}
              </div>
            )
          })}
          {layout.phases.flatMap(b => b.cards.map(c => {
            const count = c.fresh ? '' : c.item.kind === 'routine' ? repeatShort(c.item.repeat) : cardCount(c.item)
            const share = c.item.kind === 'goal' && !c.fresh ? Math.round(board.goalShare(c.projectId, c.item) * 100) : null
            const open = float?.kind === 'card' && float.itemId === c.item.id
            return (
              <div key={c.key} className={['sgCard', `sgCard--${c.item.kind}`, c.fresh && 'sgCard--fresh', open && 'sgCard--open', (c.item.done && !c.fresh) && 'sgCard--done'].filter(Boolean).join(' ')}
                style={{ ...cssRect(c.rect), ...hue(b.hue), ...keepAlong(c.rect, 120) }} role="button" tabIndex={0}
                aria-label={`${KIND[c.item.kind]} ${c.item.title}${count ? `, ${count}` : ''}${share !== null ? `, ${share}%` : ''}: open it`}
                title={c.fresh ? `${KIND[c.item.kind]}: ${c.item.title}, fresh in this round` : `${KIND[c.item.kind]}: ${c.item.title}. Click to open it; drag it along, or onto another phase.`}
                onPointerDown={e => cardDown(e, c, b)} onKeyDown={e => cardKey(e, c, b)}>
                {kindIcon(c.item.kind)}<span className="sgClip">{c.item.title}</span>{count && <span className="sgCnt">{count}</span>}
                {share !== null && <i className="sgGoalBar" style={{ width: `${share}%` }} />}
              </div>
            )
          }))}
          {layout.phases.flatMap(b => b.ms.map(mk => (
            <div key={mk.key} className={['sgMs', x && 'sgMs--v', mk.m.reached && 'sgMs--reached', mk.round && 'sgMs--round'].filter(Boolean).join(' ')} style={cssRect(mk.rect)}
              role="button" tabIndex={0} aria-label={`Milestone ${mk.m.key}, ${mk.m.title || 'a stage'}, ${mk.m.reached ? `reached ${shortDate(mk.m.reached)}` : `${mk.m.locked ? '' : 'about '}${shortDate(mk.m.date)}`}`}
              title={`${mk.m.key} ${mk.m.title}: reached when every item before it is done. Drag it along to move it, or across onto a phase in another lane to share it; drag its dot onto a phase to make that phase start here.`}
              onPointerDown={e => msDown(e, mk)} onKeyDown={e => msKey(e, mk, mk.phaseId)}>
              <span>{mk.m.key}{mk.m.reached ? ' ✓' : ''}</span>
              {!mk.m.reached && !mk.round && <i className="sgKnob" onPointerDown={e => knobDown(e, mk)} title={`Drag onto a phase to make it start after ${mk.m.key}`} />}
            </div>
          )))}
          {layout.shared.map(s => (
            <div key={s.key} className={['sgMs', 'sgMs--shared', x && 'sgMs--v', s.m.reached && 'sgMs--reached'].filter(Boolean).join(' ')} style={cssRect(s.rect)} role="button" tabIndex={0}
              aria-label={`Milestone ${s.m.key}, ${s.m.title || 'a stage'}, shared with ${s.m.sharedBy.join(', ')}, ${shortDate(s.m.reached ?? s.m.date)}`}
              title={`${s.m.key} ${s.m.title}, shared with ${s.m.sharedBy.join(', ')}: one date for every lane, reached when all are; what follows it in any lane waits for it.`}
              onPointerDown={e => msDown(e, { projectId: s.projectId, phaseId: s.ownerId, m: s.m, round: null })} onKeyDown={e => msKey(e, s, s.ownerId)}>
              <span>{s.m.key}{s.m.reached ? ' ✓' : ''}</span>
              {!s.m.reached && <i className="sgKnob" onPointerDown={e => knobDown(e, s)} title={`Drag onto a phase to make it start after ${s.m.key}`} />}
            </div>
          ))}
          {layout.loose.map(c => (
            <div key={c.key} className={['sgCard', 'sgCard--loose', `sgCard--${c.item.kind}`, float?.kind === 'card' && float.itemId === c.item.id && 'sgCard--open'].filter(Boolean).join(' ')}
              style={{ ...cssRect(c.rect), ...hue(board.hueOfItem(c.projectId, c.item)), ...keepAlong(c.rect, 200) }} role="button" tabIndex={0}
              aria-label={`${KIND[c.item.kind]} ${c.item.title}, not in a phase: open it`} title={`${KIND[c.item.kind]}, not in a phase${c.item.repeat ? `: ${repeatShort(c.item.repeat)}` : ''}. Drag it onto a phase to move it there.`}
              onPointerDown={e => cardDown(e, c, null)} onKeyDown={e => cardKey(e, c, null)}>
              {kindIcon(c.item.kind)}<span className="sgClip">{c.item.title}{c.item.repeat && repeatShort(c.item.repeat) ? ` · ${repeatShort(c.item.repeat)}` : ''}</span>
            </div>
          ))}
          {/* the weeks, kept in view */}
          <div className="sgTlAxis" style={x ? { left: 0, top: scroll.t, width: layout.length, height: layout.axisSize } : { top: 0, left: scroll.l, height: layout.length, width: layout.axisSize }} aria-hidden="true">
            {layout.ticks.map(t => (
              <span key={t.key} className={t.month ? 'sgTlTick sgTlTick--mo' : 'sgTlTick'} style={x ? { left: t.at + 3, top: t.month ? 2 : 17 } : { top: t.at + 3, left: 6 }}>
                {x ? (t.month ? `${shortDate(t.label).split(' ')[1]} ${t.label.slice(0, 4)} · ${Number(t.label.slice(8, 10))}` : Number(t.label.slice(8, 10))) : shortDate(t.label)}
              </span>
            ))}
          </div>
          <span className="sgTlNow" style={x ? { left: layout.today - 18, top: scroll.t + layout.axisSize + 2 } : { top: layout.today - 7, left: scroll.l + layout.axisSize + 2 }} aria-hidden="true">Today</span>
          {/* the lanes' names, kept in view (over a band of their own when time runs down) */}
          {!x && <div className="sgTlHeadBand" style={{ top: scroll.t, left: 0, width: layout.cross, height: layout.origin }} aria-hidden="true" />}
          {layout.lanes.map(l => {
            const lane = l.laneId ? lanesById(l.projectId).get(l.laneId) : null
            const pos: CSSProperties = x ? { left: scroll.l + 4, top: l.at + (l.kind === 'group' ? 4 : 2) } : { top: scroll.t + (l.kind === 'group' ? 4 : 24), left: l.at + 2, maxWidth: Math.max(60, l.size - 4) }
            if (l.kind === 'group') {
              const shut = l.folded
              return (
                <div key={`lab:${l.key}`} className="sgTlLab sgTlLab--group" style={{ ...pos, ...hue(l.hue) }}>
                  <button type="button" className="sgIb sgIb--sm" aria-label={`${shut ? 'Open' : 'Fold'} ${l.title}`} title={`${shut ? 'Open' : 'Fold'} ${l.title}`} aria-expanded={!shut} onClick={() => setFolded({ ...folded, [l.projectId]: !shut })}>
                    {shut ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}
                  </button>
                  <i className="sgDot" /><b className="sgClip">{l.title}</b>
                  {!shut && l.projectId !== OWN && !fixedPlan(l.projectId) && <button type="button" className="sgIb sgIb--sm" aria-label={`Add a lane to ${l.title}`} title={`Add a lane to ${l.title}`} onClick={() => newLane(l.projectId)}><PlusIcon size={14} /></button>}
                </div>
              )
            }
            return (
              <div key={`lab:${l.key}`} className="sgTlLab" style={{ ...pos, ...hue(l.hue) }}>
                <i className="sgDot" />
                {lane && !fixedPlan(l.projectId) ? <button type="button" className="sgTlLabName sgClip" onClick={() => setFloat({ kind: 'lane', projectId: l.projectId, laneId: lane.id })} title={`${l.title}: rename it, or set it on its own`}>{l.title}</button> : <b className="sgClip">{l.title}</b>}
                {lane && !lane.separate && !fixedPlan(l.projectId) && <button type="button" className="sgIb sgIb--sm" aria-label={`Add a phase to ${l.title}`} title={`Add a phase to ${l.title}`} onClick={() => newPhase(l.projectId, lane.id)}><PlusIcon size={14} /></button>}
                {l.done.map(d => <button key={d.phaseId} type="button" className="sgTag sgTag--done" onClick={() => setPast(true)} title={`${d.phaseId} ${d.title}, done ${shortDate(d.done)}: show the past`}>{d.phaseId} ✓</button>)}
              </div>
            )
          })}
          {ghost && <span className="sgGhost" style={{ left: ghost.x + 12, top: ghost.y + 12 }}>{ghost.text}</span>}
        </div>
      </div>

      {float?.kind === 'phase' && floatPhase && planOf(float.projectId) && (
        <PhaseEditor
          projectId={float.projectId} plan={planOf(float.projectId)!} phase={floatPhase} board={board} today={today} facts={facts[float.projectId]}
          onChange={(fn, done) => apply(float.projectId, fn, done)} onOpen={phaseId => setFloat({ kind: 'phase', projectId: float.projectId, phaseId })}
          onGoal={itemId => { needFacts(float.projectId); setGoal({ projectId: float.projectId, phaseId: floatPhase.id, itemId }) }} onClose={() => setFloat(null)} say={say}
          onKeep={data.writer ? () => {
            const entry = phaseEntry(planOf(float.projectId)!, floatPhase.id, data.writer?.library ?? [])
            if (entry) { data.setLibrary(l => [...l, entry]); say(`${floatPhase.title || floatPhase.id} is in your library, under Phases, in the Writer's settings.`) }
          } : undefined}
        />
      )}
      {float?.kind === 'card' && floatItem && (
        <CardFloat item={floatItem} projectId={float.projectId} board={board} today={today}
          onChange={fn => { if (float.projectId === OWN) data.setOwn(o => fn(o)); else data.setPlan(float.projectId, p => fn(p)) }}
          onPhase={() => { const ph = floatItem.phaseId; if (ph) setFloat({ kind: 'phase', projectId: float.projectId, phaseId: ph }) }}
          onGoal={() => { needFacts(float.projectId); setGoal({ projectId: float.projectId, phaseId: floatItem.phaseId, itemId: floatItem.id }) }}
          onKeep={data.writer && floatItem.kind !== 'goal' && !actionsFor?.(float.projectId, floatItem) ? () => keepItem(floatItem) : undefined}
          actions={actionsFor?.(float.projectId, floatItem)}
          onClose={() => setFloat(null)} />
      )}
      {float?.kind === 'lane' && floatLane && (
        <LaneFloat title={floatLane.title} separate={floatLane.separate} empty={!planOf(float.projectId)!.phases.some(p => p.laneId === floatLane.id) && !planOf(float.projectId)!.items.some(i => i.laneId === floatLane.id)}
          onRename={title => data.setPlan(float.projectId, p => ({ ...p, lanes: p.lanes.map(l => (l.id === floatLane.id ? { ...l, title } : l)) }))}
          onSeparate={separate => apply(float.projectId, p => (separate && p.phases.some(q => q.laneId === floatLane.id) ? { refused: 'A lane on its own holds no phases: move them to another lane first.' } : { ...p, lanes: p.lanes.map(l => (l.id === floatLane.id ? { ...l, separate } : l)) }))}
          onRemove={() => { data.setPlan(float.projectId, p => ({ ...p, lanes: p.lanes.filter(l => l.id !== floatLane.id) })); setFloat(null) }}
          onClose={() => setFloat(null)} />
      )}
      {goal && planOf(goal.projectId) && (
        <GoalBuilder plan={planOf(goal.projectId)!} phaseId={goal.phaseId} itemId={goal.itemId} facts={facts[goal.projectId]} today={today}
          onSave={(fn, done) => { if (apply(goal.projectId, fn, done)) setGoal(null) }} onClose={() => setGoal(null)} />
      )}
    </div>
  )
}

/** A change to a plan or to the writer's own items: both hold items and their times. */
type PlanFn = <T extends { items: Item[]; occurrences: SchedulePlan['occurrences'] }>(plan: T) => T

// ---- a card opened on the timeline: its tasks to tick, and where it is
function CardFloat({ item, projectId, board, today, onChange, onPhase, onGoal, onClose, onKeep, actions }: {
  item: Item; projectId: string; board: Board; today: string
  onChange: (fn: PlanFn) => void
  onPhase: () => void; onGoal: () => void; onClose: () => void
  onKeep?: () => void
  actions?: ItemAction[]
}) {
  const share = item.kind === 'goal' ? Math.round(board.goalShare(projectId, item) * 100) : null
  return (
    <section className="sgFloat sgTlFloat" style={hue(board.hueOfItem(projectId, item))} aria-label={item.title}>
      <div className="sgFHead sgFHead--hued">{kindIcon(item.kind, 16)}<h3 className="sgGrow sgClip">{item.title}</h3>
        {onKeep && <button type="button" className="sgIb" aria-label={`Keep ${item.title} in your library`} title="Keep it in your library, to copy into any project" onClick={onKeep}><LibraryIcon size={16} /></button>}
        <button type="button" className="sgIb" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button></div>
      <div className="sgFBody">
        <p className="sgHint">{[KIND[item.kind], item.phaseId ? `in ${item.phaseId}` : 'not in a phase', item.repeat && repeatShort(item.repeat)].filter(Boolean).join(' · ')}</p>
        {item.kind === 'exercise' && item.exercise && <p className="sgSerif">{item.exercise.prompt}</p>}
        {actions && actions.length > 0 && <div className="sgWrap">{actions.map(a => <button key={a.label} type="button" className={a.main ? 'sgBtn sgBtn--main' : 'sgBtn'} onClick={a.run}>{a.label}</button>)}</div>}
        {share !== null && <p>{share}% there <button type="button" className="sgBtn" onClick={onGoal}>Change what it counts</button></p>}
        {item.steps.length > 0 && (
          <div className="sgSec"><span className="sgLab">{item.kind === 'process' ? 'Its tasks, in order' : item.kind === 'checklist' ? 'Its tasks, together' : 'Each time'}</span>
            {item.steps.map((s, k) => (
              <label key={s.id} className={s.done ? 'sgCk sgCk--done' : 'sgCk'}>
                <input type="checkbox" checked={s.done} disabled={item.kind === 'routine' || (item.kind === 'process' && k > 0 && !item.steps[k - 1].done && !s.done)} onChange={() => onChange(p => tickStep(p, item.id, k, today))} />
                <span className="sgGrow">{s.text}</span>{s.date && <span className="sgNum">{shortDate(s.date)}</span>}
              </label>
            ))}
          </div>
        )}
      </div>
      <div className="sgFFoot">
        {item.kind === 'task' && <button type="button" className={item.done ? 'sgBtn' : 'sgBtn sgBtn--main'} onClick={() => onChange(p => setDone(p, item.id, item.done ? null : today))}>{item.done ? 'Not done' : 'Done'}</button>}
        {item.phaseId && <button type="button" className="sgBtn" onClick={onPhase}>Open {item.phaseId}</button>}
        <span className="sgGrow" />
        <button type="button" className="sgIb" aria-label={`Remove ${item.title}`} title={`Remove ${item.title}`} onClick={() => { onChange(p => ({ ...p, items: p.items.filter(i => i.id !== item.id), occurrences: p.occurrences.filter(o => o.itemId !== item.id) })); onClose() }}><TrashIcon size={16} /></button>
      </div>
    </section>
  )
}

// ---- a lane: its name, on its own or joined, and taken out when empty
function LaneFloat({ title, separate, empty, onRename, onSeparate, onRemove, onClose }: {
  title: string; separate: boolean; empty: boolean; onRename: (title: string) => void; onSeparate: (separate: boolean) => void; onRemove: () => void; onClose: () => void
}) {
  const [name, setName] = useState(title)
  return (
    <section className="sgFloat sgTlFloat" aria-label={`The lane ${title}`}>
      <div className="sgFHead"><h3 className="sgGrow sgClip">The lane</h3><button type="button" className="sgIb" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button></div>
      <div className="sgFBody">
        <label className="sgFld"><span>Name</span><input value={name} autoFocus onChange={e => setName(e.target.value)} onBlur={() => name.trim() && name !== title && onRename(name.trim())} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
        <label className="sgCk"><input type="checkbox" checked={separate} onChange={() => onSeparate(!separate)} /><span>On its own: routines, lists and tasks of the project, not tied to the other lanes (it holds no phases)</span></label>
      </div>
      <div className="sgFFoot"><span className="sgGrow" />
        <button type="button" className="sgBtn" disabled={!empty} onClick={onRemove} title={empty ? 'Take the lane out' : 'Move its phases and items out first'}><TrashIcon size={14} />Take it out</button>
      </div>
    </section>
  )
}
