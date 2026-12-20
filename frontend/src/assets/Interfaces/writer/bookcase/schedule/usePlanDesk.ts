import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { streakUntil } from '../../../../../lib/activityCalendar'
import { carryForward, endedItems } from '../../../../../lib/carryForward'
import { FACETS, dayValue, type FacetActivityData, type Planner } from '../../../../../lib/facets'
import type { ProjectFacts } from '../../../../../lib/goalFacts'
import { migrateLegacy } from '../../../../../lib/legacySchedule'
import { addDays, weekOf } from '../../../../../lib/projection'
import { shiftOccurrences, type ShiftOccurrence } from '../../../../../lib/recurrence'
import { slotOfDate } from '../../../../../lib/ribbon'
import { goalNotices } from '../../../../../notifications/notices'
import { postNotices } from '../../../../../notifications/notificationStore'
import { getKv } from '../../../../../settings/settingsStore'
import type { OwnedProgress } from '../../schedule/GoalsCard'
import { getTicks, putTicks } from '../../schedule/scheduleApi'
import { ACCOUNT_OWNER, ownedProgress, useOwners } from '../../schedule/useOwners'
import { useProjectFacts } from '../../schedule/useProjectFacts'
import { localToday, useSchedule } from '../../schedule/useSchedule'
import { useShiftEndReminders, useShiftReminders } from '../../schedule/useShiftReminders'
import { useStoredState } from '../../storage'

// Everything the bookcase's Schedule works on: the plan of each project it shows (its sessions, checklists, routines and goals), the writer's own, what is ticked
// off on a day, how far the goals are, and what was done. It also looks after them: the tasks of a session that is over go back to their list, the
// reminders are set, and the notices about goals and streaks are sent.

export interface PlanOwner { id: string; label: string; projectId: string | null; planner: Planner; setPlanner: (p: Planner) => void }
export type Session = ShiftOccurrence & { ownerId: string }
const NO_SESSIONS: Session[] = []

export interface PlanDesk {
  loading: boolean
  error: string | null
  today: string
  nowSlot: number
  // The writer's own plan first, then each project's (a desk aside has the project's alone).
  owners: PlanOwner[]
  owner: (id: string) => PlanOwner | undefined
  facts: ProjectFacts[]
  activity: FacetActivityData
  activityOf: Record<string, FacetActivityData>
  progress: OwnedProgress[]
  words: { today: number; week: number; streak: number; daily: number | null; weekly: number | null }
  sessions: (from: string, to: string) => Session[]
  ticked: (ownerId: string, date: string) => string[]
  loadTicks: (ownerId: string, date: string) => void
  tick: (ownerId: string, date: string, id: string, on: boolean) => void
  // Asks again for what was done (after a save).
  reload: () => void
}

// What is ticked off in a project on a day, the same for every desk that shows it (the Schedule and Project settings), since a day's ticks are saved together.
let dayTicks: Record<string, string[]> = {}
const watching = new Set<() => void>()
const changeTicks = (change: (now: Record<string, string[]>) => Record<string, string[]>) => { dayTicks = change(dayTicks); for (const tell of watching) tell() }
const watchTicks = (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell) } }
export function __resetDayTicksForTests() { dayTicks = {} }

// `aside`: it only shows and changes the plans, and leaves looking after them (reminders, notices, what a session left undone) to the Schedule.
export function usePlanDesk(projects: Array<{ id: string; title: string }>, aside = false): PlanDesk {
  const ids = projects.map(p => p.id)
  const schedule = useSchedule(ids)
  const facts = useProjectFacts(ids)
  const titles = useMemo(() => Object.fromEntries(projects.map(p => [p.id, p.title])), [projects.map(p => `${p.id}${p.title}`).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const { owners: all, account, setAccount } = useOwners(aside ? 'project' : 'dash', ids, titles, schedule)
  const owners = all as PlanOwner[]
  const [accountTicks, setAccountTicks] = useStoredState<Record<string, string[]>>('scriblr.writer.ticks.account', {})
  const projectTicks = useSyncExternalStore(watchTicks, () => dayTicks)
  const [nowSlot, setNowSlot] = useState(() => slotOfDate(new Date()))
  useEffect(() => { const t = setInterval(() => setNowSlot(slotOfDate(new Date())), 30_000); return () => clearInterval(t) }, [])
  const today = schedule.loading ? localToday() : schedule.facets.today

  // The old task list, routine list and word goals (kept in the settings store) become the writer's own plan, once.
  const [moved, setMoved] = useStoredState<boolean>('scriblr.writer.planner.migrated', false)
  useEffect(() => {
    if (moved || aside || schedule.loading) return
    setMoved(true)
    const m = migrateLegacy(getKv('scriblr.writer.tasks'), getKv('scriblr.writer.routines'), getKv('scriblr.writer.goals'), today)
    if (!m) return
    setAccount({ ...account, items: [...account.items, ...m.planner.items], routines: [...account.routines, ...m.planner.routines], goals: [...account.goals, ...m.planner.goals] })
    if (m.ticked.length) setAccountTicks({ ...accountTicks, [today]: m.ticked })
  }, [moved, schedule.loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- ticks, a day at a time ----
  const ownersRef = useRef(owners)
  ownersRef.current = owners
  const key = (ownerId: string, date: string) => `${ownerId}|${date}`
  const ticked = useCallback((ownerId: string, date: string) => (ownerId === ACCOUNT_OWNER ? accountTicks[date] : projectTicks[key(ownerId, date)]) ?? [], [accountTicks, projectTicks])
  const asked = useRef(new Set<string>())
  const loadTicks = useCallback((ownerId: string, date: string) => {
    const k = key(ownerId, date)
    if (ownerId === ACCOUNT_OWNER || asked.current.has(k)) return
    asked.current.add(k)
    getTicks(ownerId, date).then(list => changeTicks(prev => ({ ...prev, [k]: prev[k] ?? list })), () => { asked.current.delete(k) })
  }, [])
  const tick = useCallback((ownerId: string, date: string, id: string, on: boolean) => {
    const now = ticked(ownerId, date)
    const next = on ? [...new Set([...now, id])] : now.filter(x => x !== id)
    if (ownerId === ACCOUNT_OWNER) setAccountTicks({ ...accountTicks, [date]: next })
    else { asked.current.add(key(ownerId, date)); changeTicks(prev => ({ ...prev, [key(ownerId, date)]: next })); putTicks(ownerId, date, next).catch(() => {}) }
    const o = ownersRef.current.find(x => x.id === ownerId)
    if (!o) return
    const item = o.planner.items.find(i => i.id === id)
    const routine = o.planner.routines.find(r => r.id === id)
    if (item) {
      // Done once and for all, unless it is on a session that comes round (ticked a day at a time).
      const session = item.shiftId ? o.planner.shifts.find(s => s.id === item.shiftId) : null
      if (!session?.recurrence) o.setPlanner({ ...o.planner, items: o.planner.items.map(i => (i.id === id ? { ...i, doneOn: on ? date : null } : i)) })
    } else if (routine?.recurrence.kind === 'interval') o.setPlanner({ ...o.planner, routines: o.planner.routines.map(r => (r.id === id ? { ...r, lastDone: on ? date : null } : r)) })
  }, [ticked, accountTicks, setAccountTicks])
  const ownerKey = owners.map(o => o.id).join()
  useEffect(() => { for (const o of ownersRef.current) loadTicks(o.id, today) }, [ownerKey, today, loadTicks])

  // ---- the tasks left on a session that is over go back to their list (those ticked on the day are done) ----
  useEffect(() => {
    if (aside || schedule.loading) return
    for (const o of owners) {
      const ended = endedItems(o.planner, today, nowSlot)
      if (ended.length === 0) continue
      const unknown = [...new Set(ended.map(e => e.date))].filter(d => o.id !== ACCOUNT_OWNER && projectTicks[key(o.id, d)] === undefined)
      if (unknown.length) { for (const d of unknown) loadTicks(o.id, d); continue }
      o.setPlanner(carryForward(o.planner, today, nowSlot, (date, id) => ticked(o.id, date).includes(id)))
    }
  }, [aside, owners, today, nowSlot, schedule.loading, ticked, loadTicks, projectTicks])

  // ---- the goals, and the words ----
  const progress = useMemo(() => ownedProgress(owners, facts, schedule.facets, today), [owners, facts, schedule.facets, today])
  const { daily } = schedule.facets
  const words = useMemo(() => {
    let week = 0
    for (let d = weekOf(today); d <= today; d = addDays(d, 1)) week += dayValue(daily[d], 'draft')
    // A goal on the words: the open project's own, or else the writer's, or else the projects' added together.
    const on = (pick: 'daily' | 'weekly'): number | null => {
      const goals = progress.filter(x => x.p.goal.facet === 'draft' && x.p.goal.scope === 'project' && x.p.goal[pick])
      const mine = goals.filter(x => x.ownerId === ACCOUNT_OWNER), theirs = goals.filter(x => x.ownerId !== ACCOUNT_OWNER)
      const use = ids.length === 1 && theirs.length ? theirs : mine.length ? mine.slice(0, 1) : theirs
      return use.length ? use.reduce((n, x) => n + (x.p.goal[pick] ?? 0), 0) : null
    }
    return { today: dayValue(daily[today], 'draft'), week, streak: streakUntil(d => dayValue(daily[d], 'draft') > 0, today), daily: on('daily'), weekly: on('weekly') }
  }, [daily, today, progress, ids.length])

  useEffect(() => {
    if (aside || schedule.loading) return
    const label = (id: string) => (id === ACCOUNT_OWNER ? null : owners.find(o => o.id === id)?.label ?? 'A project')
    const active = (d: string) => FACETS.some(f => dayValue(daily[d], f) > 0)
    void postNotices(goalNotices(progress.map(x => ({ ...x, owner: label(x.ownerId) })), { today, week: weekOf(today), streak: streakUntil(active, today), todayActive: active(today), hour: new Date().getHours() }))
  }, [aside, schedule.loading, progress, owners, daily, today])

  // ---- sessions and their reminders ----
  const sessions = useCallback((from: string, to: string): Session[] => owners.flatMap(o => shiftOccurrences(o.planner.shifts, o.planner.restDays, from, to).map(s => ({ ...s, ownerId: o.id })))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startSlot - b.startSlot), [owners])
  const todays = useMemo(() => sessions(today, today), [sessions, today])
  const lead = account.reminderLeadMinutes
  useShiftReminders(aside ? NO_SESSIONS : todays, lead, today)
  const tickedRef = useRef(ticked)
  tickedRef.current = ticked
  const endings = useMemo(() => todays.map(s => ({
    key: `${s.ownerId}:${s.shiftId}`, title: s.title, date: s.date, endSlot: s.endSlot,
    pending: () => (ownersRef.current.find(o => o.id === s.ownerId)?.planner.items ?? []).filter(i => i.shiftId === s.shiftId && !i.doneOn && !tickedRef.current(s.ownerId, s.date).includes(i.id)).length,
  })), [todays])
  useShiftEndReminders(endings, lead !== null && !aside, today)

  const owner = useCallback((id: string) => owners.find(o => o.id === id), [owners])
  return { loading: schedule.loading, error: schedule.error, today, nowSlot, owners, owner, facts, activity: schedule.facets, activityOf: schedule.byProject, progress, words, sessions, ticked, loadTicks, tick, reload: schedule.reload }
}
