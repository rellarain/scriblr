// The writer's usual pace, from their own activity: the words (or the chapters, scenes or moments made) of each of the last weeks, the slower and the faster of
// their usual weeks; and from it how long what is left would take, in words ("between late May and mid-July 2027"). For the analytics (shelfAnalytics.ts).
// Pure functions of the daily activity totals.

import { addDays } from './projection'
import type { DayTotals } from './facets'

export type GoalUnit = 'words' | 'chapter' | 'scene' | 'moment'
// How many weeks of activity the pace is read from.
export const PACE_WEEKS = 8

const NAMES: Record<GoalUnit, [string, string]> = { words: ['word', 'words'], chapter: ['chapter', 'chapters'], scene: ['scene', 'scenes'], moment: ['moment', 'moments'] }
export const unitName = (unit: GoalUnit, n: number) => NAMES[unit][n === 1 ? 0 : 1]
const num = (n: number) => Math.round(n).toLocaleString('en-US')

// How much of a unit a day saw: net words drafted, or nodes of the kind made.
export function dayAmount(day: DayTotals | undefined, unit: GoalUnit): number {
  if (!day) return 0
  return unit === 'words' ? day.draft : day.kinds?.[unit] ?? 0
}

// The last weeks, each seven days (the one ending today first): how much of a unit each saw, never below nothing.
export function weeklyTotals(daily: Record<string, DayTotals>, unit: GoalUnit, today: string, weeks = PACE_WEEKS): number[] {
  const out: number[] = []
  for (let w = 0; w < weeks; w += 1) {
    let sum = 0
    for (let d = 0; d < 7; d += 1) sum += dayAmount(daily[addDays(today, -(w * 7 + d))], unit)
    out.push(Math.max(0, sum))
  }
  return out
}

export interface Pace { slower: number; faster: number } // a week

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

// The writer's usual pace: the slower and the faster of their usual weeks (the lower and upper quartiles). None with fewer than two weeks
// that saw any. A writer who skips more weeks than they work has their average week as the slower pace, so it is never nothing.
export function usualPace(weekly: number[]): Pace | null {
  if (weekly.filter(n => n > 0).length < 2) return null
  const sorted = [...weekly].sort((a, b) => a - b)
  const mean = weekly.reduce((s, n) => s + n, 0) / weekly.length
  const upper = quantile(sorted, 0.75)
  const faster = upper > 0 ? upper : mean
  const lower = quantile(sorted, 0.25)
  const slower = lower > 0 ? lower : Math.min(mean, faster)
  return { slower, faster: Math.max(faster, slower) }
}

// When an amount would be done at a pace, from a day: at the faster pace (early) and at the slower (late).
export interface Span { weeksMin: number; weeksMax: number; early: string; late: string }
export function spanFor(left: number, pace: Pace, from: string): Span {
  const weeksMin = left / pace.faster
  const weeksMax = left / pace.slower
  return { weeksMin, weeksMax, early: addDays(from, Math.ceil(weeksMin * 7)), late: addDays(from, Math.ceil(weeksMax * 7)) }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthOf = (day: string) => Number(day.slice(5, 7)) - 1
const yearOf = (day: string) => day.slice(0, 4)

// "early June", "mid-July", "late May" ("late Feb" short).
export function partOfMonth(day: string, short = false): string {
  const d = Number(day.slice(8, 10))
  const name = short ? MONTHS[monthOf(day)].slice(0, 3) : MONTHS[monthOf(day)]
  return d <= 10 ? `early ${name}` : d <= 20 ? `mid-${name}` : `late ${name}`
}

// "between late May and mid-July 2027", "between late December 2026 and mid-February 2027", "around mid-July 2027".
export function rangePhrase(early: string, late: string): string {
  const a = partOfMonth(early)
  const b = partOfMonth(late)
  if (a === b && yearOf(early) === yearOf(late)) return `around ${b} ${yearOf(late)}`
  return yearOf(early) === yearOf(late) ? `between ${a} and ${b} ${yearOf(late)}` : `between ${a} ${yearOf(early)} and ${b} ${yearOf(late)}`
}

// A pace said in words: "1,450 to 1,900 words", "about 2 chapters", "0.5 to 1.5 chapters".
export function paceAmount(pace: Pace, unit: GoalUnit): string {
  const round = (n: number) => {
    if (unit === 'words') return num(n >= 1000 ? Math.round(n / 50) * 50 : Math.round(n / 10) * 10)
    return n < 10 ? String(Math.round(n * 2) / 2) : num(n)
  }
  const lo = round(pace.slower)
  const hi = round(pace.faster)
  return lo === hi ? `about ${hi} ${unitName(unit, Number(hi.replace(/,/g, '')))}` : `${lo} to ${hi} ${NAMES[unit][1]}`
}
