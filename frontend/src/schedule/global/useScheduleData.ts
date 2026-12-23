// The Schedule's data (roadmap GS6): each project's plan and the writer's pledge, library and own items, loaded from the backend
// (api/scheduleApi.ts) and saved back a moment after a change, whole, as the backend takes them.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  emptyPlan, getPlan, getWriterSchedule, putLibrary, putOwn, putPlan, putPledge, type LibraryEntry, type OwnPlan, type Pledge, type SchedulePlan, type WriterSchedule,
} from '../../api/scheduleApi'
import type { ProjectRef } from './board'

export type Status = 'loading' | 'ready' | 'error'
const SAVE_AFTER_MS = 600
/** Said on the window when the Schedule has saved a change (what reads the plans elsewhere, such as the top bar's reminder, reads them again);
 * `detail.from` names the copy of the data that saved it. */
export const SCHEDULE_SAVED = 'scriblr:schedule-saved'
export interface SavedDetail { from: string }

// What came back is taken for a plan, or the writer's, only when it is one (an older backend, or a stand-in, answers otherwise).
const asPlan = (p: unknown): SchedulePlan => {
  const q = p as Partial<SchedulePlan> | null
  return q && Array.isArray(q.phases) && Array.isArray(q.items) ? { ...emptyPlan(), ...q } as SchedulePlan : emptyPlan()
}
const asWriter = (w: unknown): WriterSchedule | null => {
  const q = w as Partial<WriterSchedule> | null
  return q && q.pledge && q.own && Array.isArray(q.own.items) && Array.isArray(q.library) ? q as WriterSchedule : null
}

export interface ScheduleData {
  status: Status
  plans: Record<string, SchedulePlan>
  writer: WriterSchedule | null
  setPlan: (projectId: string, change: (plan: SchedulePlan) => SchedulePlan) => void
  setOwn: (change: (own: OwnPlan) => OwnPlan) => void
  setLibrary: (change: (library: LibraryEntry[]) => LibraryEntry[]) => void
  setPledge: (change: (pledge: Pledge) => Pledge) => void
  /** Saves now what is waiting to be saved. */
  flush: () => void
}

let copies = 0

/** `reload`: read everything again when it changes. `follow`: read it again, quietly, when another copy (the Writer's settings, or the
 * Schedule's tile) has saved a change, keeping here what is still waiting to be saved. */
export function useScheduleData(projects: Array<Pick<ProjectRef, 'id'>>, reload = 0, follow = false): ScheduleData {
  const ids = useMemo(() => projects.map(p => p.id).join('|'), [projects])
  const [status, setStatus] = useState<Status>('loading')
  const [plans, setPlans] = useState<Record<string, SchedulePlan>>({})
  const [writer, setWriter] = useState<WriterSchedule | null>(null)
  const waiting = useRef(new Map<string, () => Promise<unknown>>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [me] = useState(() => `copy${(copies += 1)}`)

  useEffect(() => {
    if (!follow) return undefined
    let live = true
    const again = (e: Event) => {
      if ((e as CustomEvent<SavedDetail | undefined>).detail?.from === me) return
      const list = ids ? ids.split('|') : []
      Promise.all([getWriterSchedule(), ...list.map(id => getPlan(id).then(plan => [id, plan] as const))])
        .then(([w, ...got]) => {
          if (!live) return
          const keep = waiting.current, fresh = asWriter(w)
          if (fresh) {
            setWriter(now => (now ? {
              pledge: keep.has('writer:pledge') ? now.pledge : fresh.pledge,
              library: keep.has('writer:library') ? now.library : fresh.library,
              own: keep.has('writer:own') ? now.own : fresh.own,
            } : fresh))
          }
          setPlans(now => {
            const next = { ...now }
            for (const [id, plan] of got as Array<readonly [string, unknown]>) if (!keep.has(`plan:${id}`)) next[id] = asPlan(plan)
            return next
          })
        }, () => {})
    }
    window.addEventListener(SCHEDULE_SAVED, again)
    return () => { live = false; window.removeEventListener(SCHEDULE_SAVED, again) }
  }, [follow, ids, me])

  useEffect(() => {
    let live = true
    const list = ids ? ids.split('|') : []
    setStatus('loading')
    Promise.all([getWriterSchedule(), ...list.map(id => getPlan(id).then(plan => [id, plan] as const))])
      .then(([w, ...got]) => {
        if (!live) return
        setWriter(asWriter(w))
        setPlans(Object.fromEntries((got as Array<readonly [string, unknown]>).map(([id, plan]) => [id, asPlan(plan)])))
        setStatus('ready')
      })
      .catch(() => { if (live) setStatus('error') })
    return () => { live = false }
  }, [ids, reload])

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const jobs = [...waiting.current.values()]
    waiting.current.clear()
    if (!jobs.length) return
    void Promise.all(jobs.map(job => job())).then(() => window.dispatchEvent(new CustomEvent<SavedDetail>(SCHEDULE_SAVED, { detail: { from: me } })), () => setStatus('error'))
  }, [me])
  const later = useCallback((key: string, job: () => Promise<unknown>) => {
    waiting.current.set(key, job)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_AFTER_MS)
  }, [flush])
  useEffect(() => () => flush(), [flush])

  const setPlan = useCallback((projectId: string, change: (plan: SchedulePlan) => SchedulePlan) => {
    setPlans(now => {
      const before = now[projectId]
      if (!before) return now
      const next = change(before)
      later(`plan:${projectId}`, () => putPlan(projectId, next))
      return { ...now, [projectId]: next }
    })
  }, [later])
  const setWriterPart = useCallback(<K extends keyof WriterSchedule>(part: K, change: (value: WriterSchedule[K]) => WriterSchedule[K], save: (value: WriterSchedule[K]) => Promise<unknown>) => {
    setWriter(now => {
      if (!now) return now
      const value = change(now[part])
      later(`writer:${String(part)}`, () => save(value))
      return { ...now, [part]: value }
    })
  }, [later])
  const setOwn = useCallback((change: (own: OwnPlan) => OwnPlan) => setWriterPart('own', change, putOwn), [setWriterPart])
  const setLibrary = useCallback((change: (library: LibraryEntry[]) => LibraryEntry[]) => setWriterPart('library', change, putLibrary), [setWriterPart])
  const setPledge = useCallback((change: (pledge: Pledge) => Pledge) => setWriterPart('pledge', change, putPledge), [setWriterPart])

  return { status, plans, writer, setPlan, setOwn, setLibrary, setPledge, flush }
}
