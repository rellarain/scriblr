import type { UnitStatus } from '../../api/types'
import type { DayTotals } from '../facets'
import { addDays } from '../schedule/dates'

// How the work is measured on the desk's Project tab (the Writer as a desk, D10). The measure follows the work: words while there are scenes still
// to draft, scenes once every scene is drafted and they are being revised. What is said is totals and a trend, never a chain: a day with no
// writing is not in the log, and nothing is broken by it.

type Days = Record<string, Pick<DayTotals, 'draft' | 'flagsResolved'> & Partial<Pick<DayTotals, 'revision'>>>

export type Work = 'drafting' | 'revising'
// Revising: there are scenes, and none of them is still empty or only sketched.
export function workOf(byStatus: Record<UnitStatus, number>): Work {
  const scenes = byStatus.empty + byStatus.sketched + byStatus.drafted + byStatus.revised + byStatus.done
  return scenes > 0 && byStatus.empty + byStatus.sketched === 0 ? 'revising' : 'drafting'
}

export interface Measure {
  work: Work
  unit: 'words' | 'scenes'
  done: number
  // What it is measured against (none: no word goal is set).
  of: number | null
  // 0 to 1, when there is something to measure against.
  share: number | null
}

export function measureOf(byStatus: Record<UnitStatus, number>, words: number, wordGoal: number | null): Measure {
  const work = workOf(byStatus)
  if (work === 'revising') {
    const of = byStatus.drafted + byStatus.revised + byStatus.done, done = byStatus.revised + byStatus.done
    return { work, unit: 'scenes', done, of, share: of > 0 ? done / of : null }
  }
  const of = wordGoal && wordGoal > 0 ? wordGoal : null
  return { work, unit: 'words', done: words, of, share: of ? Math.min(1, words / of) : null }
}

const amount = (day: Days[string] | undefined, work: Work): number => (!day ? 0 : work === 'drafting' ? day.draft : day.flagsResolved)

export interface Trend {
  // The seven days ending today, the seven before them, and a usual week of the six before those (none: nothing was done in them).
  thisWeek: number
  lastWeek: number
  usual: number | null
  // The days of this week with something done.
  days: number
}

// Words written while drafting, notes resolved while revising. A week is never below nothing (words taken out are not a debt).
export function trendOf(daily: Days, today: string, work: Work): Trend {
  const week = (n: number) => { let sum = 0; for (let d = 0; d < 7; d += 1) sum += amount(daily[addDays(today, -(n * 7 + d))], work); return Math.max(0, sum) }
  let days = 0
  for (let d = 0; d < 7; d += 1) if (amount(daily[addDays(today, -d)], work) > 0) days += 1
  const before = [2, 3, 4, 5, 6, 7].map(week).filter(n => n > 0)
  return { thisWeek: week(0), lastWeek: week(1), usual: before.length ? Math.round(before.reduce((s, n) => s + n, 0) / before.length) : null, days }
}

const num = (n: number) => Math.round(n).toLocaleString('en-US')
const things = (n: number, work: Work) => (work === 'drafting' ? `${num(n)} ${n === 1 ? 'word' : 'words'}` : `${num(n)} ${n === 1 ? 'note' : 'notes'} resolved`)

// The trend in a line. It compares with the week before and never says what was missed.
export function trendSays(t: Trend, work: Work): string {
  if (t.thisWeek === 0 && t.lastWeek === 0) return work === 'drafting' ? 'Nothing written in the last two weeks. It will be here when you are back.' : 'No notes resolved in the last two weeks. They will be here when you are back.'
  const days = t.days > 0 ? ` over ${t.days} ${t.days === 1 ? 'day' : 'days'}` : ''
  const now = `${things(t.thisWeek, work)} in the last seven days${days}`
  if (t.lastWeek === 0) return `${now}.`
  const beside = t.thisWeek > t.lastWeek * 1.1 ? 'more than' : t.thisWeek < t.lastWeek * 0.9 ? 'fewer than' : 'about the same as'
  return `${now}, ${beside} the seven before (${num(t.lastWeek)}).`
}

export interface LogDay { day: string; words: number; sittings: number; resolved: number }

// The log of sittings: the days something was done, the newest first. Days with nothing are left out, so there is no gap to see.
export function sittingLog(daily: Days, sittings: Record<string, number> | undefined, today: string, days = 28, limit = 10): LogDay[] {
  const out: LogDay[] = []
  for (let d = 0; d < days && out.length < limit; d += 1) {
    const day = addDays(today, -d), of = daily[day]
    const words = of?.draft ?? 0, sat = sittings?.[day] ?? 0, resolved = of?.flagsResolved ?? 0
    if (words !== 0 || sat > 0 || resolved > 0) out.push({ day, words, sittings: sat, resolved })
  }
  return out
}
