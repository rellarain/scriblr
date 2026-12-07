import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import { emptyPlanner, type Planner, type RibbonData } from '../lib/facets'
import { shiftOccurrences, type ShiftOccurrence } from '../lib/recurrence'
import { slotOfDate } from '../lib/ribbon'
import { getKv, subscribeKv } from '../settings/settingsStore'
import { DEFAULT_LEAD_MINUTES, scheduleNotices } from '../notifications/notices'
import { postNotices } from '../notifications/notificationStore'

// Today's activity (every project added together, in 144 ten-minute slots), the writing sessions scheduled today, and the slot the clock is
// in: read as the app starts, a moment after anything is saved, every minute and at midnight. The schedule reminders are worked out from them
// (UUI U4). They were the header's activity ribbon before the shell round (2026-12-06); the UUI bar's Schedule strip keeps them running.

const ACCOUNT_PLANNER = 'scriblr.writer.planner.account'
const REFRESH_MS = 60_000
const AFTER_SAVE_MS = 1500

interface ProjectRef { projectId: string }

async function loadShifts(today: string): Promise<ShiftOccurrence[]> {
  const projects = await api.get<ProjectRef[]>('/projects')
  const planners = await Promise.all(projects.map(p => api.get<Planner>(`/projects/${encodeURIComponent(p.projectId)}/planner`).catch(() => emptyPlanner())))
  const account = { ...emptyPlanner(), ...(getKv<Planner>(ACCOUNT_PLANNER) ?? {}) }
  const all = [...planners, account]
  return shiftOccurrences(all.flatMap(p => p.shifts ?? []), all.flatMap(p => p.restDays ?? []), today, today)
}

export function useRibbon(): { data: RibbonData | null; shifts: ShiftOccurrence[]; nowSlot: number } {
  const [data, setData] = useState<RibbonData | null>(null)
  const [shifts, setShifts] = useState<ShiftOccurrence[]>([])
  const [nowSlot, setNowSlot] = useState(() => slotOfDate(new Date()))
  const refresh = useCallback(() => {
    api.get<RibbonData>('/activity/ribbon').then(d => {
      setData(d)
      return loadShifts(d.date).then(setShifts)
    }).catch(() => {})
  }, [])
  useEffect(() => {
    refresh()
    let later: ReturnType<typeof setTimeout> | null = null
    // Saves anywhere in the app (see api/client.ts) refresh it a moment after the last one.
    const onChanged = () => { if (later) clearTimeout(later); later = setTimeout(refresh, AFTER_SAVE_MS) }
    window.addEventListener('scriblr:changed', onChanged)
    const unsubscribe = subscribeKv(ACCOUNT_PLANNER, refresh)
    const tick = setInterval(() => {
      const slot = slotOfDate(new Date())
      setNowSlot(prev => {
        if (slot < prev) refresh() // the day rolled over at local midnight
        return slot
      })
    }, 30_000)
    const poll = setInterval(refresh, REFRESH_MS)
    return () => { window.removeEventListener('scriblr:changed', onChanged); unsubscribe(); clearInterval(tick); clearInterval(poll); if (later) clearTimeout(later) }
  }, [refresh])
  return { data, shifts, nowSlot }
}

// Schedule reminders (UUI U4) from the same shifts and today's activity: a session starting within the account's reminder lead (15 minutes
// unless set), and one that went by with nothing done, each posted once.
export function useScheduleNotices(data: RibbonData | null, shifts: ShiftOccurrence[], nowSlot: number) {
  useEffect(() => {
    if (!data) return
    const lead = getKv<Planner>(ACCOUNT_PLANNER)?.reminderLeadMinutes ?? DEFAULT_LEAD_MINUTES
    void postNotices(scheduleNotices(shifts, data, nowSlot, lead))
  }, [data, shifts, nowSlot])
}
