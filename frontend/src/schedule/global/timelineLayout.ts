// The focused timeline's layout (docs/requirements/schedule-v1.md, The timeline; roadmap GS7): where each lane, phase, card and milestone sits, in
// pixels, from the board. Time runs across (`x`, a wide tile) or down (`y`, a tall one). Pure, so the component only draws and drags.
//
// - At the writer level each project is a group of its lanes, folding to one line with its phases end to end; the writer's own items are a group
//   of their own at the end.
// - A lane's phases stand in their stacks (phases of one stack that overlap get a row each); a phase is as big as its rows of cards.
// - The past folds away: phases done before the weeks shown are listed on their lane, until the past is shown.

import type { Item, Phase } from '../../api/scheduleApi'
import { ONGOING_LANE } from '../../api/scheduleApi'
import { addDays, daysBetween, maxDay, minDay, weekdayOf } from '../../lib/schedule/dates'
import type { MilestoneSpan, PhaseSpan, RoundSpan } from '../../lib/schedule/spans'
import { OWN, OWN_HUE, type Board, type BoardPhase } from './board'

export type Axis = 'x' | 'y'
export interface Rect { x: number; y: number; w: number; h: number }

export interface LayoutInput {
  board: Board
  axis: Axis
  /** Pixels a day. */
  perDay: number
  /** Project groups folded to one line. */
  folded: Record<string, boolean>
  /** The past shown, not folded away. */
  past: boolean
  /** The writer's own items, as a group of their own (the writer level). */
  own?: Item[]
}

export interface Bar { key: string; title: string; rect: Rect; hue: number }
export interface LaneRow {
  key: string
  kind: 'group' | 'lane'
  projectId: string
  laneId: string | null
  title: string
  hue: number
  separate: boolean
  folded: boolean
  /** Its place across, and its size across. */
  at: number
  size: number
  /** A folded group's phases, end to end. */
  bars: Bar[]
  /** Phases done before the weeks shown. */
  done: Array<{ phaseId: string; title: string; done: string }>
}
export interface CardBox { key: string; projectId: string; item: Item; rect: Rect; fresh: boolean; loose: boolean }
export interface MsMark { key: string; projectId: string; phaseId: string; m: MilestoneSpan; rect: Rect; round: number | null }
export interface PhaseBox {
  key: string
  projectId: string
  phase: Phase
  span: PhaseSpan
  round: RoundSpan | null
  rect: Rect
  hue: number
  cards: CardBox[]
  ms: MsMark[]
}
export interface Shared { key: string; projectId: string; ownerId: string; m: MilestoneSpan; rect: Rect }
export interface Estimate { key: string; rect: Rect; late: boolean; title: string }
export interface Tick { key: string; at: number; label: string; month: boolean }

export interface Layout {
  axis: Axis
  from: string
  to: string
  perDay: number
  /** Where a day starts along, and the day at a place along. */
  at: (day: string) => number
  dayAt: (px: number) => string
  /** The size along and across of everything. */
  length: number
  cross: number
  /** The axis's size across (its band), and where the lanes start along (past their names, in a tall tile). */
  axisSize: number
  origin: number
  lanes: LaneRow[]
  phases: PhaseBox[]
  loose: CardBox[]
  estimates: Estimate[]
  shared: Shared[]
  ticks: Tick[]
  today: number
  /** Phases folded away as the past. */
  pastCount: number
}

export const HEAD = 26
const RH = 30
const CW = 104
const GAP = 14
const LABEL = 22
const GROUP = 28
const GROUP_FOLDED = 34
const MIN_LANE = 44

const lastEnd = (span: PhaseSpan) => span.rounds.reduce((d, r) => maxDay(d, r.end), span.end)

export function layoutTimeline(input: LayoutInput): Layout {
  const { board, axis, perDay, folded, past } = input
  const x = axis === 'x'
  const today = board.today
  const all = board.phases
  const live = all.filter(p => !p.phase.done)
  // The weeks shown: from a fortnight back (or the earliest phase still under way), to three months on (or the last end), from a Monday.
  let first = addDays(today, -14)
  for (const p of past ? all : live) first = minDay(first, p.span.start)
  first = addDays(first, -weekdayOf(first))
  let last = addDays(today, 84)
  for (const p of all) last = maxDay(last, lastEnd(p.span))
  last = addDays(last, 14)
  const axisSize = x ? 34 : 70
  const origin = x ? 8 : 44
  const at = (day: string) => origin + daysBetween(first, day) * perDay
  const dayAt = (px: number) => addDays(first, Math.round((px - origin) / perDay))
  const length = at(last) + 24
  const away = (p: BoardPhase) => !past && !!p.phase.done && p.span.end < first

  const lanes: LaneRow[] = []
  const phases: PhaseBox[] = []
  const loose: CardBox[] = []
  const estimates: Estimate[] = []
  let cross = axisSize
  const groups = board.projects.length > 1 || (input.own?.length ?? 0) > 0

  const place = (a: number, b: number, c: number, size: number): Rect => (x ? { x: a, y: c, w: Math.max(30, b - a), h: size } : { x: c, y: a, w: size, h: Math.max(30, b - a) })

  const looseCard = (projectId: string, item: Item, c: number): CardBox => {
    const a = at(maxDay(first, addDays(today, -21))), b = length - 34
    return { key: `${projectId}:${item.id}`, projectId, item, rect: x ? { x: a, y: c, w: b - a, h: 26 } : { x: c, y: a, w: 26, h: b - a }, fresh: false, loose: true }
  }

  for (const project of board.projects) {
    const plan = board.plans[project.id]
    if (!plan) continue
    const mine = all.filter(p => p.projectId === project.id)
    if (groups) {
      const shut = !!folded[project.id]
      const size = shut ? GROUP_FOLDED : GROUP
      const bars: Bar[] = shut
        ? mine.filter(p => !away(p)).flatMap(p => [
          { key: p.phase.id, title: `${p.phase.id} ${p.phase.title}`, start: p.span.start, end: p.span.end },
          ...p.span.rounds.map(r => ({ key: `${p.phase.id}:${r.r}`, title: `${p.phase.id} ${p.phase.title}, round ${r.r}`, start: r.start, end: r.end })),
        ].map(b => ({ key: b.key, title: b.title, rect: place(at(b.start), at(b.end), cross + 5, size - 10), hue: p.hue })))
        : []
      lanes.push({ key: `g:${project.id}`, kind: 'group', projectId: project.id, laneId: null, title: project.title, hue: project.hue, separate: false, folded: shut, at: cross, size, bars, done: [] })
      cross += size
      if (shut) continue
    }
    const sorted = [...plan.lanes].sort((a, b) => a.order - b.order)
    for (const lane of sorted) {
      const inLane = mine.filter(p => (p.phase.laneId ?? '') === lane.id)
      const shown = inLane.filter(p => !away(p))
      const done = inLane.filter(away).map(p => ({ phaseId: p.phase.id, title: p.phase.title, done: p.phase.done! }))
      const items = plan.items.filter(i => !i.phaseId && (i.laneId === lane.id || (!i.laneId && lane.id === ONGOING_LANE)))
      if (!shown.length && !items.length && !done.length && lane.separate) continue
      const start = cross
      let c = cross + (x ? LABEL : 6)
      // Stacks, and rows within a stack for phases that overlap all the same.
      const stacks = [...new Set(shown.map(p => p.phase.stack))].sort((a, b) => a - b)
      for (const s of stacks) {
        const rows: BoardPhase[][] = []
        for (const p of shown.filter(q => q.phase.stack === s).sort((a, b) => (a.span.start < b.span.start ? -1 : a.span.start > b.span.start ? 1 : a.phase.order - b.phase.order))) {
          const row = rows.find(r => lastEnd(r[r.length - 1].span) < p.span.start)
          if (row) row.push(p)
          else rows.push([p])
        }
        for (const row of rows) {
          const cardRows = (p: BoardPhase) => Math.max(x ? 2 : 1, 1 + Math.max(-1, ...plan.items.filter(i => i.phaseId === p.phase.id).map(i => i.row)))
          const size = Math.max(...row.map(p => (x ? HEAD + cardRows(p) * RH + 6 : 8 + cardRows(p) * CW)))
          for (const p of row) {
            const runs: Array<{ span: { start: string; end: string; len: number; ms: MilestoneSpan[] }; round: RoundSpan | null }> = [
              { span: p.span, round: null }, ...p.span.rounds.map(r => ({ span: r, round: r })),
            ]
            for (const run of runs) {
              const rect = place(at(run.span.start), at(addDays(run.span.end, 1)), c, size)
              const box: PhaseBox = { key: `${p.projectId}:${p.phase.id}${run.round ? `:${run.round.r}` : ''}`, projectId: p.projectId, phase: p.phase, span: p.span, round: run.round, rect, hue: p.hue, cards: [], ms: [] }
              const inner = x ? rect.w : rect.h - HEAD
              for (const item of plan.items.filter(i => i.phaseId === p.phase.id)) {
                const [a0, a1] = item.at
                const r: Rect = x
                  ? { x: rect.x + a0 * rect.w + 1, y: rect.y + HEAD + item.row * RH + 2, w: Math.max(24, (a1 - a0) * rect.w - 3), h: 26 }
                  : { x: rect.x + 4 + item.row * CW, y: rect.y + HEAD + a0 * inner + 1, w: 100, h: Math.max(22, (a1 - a0) * inner - 3) }
                box.cards.push({ key: `${box.key}:${item.id}`, projectId: p.projectId, item, rect: r, fresh: !!run.round, loose: false })
              }
              for (const m of run.span.ms.filter(q => !q.shared && !q.sharedBy.length)) {
                const r: Rect = x
                  ? { x: rect.x + Math.max(0, Math.min(rect.w - 16, m.f * rect.w - 16)), y: rect.y + HEAD, w: 16, h: rect.h - HEAD }
                  : { x: rect.x, y: rect.y + Math.max(HEAD, Math.min(rect.h - 16, HEAD + m.f * inner - 16)), w: rect.w, h: 16 }
                box.ms.push({ key: `${box.key}:${m.key}`, projectId: p.projectId, phaseId: p.phase.id, m, rect: r, round: run.round?.r ?? null })
              }
              phases.push(box)
            }
            if (daysBetween(p.span.rlo, p.span.rhi) >= 1 && !p.phase.done) {
              const a = at(p.span.rlo), b = at(p.span.rhi)
              estimates.push({
                key: `${p.projectId}:${p.phase.id}:est`, late: p.span.late, title: `${p.span.late ? 'At your pace' : 'Estimate'}: ${p.span.rlo} to ${p.span.rhi}`,
                rect: x ? { x: a, y: c + size + 3, w: b - a, h: 4 } : { x: c + size + 3, y: a, w: 4, h: b - a },
              })
            }
          }
          c += size + GAP
        }
      }
      for (const item of items) {
        loose.push(looseCard(project.id, item, c))
        c += RH
      }
      const size = Math.max(c - start + 4, MIN_LANE)
      lanes.push({
        key: `${project.id}:${lane.id}`, kind: 'lane', projectId: project.id, laneId: lane.id, title: lane.title, hue: lane.hue ?? project.hue,
        separate: lane.separate, folded: false, at: start, size, bars: [], done,
      })
      cross = start + size
    }
  }
  if (input.own?.length) {
    lanes.push({ key: `g:${OWN}`, kind: 'group', projectId: OWN, laneId: null, title: 'Yours, every project', hue: OWN_HUE, separate: false, folded: !!folded[OWN], at: cross, size: GROUP, bars: [], done: [] })
    cross += GROUP
    if (!folded[OWN]) {
      const start = cross
      let c = cross + (x ? LABEL : 6)
      for (const item of input.own) { loose.push(looseCard(OWN, item, c)); c += RH }
      const size = Math.max(c - start + 4, MIN_LANE)
      lanes.push({ key: `${OWN}:own`, kind: 'lane', projectId: OWN, laneId: null, title: 'Your own', hue: OWN_HUE, separate: true, folded: false, at: start, size, bars: [], done: [] })
      cross = start + size
    }
  }

  // A milestone shared across lanes, drawn once across every lane that shares it.
  const shared: Shared[] = []
  for (const p of all) {
    for (const m of p.span.ms) {
      if (!m.sharedBy.length) continue
      const boxes = [p.phase.id, ...m.sharedBy].map(id => phases.find(b => b.projectId === p.projectId && b.phase.id === id && !b.round)).filter((b): b is PhaseBox => !!b)
      if (!boxes.length) continue
      const q = at(m.reached ?? m.date)
      const lo = Math.min(...boxes.map(b => (x ? b.rect.y : b.rect.x))) + (x ? HEAD : 0)
      const hi = Math.max(...boxes.map(b => (x ? b.rect.y + b.rect.h : b.rect.x + b.rect.w)))
      shared.push({ key: `${p.projectId}:${m.key}:shared`, projectId: p.projectId, ownerId: p.phase.id, m, rect: x ? { x: q - 16, y: lo, w: 16, h: hi - lo } : { x: lo, y: q - 16, w: hi - lo, h: 16 } })
    }
  }

  const ticks: Tick[] = []
  let month = ''
  for (let d = first; d <= last; d = addDays(d, 7)) {
    const m = d.slice(0, 7)
    ticks.push({ key: d, at: at(d), label: d, month: m !== month })
    month = m
  }
  return {
    axis, from: first, to: last, perDay, at, dayAt, length, cross: cross + 8, axisSize, origin, lanes, phases, loose, estimates, shared, ticks,
    today: at(today), pastCount: all.filter(away).length,
  }
}
