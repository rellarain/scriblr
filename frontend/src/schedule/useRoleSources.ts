import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import { emptyPlanner, normalizePlanner, type Planner } from '../lib/facets'
import { getKv, setKv, subscribeKv } from '../settings/settingsStore'
import { loadReader, useReader } from '../assets/Interfaces/reader/readerStore'
import { loadPlan, usePlanSnapshot } from '../plan/projectPlanStore'
import { useQueues } from '../support/supportStores'
import { loadCalendar, useCalendar } from './calendarStore'
import type { PlannerOwner, RoleKey } from './roleCalendar'

// Where the Schedule console reads each role from (UUI U5), loading only what the roles shown need: the writing planners (every project's and the
// account's, kept in the settings store), the helper weeks (the support queues, already read by the shell), the Reader's holdings, the Project
// Plan, and the user's own blocks.

export const ACCOUNT_PLANNER = 'scriblr.writer.planner.account'
export const ACCOUNT_OWNER = 'account'

interface ProjectRef { projectId: string; title?: string }

export function usePlannerOwners(enabled: boolean) {
  const [owners, setOwners] = useState<PlannerOwner[]>([])
  const load = useCallback(async () => {
    const account: PlannerOwner = { id: ACCOUNT_OWNER, label: 'Account', planner: normalizePlanner({ ...emptyPlanner(), ...(getKv<Planner>(ACCOUNT_PLANNER) ?? {}) }) }
    try {
      const projects = await api.get<ProjectRef[]>('/projects')
      const planners = await Promise.all(projects.map(p => api.get<Planner>(`/projects/${encodeURIComponent(p.projectId)}/planner`).catch(() => emptyPlanner())))
      setOwners([account, ...projects.map((p, i) => ({ id: p.projectId, label: p.title || 'Project', planner: normalizePlanner(planners[i]) }))])
    } catch {
      setOwners([account])
    }
  }, [])
  useEffect(() => {
    if (!enabled) return
    void load()
    return subscribeKv(ACCOUNT_PLANNER, () => void load())
  }, [enabled, load])
  // Save one owner's planner: the account's in the settings store, a project's on the backend.
  const savePlanner = useCallback(async (ownerId: string, planner: Planner): Promise<string | null> => {
    setOwners(list => list.map(o => (o.id === ownerId ? { ...o, planner } : o)))
    try {
      if (ownerId === ACCOUNT_OWNER) setKv(ACCOUNT_PLANNER, planner)
      else await api.put<Planner>(`/projects/${encodeURIComponent(ownerId)}/planner`, planner)
      return null
    } catch (err) {
      void load()
      return err instanceof Error ? err.message : 'The session could not be saved.'
    }
  }, [load])
  return { owners, savePlanner }
}

export function useRoleSources(roles: RoleKey[]) {
  const has = (r: RoleKey) => roles.includes(r)
  const own = has('reading') || has('learning') || has('admin')
  const calendar = useCalendar()
  const reader = useReader()
  const plan = usePlanSnapshot()
  const queues = useQueues()
  const writing = usePlannerOwners(has('writing'))
  const wantsReading = has('reading')
  const wantsAdmin = has('admin')
  useEffect(() => { if (own) void loadCalendar() }, [own])
  useEffect(() => { if (wantsReading) void loadReader() }, [wantsReading])
  useEffect(() => { if (wantsAdmin && plan.status === 'idle') void loadPlan() }, [wantsAdmin, plan.status])
  const me = queues.view?.me ?? null
  return useMemo(() => ({ calendar, reader, plan, me, writing }), [calendar, reader, plan, me, writing])
}
