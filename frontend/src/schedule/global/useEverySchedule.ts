// The global Schedule outside the Writer (roadmap GS10): every project's plan, the writer's own items and the account's roles on one board, for
// the User UI's Schedule console and drawer and the top bar (Now and next, the reminder).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../api/client'
import { PROJECTS_CHANGED } from '../../api/projectsApi'
import type { SchedulePlan } from '../../api/scheduleApi'
import { saveBlocks } from '../calendarStore'
import { helperEntries, planEntries, readingDues, type Entry, type RoleKey } from '../roleCalendar'
import { useRoleSources } from '../useRoleSources'
import { OWN_HUE, buildBoard, type ProjectRef } from './board'
import { blocksFrom, hasOwnBlocks, roleId, roleOf, rolePlan, roleRef } from './rolePlans'
import { SCHEDULE_SAVED, useScheduleData } from './useScheduleData'

const pad = (n: number) => String(n).padStart(2, '0')
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const shift = (day: string, n: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

interface ProjectRow { projectId: string; title: string; courseId?: string | null; shelved?: boolean; settings?: { themeHue?: number } }

/** Every shelf's project (a course's once it is shelved), in its colour; read again when `version` changes. */
export function useProjectRefs(version = 0, enabled = true): ProjectRef[] {
  const [projects, setProjects] = useState<ProjectRef[]>([])
  useEffect(() => {
    if (!enabled) { setProjects([]); return undefined }
    let live = true
    api.get<ProjectRow[]>('/projects').then(list => {
      if (live && Array.isArray(list)) {
        setProjects(list.filter(p => p && p.projectId && (!p.courseId || p.shelved)).map(p => ({ id: p.projectId, title: p.title, hue: p.settings?.themeHue ?? OWN_HUE })))
      }
    }, () => {})
    return () => { live = false }
  }, [version, enabled])
  return projects
}

/** What the roles other than writing add to the Schedule: each a project of its own (`role:reading` …) with its plan. */
export interface ExtraPlans {
  refs: ProjectRef[]
  plans: Record<string, SchedulePlan>
  /** A change to a role's plan, kept in its blocks; the reason in words when the role's time is not changed here. */
  setPlan: (id: string, change: (plan: SchedulePlan) => SchedulePlan) => string | null
  /** The refs something new can be made in (the helper's time is set in the Helper's settings). */
  makeIn: (id: string) => boolean
}

const HELPER_SAYS = 'Helper time is set in the Helper\u2019s settings, within the Office\u2019s allotment.'

export function useRolePlans(roles: RoleKey[]): ExtraPlans {
  const others = useMemo(() => roles.filter(r => r !== 'writing'), [roles])
  const sources = useRoleSources(others)
  const { calendar, reader, plan, me } = sources
  const today = localToday()
  const read = useMemo(() => {
    const from = shift(today, -120), to = shift(today, 400)
    const out: Entry[] = []
    if (others.includes('helper') && me) out.push(...helperEntries([{ week: 'this', value: me.thisWeek }, { week: 'next', value: me.nextWeek }], from, to))
    if (others.includes('reading') && reader.reader?.holdings) out.push(...readingDues(reader.reader.holdings, id => reader.bookById(id)?.title ?? 'a book', from, to))
    if (others.includes('admin') && plan.view?.items) out.push(...planEntries(plan.view.items, plan.view.me, from, to))
    return out
  }, [others, me, reader, plan, today])
  const plans = useMemo(() => Object.fromEntries(others.map(r => [roleId(r), rolePlan(r, calendar.blocks, read)])), [others, calendar.blocks, read])
  const refs = useMemo(() => others.map(roleRef), [others])
  const setPlan = useCallback((id: string, change: (p: SchedulePlan) => SchedulePlan): string | null => {
    const role = roleOf(id)
    const before = plans[id]
    if (!role || !before) return null
    if (!hasOwnBlocks(role)) return role === 'helper' ? HELPER_SAYS : null
    const after = change(before)
    if (after === before) return null
    void saveBlocks(blocksFrom(role, calendar.blocks, before, after, () => `blk-${Math.random().toString(36).slice(2, 10)}`, localToday()))
    return null
  }, [plans, calendar.blocks])
  const makeIn = useCallback((id: string) => { const r = roleOf(id); return !r || hasOwnBlocks(r) }, [])
  return useMemo(() => ({ refs, plans, setPlan, makeIn }), [refs, plans, setPlan, makeIn])
}

/** Every project's plan, the writer's own items and the roles, on one board for `today`; read again when the Schedule saves or the projects change. */
export function useEverySchedule(roles: RoleKey[], today: string) {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const again = () => setVersion(v => v + 1)
    window.addEventListener(SCHEDULE_SAVED, again)
    window.addEventListener(PROJECTS_CHANGED, again)
    return () => { window.removeEventListener(SCHEDULE_SAVED, again); window.removeEventListener(PROJECTS_CHANGED, again) }
  }, [])
  const projects = useProjectRefs(version, roles.includes('writing'))
  const data = useScheduleData(projects, version)
  const extra = useRolePlans(roles)
  const all = useMemo(() => [...projects, ...extra.refs], [projects, extra.refs])
  const plans = useMemo(() => ({ ...data.plans, ...extra.plans }), [data.plans, extra.plans])
  const board = useMemo(() => buildBoard({ today, projects: all, plans, writer: data.writer }), [today, all, plans, data.writer])
  return { board, status: data.status }
}
