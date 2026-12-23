// How a routine is kept (docs/requirements/schedule-v1.md, Tracking and the day's routines; roadmap GS8): its streak, how often it was done this week
// and this month, and a grid of days that shows either each day's share of its tasks done or how much activity the day had against the usual.

import type { Item, Occurrence, RestRange } from '../../api/scheduleApi'
import type { DayTotals, Facet } from '../facets'
import { addDays } from './dates'
import { daysOf, repeats, type RepeatPlace } from './repeats'

/** A day's activity by facet (the activity log's daily totals, DayTotals, carry more). */
export type FacetTotals = Pick<DayTotals, Facet>

export interface TrackInput {
  today: string
  occurrences: Occurrence[]
  /** The item's stretch of its phase, when it is in one. */
  window?: [string, string] | null
  rest?: RestRange[]
}

const mine = (item: Item, occ: Occurrence[]) => occ.filter(o => o.itemId === item.id)
const placeOf = (item: Item, input: TrackInput): RepeatPlace => ({
  today: input.today, window: input.window ?? null, first: item.addedOn, rest: input.rest,
  done: mine(item, input.occurrences).filter(o => o.status === 'done').map(o => o.date).sort(),
})

/** The days it was due from `from` to `to`, and which of them were done (skipped ones are not counted either way). */
export function dueAndDone(item: Item, from: string, to: string, input: TrackInput): { due: string[]; done: Set<string> } {
  if (!repeats(item.repeat)) return { due: [], done: new Set() }
  const occ = mine(item, input.occurrences)
  const skipped = new Set(occ.filter(o => o.status === 'skipped').map(o => o.date))
  const done = new Set(occ.filter(o => o.status === 'done').map(o => o.date))
  const place = placeOf(item, input)
  // An irregular item is due when it comes round; the days it was done stand for those it was done on.
  const due = item.repeat.type === 'irregular'
    ? [...new Set([...daysOf(item.repeat, from, to, { ...place, done: [] }), ...[...done].filter(d => d >= from && d <= to)])].sort()
    : daysOf(item.repeat, from, to, place)
  return { due: due.filter(d => !skipped.has(d)), done }
}

/** How many times in a row it was done, back from today (today counts once it is done; until then the streak runs to yesterday). */
export function streak(item: Item, input: TrackInput): number {
  if (!repeats(item.repeat)) return 0
  const from = addDays(input.today, -400)
  const { due, done } = dueAndDone(item, from, input.today, input)
  let n = 0
  for (let k = due.length - 1; k >= 0; k -= 1) {
    const d = due[k]
    if (done.has(d)) n += 1
    else if (d === input.today) continue
    else break
  }
  return n
}

/** Done of due, from `from` to `to` (to today at the latest: what is still to come is not counted). */
export function completion(item: Item, from: string, to: string, input: TrackInput): [number, number] {
  const end = to < input.today ? to : input.today
  if (end < from) return [0, 0]
  const { due, done } = dueAndDone(item, from, end, input)
  const counted = due.filter(d => d < input.today || done.has(d))
  return [counted.filter(d => done.has(d)).length, counted.length]
}

/** The week's (from its first day) and the month's completion. */
export function rates(item: Item, weekStart: string, input: TrackInput): { week: [number, number]; month: [number, number] } {
  return {
    week: completion(item, weekStart, addDays(weekStart, 6), input),
    month: completion(item, `${input.today.slice(0, 8)}01`, input.today, input),
  }
}

/** A day of the grid: 0 none to 3 all (or the most), null when there was nothing to do (or it is to come). */
export interface GridDay { day: string; level: 0 | 1 | 2 | 3 | null; share: number | null }

/** The last `weeks` weeks to today: each day's share of the routine's tasks done that day. */
export function doneGrid(item: Item, input: TrackInput, weeks = 5): GridDay[] {
  const first = addDays(input.today, -(weeks * 7 - 1))
  const { due } = dueAndDone(item, first, input.today, input)
  const dueSet = new Set(due)
  const occ = new Map(mine(item, input.occurrences).map(o => [o.date, o]))
  const out: GridDay[] = []
  for (let d = first; d <= input.today; d = addDays(d, 1)) {
    const o = occ.get(d)
    if (!dueSet.has(d) && o?.status !== 'done') { out.push({ day: d, level: null, share: null }); continue }
    const share = o?.status === 'done' ? 1 : item.steps.length && o ? o.steps.length / item.steps.length : 0
    out.push({ day: d, share, level: share >= 1 ? 3 : share >= 0.5 ? 2 : share > 0 ? 1 : 0 })
  }
  return out
}

/** A day's activity, summed over the facets named (all when none), from the activity log's daily totals. */
export function activityOf(day: FacetTotals | undefined, facet?: Facet | null): number {
  if (!day) return 0
  const v = (f: Facet) => (f === 'draft' ? Math.max(0, day.draft) : day[f])
  return facet ? v(facet) : (['outline', 'plot', 'draft', 'revision', 'project'] as Facet[]).reduce((n, f) => n + v(f), 0)
}

/** The last `weeks` weeks to today: each day's activity against the usual (the median of the active days in them): 0 none, 1 a little (below
 * half the usual), 2 about the usual, 3 more than usual (above one and a half times). */
export function activityGrid(daily: Record<string, FacetTotals>, today: string, facet?: Facet | null, weeks = 5): GridDay[] {
  const days: string[] = []
  for (let d = addDays(today, -(weeks * 7 - 1)); d <= today; d = addDays(d, 1)) days.push(d)
  const values = days.map(d => activityOf(daily[d], facet))
  const active = values.filter(v => v > 0).sort((a, b) => a - b)
  const usual = active.length ? active[Math.floor(active.length / 2)] : 0
  return days.map((day, k) => {
    const v = values[k]
    const level = v <= 0 ? 0 : !usual || v < usual * 0.5 ? 1 : v <= usual * 1.5 ? 2 : 3
    return { day, level: level as GridDay['level'], share: usual ? v / usual : null }
  })
}

/** Daily totals of several projects added together. */
export function mergeDaily(all: Array<Record<string, FacetTotals>>): Record<string, FacetTotals> {
  const out: Record<string, FacetTotals> = {}
  for (const daily of all) {
    for (const [day, t] of Object.entries(daily ?? {})) {
      const was = out[day]
      out[day] = was ? { outline: was.outline + t.outline, plot: was.plot + t.plot, draft: was.draft + t.draft, revision: was.revision + t.revision, project: was.project + t.project }
        : { outline: t.outline, plot: t.plot, draft: t.draft, revision: t.revision, project: t.project }
    }
  }
  return out
}
