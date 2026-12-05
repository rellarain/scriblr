import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { api } from '../api/client'
import type { FacetActivityData } from '../lib/facets'
import { addDays } from '../lib/projection'
import { loadReader, useReader } from '../assets/Interfaces/reader/readerStore'
import { loadLearning, useLearning } from '../assets/Interfaces/learning/learningStore'
import { loadPlan, usePlanSnapshot } from '../plan/projectPlanStore'
import { useStaff } from '../feedback/staffStore'
import { useQueues, useStaffChats } from '../support/supportStores'
import { ROLE_LABEL, mondayOf, weekDays, type RoleKey } from '../schedule/roleCalendar'
import { ROLE_COLOR, ROLE_HUES } from '../theme/zoneLooks'
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon } from '../assets/icons'
import { adminDay, helperDay, learningDay, readingDay, writingDay, type ProjectActivity, type RoleDay } from './roleActivity'
import '../feedback/feedback.scss'
import '../schedule/roleSchedule.scss'
import './activityLog.scss'

// UUI Dashboard › Activity Log (U6): a week of what was done, newest day first, for every role the account holds or one of them. A day is a
// line per role, its summary; a line opens to that day's events with their times.

const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const roleVars = (role: RoleKey): CSSProperties => ({ '--rs-role': `color-mix(in srgb, hsl(${ROLE_HUES[role]} ${ROLE_COLOR.s}% ${ROLE_COLOR.l}%) ${ROLE_COLOR.mix}%, var(--ink))` }) as CSSProperties

interface ProjectRef { projectId: string; title?: string }

// Each project's facet activity, read when writing is shown.
function useProjectActivity(enabled: boolean): ProjectActivity[] {
  const [list, setList] = useState<ProjectActivity[]>([])
  useEffect(() => {
    if (!enabled) return
    let live = true
    void (async () => {
      try {
        const projects = await api.get<ProjectRef[]>('/projects')
        const data = await Promise.all(projects.map(p => api.get<FacetActivityData>(`/projects/${encodeURIComponent(p.projectId)}/activity/facets`).catch(() => null)))
        if (live) setList(projects.flatMap((p, i) => (data[i] && Array.isArray(data[i]?.events) ? [{ title: p.title || 'Project', data: data[i] as FacetActivityData }] : [])))
      } catch { /* no projects: no writing */ }
    })()
    return () => { live = false }
  }, [enabled])
  return list
}

export default function ActivityLog({ roles }: { roles: RoleKey[] }) {
  const has = (r: RoleKey) => roles.includes(r)
  const projects = useProjectActivity(has('writing'))
  const reader = useReader()
  const learning = useLearning()
  const plan = usePlanSnapshot()
  const staff = useStaff()
  const chats = useStaffChats()
  const queues = useQueues()
  const wantsReading = has('reading')
  const wantsLearning = has('learning')
  const wantsAdmin = has('admin')
  useEffect(() => { if (wantsReading) void loadReader() }, [wantsReading])
  useEffect(() => { if (wantsLearning) void loadLearning() }, [wantsLearning])
  useEffect(() => { if (wantsAdmin && plan.status === 'idle') void loadPlan() }, [wantsAdmin, plan.status])

  const [monday, setMonday] = useState(() => mondayOf(today()))
  const [only, setOnly] = useState<RoleKey | null>(null)
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const now = today()
  const days = weekDays(monday).filter(d => d <= now).reverse()
  const shown = roles.filter(r => only === null || r === only)
  const me = queues.view?.me ?? null

  const log = useMemo(() => days.map(date => {
    const lines: RoleDay[] = []
    for (const r of shown) {
      const line = r === 'writing' ? writingDay(projects, date)
        : r === 'reading' && reader.reader ? readingDay(reader.reader.activity ?? {}, reader.reader.ledger ?? [], id => reader.bookById(id)?.title ?? 'a book', date)
        : r === 'learning' && learning.training?.content && learning.training.progress ? learningDay(learning.training, date)
        : r === 'helper' && chats.view && Array.isArray(chats.view.closed) ? helperDay(chats.view.closed ?? [], chats.view.me, me ? [me.thisWeek] : [], now, date)
        : r === 'admin' && plan.view ? adminDay(plan.view.items, plan.view.me, Array.isArray(staff.bundle?.messages) ? staff.bundle.messages : [], date)
        : null
      if (line) lines.push(line)
    }
    return { date, lines }
  }), [days.join(), shown.join(), projects, reader, learning.training, chats.view, me, plan.view, staff.bundle, now])  // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (key: string) => setOpen(s => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })
  const thisWeek = monday >= mondayOf(now)

  return (
    <div className="alLog fbScope">
      <div className="rsBar">
        {roles.length > 1 && (
          <div className="rsChips" role="group" aria-label="Show the activity of">
            <button type="button" className="rsChip" aria-pressed={only === null} onClick={() => setOnly(null)}>Every role</button>
            {roles.map(r => (
              <button key={r} type="button" className="rsChip alRoleChip" style={roleVars(r)} aria-pressed={only === r} onClick={() => setOnly(only === r ? null : r)}>
                <span className="rsDot" aria-hidden="true" />{ROLE_LABEL[r]}
              </button>
            ))}
          </div>
        )}
        <div className="rsBarGroup">
          <button type="button" className="fbIconBtn" aria-label="The week before" title="The week before" onClick={() => setMonday(m => addDays(m, -7))}><ChevronLeftIcon size={14} /></button>
          <span className="rsRange">{short(monday)} – {short(addDays(monday, 6))}</span>
          <button type="button" className="fbIconBtn" aria-label="The week after" title="The week after" disabled={thisWeek} onClick={() => setMonday(m => addDays(m, 7))}><ChevronRightIcon size={14} /></button>
        </div>
      </div>
      {log.map(({ date, lines }) => (
        <section key={date} className="alDay" aria-label={dayLabel(date)}>
          <h3 className="fbLabel">{date === now ? `Today · ${dayLabel(date)}` : dayLabel(date)}</h3>
          {lines.length === 0 && <p className="fbMuted">Nothing recorded.</p>}
          {lines.map(line => {
            const key = `${date}:${line.role}`
            const expanded = open.has(key)
            return (
              <div key={key} className="alLine" style={roleVars(line.role)}>
                <button type="button" className="alHead" aria-expanded={expanded} onClick={() => toggle(key)}>
                  <span className="rsDot" aria-hidden="true" />
                  <span className="alSummary"><b>{ROLE_LABEL[line.role]}</b>: {line.summary}</span>
                  {expanded ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
                </button>
                {expanded && (
                  <ul className="alEvents" aria-label={`${ROLE_LABEL[line.role]} on ${dayLabel(date)}`}>
                    {line.events.map((e, i) => <li key={i}><span className="alTime">{e.time ?? ''}</span><span>{e.text}</span></li>)}
                  </ul>
                )}
              </div>
            )
          })}
        </section>
      ))}
      <p className="fbMuted">A day is a line per role; a line opens to that day’s events.</p>
    </div>
  )
}
