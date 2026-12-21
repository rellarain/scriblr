// The plan worked out (docs/requirements/schedule-v1.md, Deadlines, estimates and progress): where each phase starts and ends, its estimate range,
// how far it has come, its milestones' dates, its later rounds, and an end shared with another lane.
//
// - An open phase starts on its `start` (the day one of its tasks was first done); one not started yet is drawn from today. A sequential phase starts
//   the day after the last of its `after` milestones is reached (or estimated).
// - The estimate range is today (or its start) plus the hours left (its estimate times what is still to do) laid on its weekly hours, at the high
//   and the low end. A free phase ends in the middle of that range; strict and loose ones on their date, late when the range runs past it.
// - A phase ending at a milestone shared with another lane ends on that milestone's date.
// - Progress is weighted by the items' expected times (by count when none has one).
// - A phase that repeats has its later rounds after it, each as long as the first, its milestone numbers carried on.

import type { Item, Milestone, MilestoneCondition, Phase, SchedulePlan } from '../../api/scheduleApi'
import { milestoneKey, splitKey } from '../../api/scheduleApi'
import { addDays, daysBetween } from './dates'

export interface MilestoneSpan {
  key: string
  n: number
  title: string
  date: string
  /** Its place along the phase, 0 to 1. */
  f: number
  last: boolean
  reached: string | null
  locked: boolean
  /** The phase's end shared with another lane's milestone (on the phase that ends there). */
  shared: boolean
  /** The phases in other lanes that end at it (on the phase that owns it). */
  sharedBy: string[]
  conditions: MilestoneCondition[]
}

export interface RoundSpan { r: number; n: number | null; ghost: boolean; start: string; end: string; len: number; ms: MilestoneSpan[] }

export interface PhaseSpan {
  id: string
  start: string
  end: string
  len: number
  started: boolean
  /** The estimate range: the earliest and latest it ends at the weekly hours. */
  rlo: string
  rhi: string
  late: boolean
  prog: number
  leftHours: number
  weekly: [number, number]
  ms: MilestoneSpan[]
  rounds: RoundSpan[]
}

export interface SpanInput {
  today: string
  /** Hours a week this phase gets, low and high (pledge.ts, phaseWeekly). */
  weekly: (phase: Phase) => [number, number]
  /** A measured goal's share done, 0 to 1 (goals.ts). */
  goalShare?: (item: Item) => number
}

export interface Spans { byId: Record<string, PhaseSpan>; phases: Phase[] }

/** An item's share done: a process's or checklist's steps, a task, a measured goal. */
export function shareOf(item: Item, goalShare?: (item: Item) => number): number {
  if (item.kind === 'process' || item.kind === 'checklist') {
    if (item.done) return 1
    return item.steps.length ? item.steps.filter(s => s.done).length / item.steps.length : 0
  }
  if (item.kind === 'task') return item.done ? 1 : 0
  if (item.kind === 'goal') return Math.max(0, Math.min(1, goalShare?.(item) ?? 0))
  return 0
}

const COUNTED = new Set(['process', 'checklist', 'task', 'goal'])

/** How far a phase has come: its items' shares weighted by their expected times (by count when none has one). */
export function progressOf(items: Item[], phaseId: string, goalShare?: (item: Item) => number): number {
  const mine = items.filter(i => i.phaseId === phaseId && COUNTED.has(i.kind))
  if (!mine.length) return 0
  const weighted = mine.filter(i => (i.estimateMinutes ?? 0) > 0)
  if (weighted.length) {
    const w = weighted.reduce((n, i) => n + (i.estimateMinutes ?? 0), 0)
    return weighted.reduce((n, i) => n + (i.estimateMinutes ?? 0) * shareOf(i, goalShare), 0) / w
  }
  return mine.reduce((n, i) => n + shareOf(i, goalShare), 0) / mine.length
}

function milestoneSpans(phase: Phase, start: string, end: string, base: number, fresh: boolean, shareEnd: boolean): MilestoneSpan[] {
  const len = Math.max(1, daysBetween(start, end))
  const own = phase.milestones
  const out = own.map((m: Milestone, k): MilestoneSpan => {
    const last = !shareEnd && k === own.length - 1
    const reached = fresh ? null : m.reached
    const at = m.at ?? (k + 1) / (own.length + (shareEnd ? 1 : 0))
    let date = reached ?? (fresh ? null : m.date) ?? (last ? end : addDays(start, Math.round(len * at)))
    if (!reached && !m.locked && !last && (date < start || date > end)) date = addDays(start, Math.round(len * at))
    const n = m.n + base
    return {
      key: milestoneKey(phase.id, n), n, title: m.title, date, last, reached, locked: !fresh && m.locked, shared: false, sharedBy: [], conditions: m.conditions,
      f: last ? 1 : Math.max(0, Math.min(1, daysBetween(start, date) / len)),
    }
  })
  if (shareEnd && phase.shareEnd) {
    out.push({ key: phase.shareEnd, n: 0, title: '', date: end, f: 1, last: true, reached: null, locked: false, shared: true, sharedBy: [], conditions: [] })
  }
  return out
}

export function computeSpans(plan: SchedulePlan, input: SpanInput): Spans {
  const { today } = input
  const byPhase = new Map(plan.phases.map(p => [p.id, p]))
  const out: Record<string, PhaseSpan | 'pending'> = {}

  const msDate = (key: string): string | null => {
    const parts = splitKey(key)
    const phase = parts && byPhase.get(parts.phaseId)
    const span = phase ? get(phase) : null
    if (!span || !parts) return null
    const m = span.ms.find(x => x.n === parts.n && !x.shared) ?? span.rounds.flatMap(r => r.ms).find(x => x.n === parts.n)
    return m ? m.reached ?? m.date : null
  }

  function get(phase: Phase): PhaseSpan | null {
    const seen = out[phase.id]
    if (seen === 'pending') return null
    if (seen) return seen
    out[phase.id] = 'pending'
    let start = phase.start
    if (!start && phase.after.length) {
      const days = phase.after.map(msDate).filter((d): d is string => !!d).sort()
      start = days.length ? addDays(days[days.length - 1], 1) : today
    }
    const started = !!start && start <= today
    if (!start) start = today
    const prog = progressOf(plan.items, phase.id, input.goalShare)
    const weekly = input.weekly(phase)
    const leftHours = phase.estimate.hours * (1 - prog)
    const from = start > today ? start : today
    const rlo = addDays(from, Math.ceil((leftHours / Math.max(0.1, weekly[1])) * 7))
    const rhi = addDays(from, Math.ceil((leftHours / Math.max(0.1, weekly[0])) * 7))
    let end = phase.done ?? (phase.deadline.kind === 'free' || !phase.deadline.date
      ? addDays(from, Math.round((daysBetween(from, rlo) + daysBetween(from, rhi)) / 2))
      : phase.deadline.date)
    if (phase.shareEnd && !phase.done) {
      const shared = msDate(phase.shareEnd)
      if (shared && shared > start) end = shared
    }
    if (end <= start) end = addDays(start, 7)
    const late = !phase.done && phase.deadline.kind !== 'free' && rhi > end
    const len = Math.max(1, daysBetween(start, end))
    const ms = milestoneSpans(phase, start, end, 0, false, !!phase.shareEnd)
    const rounds: RoundSpan[] = []
    if (phase.repeat) {
      const count = phase.repeat.mode === 'count' ? Math.max(2, phase.repeat.rounds) : Math.max(2, phase.repeat.rounds, phase.repeat.round)
      const top = Math.max(0, ...phase.milestones.map(m => m.n))
      let a = addDays(end, 1)
      for (let r = 2; r <= count; r += 1) {
        const b = addDays(a, len)
        rounds.push({
          r, n: phase.repeat.mode === 'count' ? count : null, ghost: phase.repeat.mode !== 'count' && r === count, start: a, end: b, len,
          ms: milestoneSpans(phase, a, b, (r - 1) * top, r > phase.repeat.round, false),
        })
        a = addDays(b, 1)
      }
    }
    const span: PhaseSpan = { id: phase.id, start, end, len, started, rlo, rhi, late, prog, leftHours, weekly, ms, rounds }
    out[phase.id] = span
    return span
  }

  for (const phase of plan.phases) get(phase)
  const byId: Record<string, PhaseSpan> = {}
  for (const [id, span] of Object.entries(out)) if (span !== 'pending') byId[id] = span
  // The phase that owns a shared milestone knows who shares it.
  for (const phase of plan.phases) {
    if (!phase.shareEnd || !byId[phase.id]) continue
    const parts = splitKey(phase.shareEnd)
    const m = parts && byId[parts.phaseId]?.ms.find(x => x.key === phase.shareEnd && !x.shared)
    if (m) m.sharedBy.push(phase.id)
  }
  return { byId, phases: plan.phases }
}

/** An item's stretch of its phase: the days its `at` shares cover. */
export function itemWindow(item: Item, span: { start: string; len: number }): [string, string] {
  return [addDays(span.start, Math.floor(span.len * item.at[0])), addDays(span.start, Math.ceil(span.len * item.at[1]))]
}

/** The milestone an item's stretch ends before: the first whose place is at or after its end. */
export function stageOf(item: Item, span: PhaseSpan): MilestoneSpan | null {
  return span.ms.find(m => m.f >= item.at[1] - 0.001) ?? span.ms[span.ms.length - 1] ?? null
}
