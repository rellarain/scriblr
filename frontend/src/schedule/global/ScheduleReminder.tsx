import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import { PROJECTS_CHANGED } from '../../api/projectsApi'
import { clock } from '../../lib/schedule/dates'
import { BellIcon, CloseIcon } from '../../assets/icons'
import { useStoredState } from '../../assets/Interfaces/writer/storage'
import { MAIN_PATH } from '../../shell/routes'
import { OWN_HUE, buildBoard, type ProjectRef } from './board'
import { requestOpen } from './openRequest'
import { SCHEDULE_SAVED, useScheduleData } from './useScheduleData'
import { duration } from './words'
import './schedule.scss'

interface Props {
  /** The day and the time now (tests set them; else the clock). */
  today?: string
  now?: number
}

interface ProjectRow { projectId: string; title: string; courseId?: string | null; shelved?: boolean }

const pad = (n: number) => String(n).padStart(2, '0')
function clockNow(): { today: string; now: number } {
  const d = new Date()
  return { today: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, now: d.getHours() * 60 + d.getMinutes() }
}

// A reminder before a timed item, inside the app (docs/requirements/schedule-v1.md, Tracking and the day's routines; roadmap GS8): in the top bar,
// to the left of the Clock's toggle. It shows the item, its time and how soon, as long before as the Schedule's settings say (Remind me), with
// Open (the item, in the Writer's Schedule) and a button to dismiss it.
export default function ScheduleReminder({ today: fixedToday, now: fixedNow }: Props) {
  const navigate = useNavigate()
  const [remind] = useStoredState<number>('scriblr.schedule.remind', 10)
  const [projects, setProjects] = useState<ProjectRef[]>([])
  const [version, setVersion] = useState(0)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const [at, setAt] = useState(clockNow)
  useEffect(() => { const t = setInterval(() => setAt(clockNow()), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const again = () => setVersion(v => v + 1)
    window.addEventListener(SCHEDULE_SAVED, again)
    window.addEventListener(PROJECTS_CHANGED, again)
    return () => { window.removeEventListener(SCHEDULE_SAVED, again); window.removeEventListener(PROJECTS_CHANGED, again) }
  }, [])
  useEffect(() => {
    let live = true
    api.get<ProjectRow[]>('/projects').then(list => {
      if (live && Array.isArray(list)) setProjects(list.filter(p => p && p.projectId && (!p.courseId || p.shelved)).map(p => ({ id: p.projectId, title: p.title, hue: OWN_HUE })))
    }, () => {})
    return () => { live = false }
  }, [version])
  const data = useScheduleData(projects, version)
  const today = fixedToday ?? at.today
  const now = fixedNow ?? at.now
  const board = useMemo(() => buildBoard({ today, projects, plans: data.plans, writer: data.writer }), [today, projects, data.plans, data.writer])
  if (!remind || data.status !== 'ready') return null
  const next = board.entriesOn(today)
    .filter(e => e.time && e.step === null && e.status === 'todo' && e.time.start > now && e.time.start - now <= remind)
    .sort((a, b) => a.time!.start - b.time!.start)[0]
  if (!next || dismissed === next.key) return null
  const when = `at ${clock(next.time!.start)}, in ${duration(next.time!.start - now)}`
  return (
    <div className="sgRemind" role="status" aria-label={`Coming up: ${next.title}, ${when}`} title={`A reminder ${remind} minutes before a timed item (set in the Schedule’s settings)`}>
      <BellIcon size={14} />
      <span className="sgRemindTitle">{next.title}</span>
      <span className="sgRemindWhen">{when}</span>
      <button type="button" className="sgRemindBtn" onClick={() => { requestOpen({ projectId: next.projectId, key: next.key, day: today }); setDismissed(next.key); navigate(MAIN_PATH.writer) }}>Open</button>
      <button type="button" className="sgRemindX" aria-label={`Dismiss the reminder for ${next.title}`} title="Dismiss" onClick={() => setDismissed(next.key)}><CloseIcon size={12} /></button>
    </div>
  )
}
