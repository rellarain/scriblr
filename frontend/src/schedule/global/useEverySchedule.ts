// The global Schedule outside the Writer (roadmap GS10): every project's plan, the writer's own items and the account's roles on one board, for
// the User UI's Schedule console and drawer and the top bar (Now and next, the reminder).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../api/client'
import { PROJECTS_CHANGED } from '../../api/projectsApi'
import type { Item, SchedulePlan } from '../../api/scheduleApi'
import { loadLearning, useLearning } from '../../assets/Interfaces/learning/learningStore'
import { courseProgress } from '../../assets/Interfaces/learning/learningContent'
import { getKv } from '../../settings/settingsStore'
import { saveSchedule } from '../../support/supportStores'
import { saveBlocks } from '../calendarStore'
import { helperEntries, planEntries, readingDues, type Entry, type RoleKey } from '../roleCalendar'
import { useRoleSources } from '../useRoleSources'
import { OWN_HUE, buildBoard, type ProjectRef } from './board'
import { blocksFrom, coursePhases, hasOwnBlocks, helperBlocksFrom, readingPhase, roleId, roleOf, rolePlan, roleRef, type RolePhases } from './rolePlans'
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

/** A button an opened item offers in place of Done and Skip, where the item is changed elsewhere (the Office's Claim and Done). */
export interface ItemAction { label: string; run: () => void; main?: boolean }

/** What the roles other than writing add to the Schedule: each a project of its own (`role:reading` …) with its plan. */
export interface ExtraPlans {
  refs: ProjectRef[]
  plans: Record<string, SchedulePlan>
  /** A change to a role's plan, kept in its blocks; the reason in words when the role's time is not changed here. */
  setPlan: (id: string, change: (plan: SchedulePlan) => SchedulePlan) => string | null
  /** The refs something new can be made in (the helper's time is set in the Helper's settings). */
  makeIn: (id: string) => boolean
  /** Only roles, no writing: the writer's own items and the pledge are not shown (the Reader's and Learning's Schedule). */
  onlyRoles: boolean
  /** What an opened item offers in place of Done and Skip, when it is changed elsewhere. */
  actions?: (projectId: string, item: Item) => ItemAction[] | undefined
}

const PHASES_SAY = 'A course\u2019s dates come from Learning, and the books being read from the Reader: they are not changed here.'
const READER_GOALS = { pagesPerDay: 20, minutesPerDay: 30 }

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
  // Learning's courses and the Reader's books being read, as phases (GS11).
  const learning = useLearning()
  const wantsLearning = others.includes('learning')
  useEffect(() => { if (wantsLearning) void loadLearning() }, [wantsLearning])
  const phased = useMemo<Partial<Record<RoleKey, RolePhases>>>(() => {
    const out: Partial<Record<RoleKey, RolePhases>> = {}
    const t = learning.training
    if (wantsLearning && t && Array.isArray(t.content?.courses) && t.progress) {
      out.learning = coursePhases(t.content, t.progress, today, id => {
        const c = t.content.courses.find(x => x.id === id)
        if (!c) return 0
        const p = courseProgress(c, t.progress)
        return (p.lessons - p.lessonsDone) * 20
      })
    }
    if (others.includes('reading') && reader.reader?.holdings) {
      const goals = { ...READER_GOALS, ...(getKv<{ pagesPerDay: number; minutesPerDay?: number }>('scriblr.reader.goals') ?? {}) }
      out.reading = readingPhase(reader.reader.holdings, id => reader.bookById(id)?.title ?? 'A book', goals, today)
    }
    return out
  }, [learning.training, wantsLearning, others, reader, today])
  const plans = useMemo(() => Object.fromEntries(others.map(r => [roleId(r), rolePlan(r, calendar.blocks, read, phased[r])])), [others, calendar.blocks, read, phased])
  const refs = useMemo(() => others.map(roleRef), [others])
  const setPlan = useCallback((id: string, change: (p: SchedulePlan) => SchedulePlan): string | null => {
    const role = roleOf(id)
    const before = plans[id]
    if (!role || !before) return null
    const after = change(before)
    if (after === before) return null
    if (role === 'helper') {
      if (!me) return null
      const got = helperBlocksFrom(before, after, me.nextWeek, me.allotment)
      if ('refused' in got) return got.refused
      if (JSON.stringify(got.blocks) !== JSON.stringify(me.nextWeek.blocks)) void saveSchedule(got.blocks)
      return null
    }
    if (!hasOwnBlocks(role)) return null
    if (JSON.stringify(after.phases) !== JSON.stringify(before.phases)) return PHASES_SAY
    void saveBlocks(blocksFrom(role, calendar.blocks, before, after, () => `blk-${Math.random().toString(36).slice(2, 10)}`, localToday()))
    return null
  }, [plans, calendar.blocks, me])
  const makeIn = useCallback((id: string) => { const r = roleOf(id); return !r || hasOwnBlocks(r) || (r === 'helper' && (me?.allotment ?? 0) > 0) }, [me])
  const onlyRoles = !roles.includes('writing')
  return useMemo(() => ({ refs, plans, setPlan, makeIn, onlyRoles }), [refs, plans, setPlan, makeIn, onlyRoles])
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
