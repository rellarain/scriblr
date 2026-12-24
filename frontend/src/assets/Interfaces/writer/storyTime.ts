import type { TimeMoment, TimeSystem } from '../../../api/types'
import { formatMoment, hasMoment, positionOf } from '../../../lib/calendar'
import type { StoryPoint } from './characters/story'

// Things in time (Setting and Timeline ST10; docs/requirements/setting-timeline-v1.md, Before ST10). What is set at a point of the story (a map change,
// a door's state, a journey stop, a character's state, arc stage or relationship change, an item's holding or state) is at a chapter or scene (`at`),
// taking its time, or at a moment of its own (`time`, which wins). A point asked about is a chapter or scene too, or a moment, written as a moment key
// (`@<system>{values}`), so the console code that passes a point id around takes either.
//
// Two of them are put in order by time when both have one (the calendars meet at their anchors, lib/calendar.ts), else by the story's order when both
// are at points of it; otherwise they cannot be told apart, and what asks leaves the one out. So a project with no dates works in the story's order as
// before, one dated throughout in time, and a moment asked about (the map's time slider) sees only what has a time.

let SYSTEMS: TimeSystem[] = []
// The open project's calendars (the workspace keeps them here).
export function setStorySystems(systems: TimeSystem[]): void { SYSTEMS = systems }
export const storySystems = (): TimeSystem[] => SYSTEMS

// Where something is: its time on the project's line (base hours; NaN: none) and its place in the story (NaN: none).
export interface Spot { t: number; s: number }
export const NOWHERE: Spot = { t: NaN, s: NaN }
export const FROM_START: Spot = { t: -Infinity, s: -Infinity }
export const placed = (sp: Spot): boolean => !Number.isNaN(sp.t) || !Number.isNaN(sp.s)

// ---- moment keys ----
const KEY = '@'
export const isMomentKey = (id: string | null | undefined): id is string => typeof id === 'string' && id.startsWith(KEY)
export function momentKey(m: TimeMoment): string {
  const values = Object.keys(m.values ?? {}).filter(k => typeof m.values[k] === 'number').sort().map(k => [k, m.values[k]])
  return `${KEY}${m.system}${JSON.stringify(Object.fromEntries(values))}`
}
export function momentOfKey(id: string | null | undefined): TimeMoment | null {
  if (!isMomentKey(id)) return null
  const brace = id.indexOf('{')
  if (brace < 0) return null
  try {
    const values = JSON.parse(id.slice(brace)) as Record<string, number>
    return { system: id.slice(1, brace), values }
  } catch {
    return null
  }
}

// ---- where things are ----
const position = (m: TimeMoment | null | undefined): number => (hasMoment(m) ? positionOf(SYSTEMS, m) : NaN)

// The time of each point (its scene's; a chapter's own first time, or its earliest scene's), kept while the calendars are the same.
const TIMES = new WeakMap<readonly StoryPoint[], { systems: TimeSystem[]; times: number[] }>()
function pointTimes(points: readonly StoryPoint[]): number[] {
  const kept = TIMES.get(points)
  if (kept && kept.systems === SYSTEMS) return kept.times
  const times = points.map(p => {
    let best = NaN
    for (const m of p.moments ?? []) {
      const x = position(m)
      if (!Number.isNaN(x) && (Number.isNaN(best) || x < best)) best = x
    }
    return best
  })
  TIMES.set(points, { systems: SYSTEMS, times })
  return times
}

// A point asked about: a moment key's time, or a chapter's or scene's place in the story and its time. Nowhere for none or one the outline lacks.
export function pointSpot(points: readonly StoryPoint[], id: string | null | undefined): Spot {
  if (!id) return NOWHERE
  if (isMomentKey(id)) return { t: position(momentOfKey(id)), s: NaN }
  const i = points.findIndex(p => p.id === id)
  return i < 0 ? NOWHERE : { t: pointTimes(points)[i], s: points[i].index }
}

export interface Whenever { at?: string | null; time?: TimeMoment | null }
// Where a thing set at a point or a moment is.
export function spotOf(points: readonly StoryPoint[], x: Whenever): Spot {
  const at = x.at ? pointSpot(points, x.at) : NOWHERE
  return hasMoment(x.time) ? { t: position(x.time), s: at.s } : at
}

// Whether `a` is at or before `b`: by time when both have one, else by the story when both are in it; null when they cannot be told apart.
export function atOrBefore(a: Spot, b: Spot): boolean | null {
  if (!Number.isNaN(a.t) && !Number.isNaN(b.t)) return a.t <= b.t
  if (!Number.isNaN(a.s) && !Number.isNaN(b.s)) return a.s <= b.s
  return null
}
// Whether `a` comes as late as `b` or later (the later one of two in a list wins when they cannot be told apart).
export const asLate = (a: Spot, b: Spot): boolean => atOrBefore(b, a) ?? true

// The last of a list at or before a point (`accept` narrows what counts). Null before the first, or when the point is nowhere.
export function lastAt<T>(points: readonly StoryPoint[], list: readonly T[], whenOf: (x: T) => Whenever, pointId: string | null | undefined, accept: (x: T) => boolean = () => true): T | null {
  const here = pointSpot(points, pointId)
  if (!placed(here)) return null
  let found: T | null = null
  let best = FROM_START
  for (const x of list) {
    if (!accept(x)) continue
    const sp = spotOf(points, whenOf(x))
    if (!placed(sp) || !atOrBefore(sp, here) || !asLate(sp, best)) continue
    found = x
    best = sp
  }
  return found
}

// A list's order to show it in: by time, a point with none at the time of the last dated point before it in the story; then the story's order; things
// nowhere last.
function sortKey(points: readonly StoryPoint[], sp: Spot): [number, number] {
  if (!placed(sp)) return [Infinity, Infinity]
  if (!Number.isNaN(sp.t)) return [sp.t, Number.isNaN(sp.s) ? Infinity : sp.s]
  const times = pointTimes(points)
  let t = -Infinity
  for (let i = points.length - 1; i >= 0; i -= 1) if (points[i].index <= sp.s && !Number.isNaN(times[i])) { t = times[i]; break }
  return [t, sp.s]
}
const cmp = (x: number, y: number): number => (x < y ? -1 : x > y ? 1 : 0)
export function compareSpots(points: readonly StoryPoint[], a: Spot, b: Spot): number {
  const [a1, a2] = sortKey(points, a), [b1, b2] = sortKey(points, b)
  return cmp(a1, b1) || cmp(a2, b2)
}
// A list in that order (ties as they were).
export function inTimeOrder<T>(points: readonly StoryPoint[], list: readonly T[], whenOf: (x: T) => Whenever): T[] {
  return list.map((x, i) => ({ x, i, sp: spotOf(points, whenOf(x)) })).sort((a, b) => compareSpots(points, a.sp, b.sp) || a.i - b.i).map(e => e.x)
}

// ---- writing and reading a thing's point ----
// What a thing made at a point keeps: a chapter or scene as `at`, a moment as its `time`.
export function whenAt(pointId: string | null | undefined): { at: string; time?: TimeMoment } {
  const m = momentOfKey(pointId)
  return m ? { at: '', time: m } : { at: pointId ?? '' }
}
// The same as a patch of a thing that has a point already (its moment taken away when it is set at a chapter or scene).
// (`time` undefined, not null, so nothing is written for it.)
export const whenPatch = (pointId: string | null | undefined): { at: string; time?: TimeMoment } => ({ time: undefined, ...whenAt(pointId) })
// The point id of a thing (its moment's key, else its chapter or scene).
export const pointIdOf = (x: Whenever): string => (hasMoment(x.time) ? momentKey(x.time) : x.at ?? '')
// Whether a thing is at a point.
export const isAt = (x: Whenever, pointId: string): boolean => pointIdOf(x) === pointId
// A point in words: a moment written out in its calendar, else the chapter's or scene's title (or label).
export function pointName(points: readonly StoryPoint[], pointId: string | null | undefined, long = false): string | null {
  const m = momentOfKey(pointId)
  if (m) return formatMoment(SYSTEMS, m)
  const p = pointId ? points.find(x => x.id === pointId) : undefined
  return p ? (long ? p.label : p.title) : null
}
// The moment a thing is at (its own, else its point's earliest time): for the Timeline.
export function momentOf(points: readonly StoryPoint[], x: Whenever): TimeMoment | null {
  if (hasMoment(x.time)) return x.time
  const p = x.at ? points.find(q => q.id === x.at) : undefined
  let best: TimeMoment | null = null
  for (const m of p?.moments ?? []) if (hasMoment(m) && (best === null || position(m) < position(best))) best = m
  return best
}
