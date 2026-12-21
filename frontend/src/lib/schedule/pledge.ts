// The writer's pledged time (docs/requirements/schedule-v1.md, The pledge): hours a day, a week or a month, at pledged times, shared among the
// projects. A project's estimates use its share; a phase gets its project's weekly hours shared with the project's other phases under way. The
// meter between the schedule and the timeline shows the week's time used against the pledge.

import type { Phase, Pledge, PledgeTime, SchedulePlan } from '../../api/scheduleApi'
import { weekdayOf } from './dates'

const WEEKS_A_MONTH = 52 / 12

/** The pledge as hours a week, low and high. */
export function weeklyPledge(pledge: Pledge): [number, number] {
  const k = pledge.per === 'day' ? 7 : pledge.per === 'month' ? 1 / WEEKS_A_MONTH : 1
  return [pledge.low * k, pledge.high * k]
}

/** A project's hours a week: its share of the pledge. */
export function projectWeekly(pledge: Pledge, projectId: string): [number, number] {
  const pct = pledge.shares[projectId] ?? 0
  const [lo, hi] = weeklyPledge(pledge)
  return [(lo * pct) / 100, (hi * pct) / 100]
}

export interface PhaseHours {
  today: string
  pledge: Pledge
  projectId: string
  /** What the project's logged activity says it gets a week, when known (for phases whose estimate is based on it). */
  logged?: [number, number] | null
}

/** A phase's hours a week: its project's (pledged, or logged when its estimate is based on that), shared with the project's other phases under way
 * today; never less than half an hour. */
export function phaseWeekly(plan: SchedulePlan, at: PhaseHours): (phase: Phase) => [number, number] {
  const running = plan.phases.filter(p => p.start && p.start <= at.today && !p.done).length
  return (phase: Phase) => {
    const base = phase.estimate.basis === 'logged' && at.logged ? at.logged : projectWeekly(at.pledge, at.projectId)
    const n = phase.start && phase.start <= at.today && !phase.done ? Math.max(1, running) : 1
    return [Math.max(0.5, base[0] / n), Math.max(0.6, base[1] / n)]
  }
}

/** The pledged stretches on a day. */
export function pledgedOn(pledge: Pledge, day: string): PledgeTime[] {
  const wd = weekdayOf(day)
  return pledge.times.filter(t => t.days.includes(wd))
}

export interface Meter {
  usedMinutes: number
  low: number
  high: number
  /** Minutes still to go to the low and the high end (0 once met). */
  toLow: number
  toHigh: number
  met: boolean
  /** Each project's minutes used, and its share's low and high, in hours. */
  shares: Array<{ projectId: string; usedMinutes: number; low: number; high: number }>
}

/** The week's pledge meter: the minutes used (by project) against the pledge. */
export function meter(pledge: Pledge, usedBy: Record<string, number>): Meter {
  const [low, high] = weeklyPledge(pledge)
  const used = Object.values(usedBy).reduce((n, m) => n + m, 0)
  return {
    usedMinutes: used, low, high,
    toLow: Math.max(0, low * 60 - used), toHigh: Math.max(0, high * 60 - used), met: used >= low * 60 && low > 0,
    shares: Object.keys({ ...pledge.shares, ...usedBy }).map(projectId => {
      const [lo, hi] = projectWeekly(pledge, projectId)
      return { projectId, usedMinutes: usedBy[projectId] ?? 0, low: lo, high: hi }
    }),
  }
}
