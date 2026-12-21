// When an item comes back (docs/requirements/schedule-v1.md, Repeats). Regular: on set weekdays, a day of the month, the nth weekday of the month
// or the month's last day. Irregular: every so many days or weeks, counted from its first day or from when it was last done. Spontaneous and
// eventual items happen once, on their day. An item in a phase comes back only in its stretch of the phase; a rest day holds nothing regular.

import type { Repeat, RestRange } from '../../api/scheduleApi'
import { addDays, between, dayOfMonth, daysBetween, daysInMonth, isLastOfMonth, maxDay, weekdayOf } from './dates'

export interface RepeatPlace {
  today: string
  /** The item's stretch of its phase, when it is in one. */
  window?: [string, string] | null
  /** The days it was done, oldest first. */
  done?: string[]
  /** The first day it can fall on when the repeat names none (the day it was made). */
  first?: string | null
  rest?: RestRange[]
}

export const repeats = (repeat: Repeat | null | undefined): repeat is Repeat => !!repeat && (repeat.type === 'regular' || repeat.type === 'irregular')
const step = (r: Repeat): number => Math.max(1, r.every) * (r.unit === 'week' ? 7 : 1)
const isRest = (rest: RestRange[] | undefined, day: string): boolean => !!rest && rest.some(r => between(day, r.start, r.end))

/** The first and last days it can fall on, or null when it has none left. */
export function bounds(r: Repeat, at: RepeatPlace): [string, string | null] {
  let from = r.start ?? at.window?.[0] ?? at.first ?? '0000-01-01'
  if (at.window) from = maxDay(from, at.window[0])
  let to: string | null = r.ends?.on ?? null
  if (at.window) to = to && to < at.window[1] ? to : at.window[1]
  return [from, to]
}

/** On a regular repeat's pattern (bounds aside). */
export function onPattern(r: Repeat, day: string): boolean {
  if (r.days.length) return r.days.includes(weekdayOf(day))
  if (r.monthDay) return dayOfMonth(day) === Math.min(r.monthDay, daysInMonth(day))
  if (r.nth) {
    if (weekdayOf(day) !== r.nth.weekday) return false
    return r.nth.n >= 5 ? dayOfMonth(day) + 7 > daysInMonth(day) : Math.ceil(dayOfMonth(day) / 7) === r.nth.n
  }
  return r.lastDay && isLastOfMonth(day)
}

function withinTimes(r: Repeat, from: string, day: string, falls: (d: string) => boolean): boolean {
  const times = r.ends?.times
  if (!times) return true
  let n = 0
  for (let d = from; d <= day && n <= times; d = addDays(d, 1)) if (falls(d)) n += 1
  return n <= times
}

/** The last day it was done on or before `day`. */
export function lastDone(at: RepeatPlace, day: string): string | null {
  let out: string | null = null
  for (const d of at.done ?? []) if (d <= day && (out === null || d > out)) out = d
  return out
}

/** The first day on its pattern on or after `day`, for one counted from its first day. */
function patternFrom(r: Repeat, from: string, day: string): string {
  const since = Math.max(0, daysBetween(from, day))
  return addDays(from, Math.ceil(since / step(r)) * step(r))
}

/** When an irregular item is next due on or after today: counted from its last time (or its first day), today when that day has passed; counted
 * from its first day, the next day on its pattern (today when one went by undone). */
export function nextDue(r: Repeat, at: RepeatPlace): string | null {
  const [from, to] = bounds(r, at)
  let next: string
  if (r.countFrom === 'done') {
    const last = lastDone(at, at.today)
    next = last ? addDays(last, step(r)) : from
  } else next = overdueSince(r, at) ? at.today : patternFrom(r, from, at.today)
  if (next < at.today) next = at.today
  if (next < from) next = from
  return to !== null && next > to ? null : next
}

/** Does the repeat fall on the day? A past day only when it was done or (regular) when it was due; an irregular item that was not done is due
 * again today (carried), not missed. */
export function fallsOn(r: Repeat | null | undefined, day: string, at: RepeatPlace): boolean {
  if (!repeats(r)) return false
  const [from, to] = bounds(r, at)
  if (day < from || (to !== null && day > to)) return false
  if (r.type === 'regular') {
    if (isRest(at.rest, day) || !onPattern(r, day)) return false
    return withinTimes(r, from, day, d => onPattern(r, d) && !isRest(at.rest, d))
  }
  if ((at.done ?? []).includes(day)) return true
  if (day < at.today) return false
  if (r.countFrom === 'start') {
    const k = daysBetween(from, day)
    return k % step(r) === 0 && withinTimes(r, from, day, d => daysBetween(from, d) % step(r) === 0)
  }
  const next = nextDue(r, at)
  if (next === null || day < next) return false
  return daysBetween(next, day) % step(r) === 0 && withinTimes(r, from, day, d => d >= next && daysBetween(next, d) % step(r) === 0)
}

/** The day an irregular item has been waiting since, when it is overdue today; null when it is not. */
export function overdueSince(r: Repeat | null | undefined, at: RepeatPlace): string | null {
  if (!repeats(r) || r.type !== 'irregular') return null
  const [from] = bounds(r, at)
  const last = lastDone(at, addDays(at.today, -1))
  const due = r.countFrom === 'done' ? (last ? addDays(last, step(r)) : from) : patternFrom(r, from, last ? addDays(last, 1) : from)
  return due < at.today && !(at.done ?? []).includes(at.today) ? due : null
}

/** The days from `from` to `to` it falls on. */
export function daysOf(r: Repeat | null | undefined, from: string, to: string, at: RepeatPlace): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length < 1000; d = addDays(d, 1)) if (fallsOn(r, d, at)) out.push(d)
  return out
}

/** The repeat said in words, short (for a card) and long (for its line). */
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const NTH = ['', 'first', 'second', 'third', 'fourth', 'last']
export function repeatShort(r: Repeat | null | undefined): string {
  if (!r) return ''
  if (r.type === 'regular') {
    if (r.days.length) return r.days.length === 7 ? 'daily' : r.days.join() === '0,1,2,3,4' ? 'weekdays' : r.days.map(d => DAY[d].slice(0, 2)).join(' ')
    if (r.nth) return `${NTH[r.nth.n]} ${DAY[r.nth.weekday]}`
    if (r.monthDay) return `day ${r.monthDay}`
    return 'last day'
  }
  if (r.type === 'irregular') return `every ${r.every} ${r.unit === 'week' ? 'wk' : 'd'}`
  return r.type === 'eventual' ? 'kept' : 'once'
}
export function repeatLong(r: Repeat | null | undefined): string {
  if (!r) return ''
  if (r.type === 'regular') {
    const on = r.days.length
      ? r.days.length === 7 ? 'every day' : r.days.join() === '0,1,2,3,4' ? 'weekdays' : r.days.map(d => DAY_LONG[d]).join(', ')
      : r.nth ? `the ${NTH[r.nth.n]} ${DAY_LONG[r.nth.weekday]} of the month` : r.monthDay ? `day ${r.monthDay} of each month` : 'the last day of each month'
    return `Regular: ${on}`
  }
  if (r.type === 'irregular') return `Irregular: every ${r.every} ${r.unit === 'week' ? 'weeks' : 'days'}${r.countFrom === 'done' ? ', counted from when it was last done' : ''}`
  return r.type === 'eventual' ? 'Eventual: once, then kept as a template' : 'Spontaneous: once'
}
