import { useState } from 'react'
import { toIcs } from '../../../../../lib/ics'
import { addDays } from '../../../../../lib/projection'
import type { WeekStart } from '../../../../../lib/scheduleCalendar'
import { ExportIcon, PlusIcon, TrashIcon } from '../../../../icons'
import { newId } from '../../schedule/ids'
import { requestReminderPermission } from '../../schedule/useShiftReminders'
import { useStoredState } from '../../storage'
import type { PlanDesk } from './usePlanDesk'

// The Schedule's own settings: the day a week starts on, reminders, the days off (a session or a routine on one is left out, not missed, and a streak holds),
// and the sessions as a file another calendar reads.
export default function CalendarOptions({ desk }: { desk: PlanDesk }) {
  const [weekStart, setWeekStart] = useStoredState<WeekStart>('scriblr.weekStart', 'monday')
  const [rest, setRest] = useState({ start: '', end: '', label: '', ownerId: '' })
  const mine = desk.owners[0]
  if (!mine) return null
  const save = () => {
    const from = addDays(desk.today, -7), to = addDays(desk.today, 120)
    const due = desk.owners.flatMap(o => [...o.planner.goals.filter(g => g.deadline).map(g => ({ date: g.deadline!, title: `Goal due${o.projectId ? `: ${o.label}` : ''}` })), ...o.planner.items.filter(i => i.dueDate && !i.doneOn).map(i => ({ date: i.dueDate!, title: i.label }))])
    const url = URL.createObjectURL(new Blob([toIcs(desk.sessions(from, to), due)], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'scriblr-schedule.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const add = () => {
    const owner = desk.owner(rest.ownerId || mine.id)
    if (!owner || !rest.start) return
    const end = rest.end && rest.end >= rest.start ? rest.end : rest.start
    owner.setPlanner({ ...owner.planner, restDays: [...owner.planner.restDays, { id: newId('rest'), start: rest.start, end, label: rest.label.trim() }] })
    setRest({ start: '', end: '', label: '', ownerId: rest.ownerId })
  }
  return (
    <section className="bkCard" aria-label="Schedule settings">
      <div className="bkFields">
        <label className="bkField"><span>A week starts on</span><select value={weekStart} onChange={e => setWeekStart(e.target.value as WeekStart)}><option value="monday">Monday</option><option value="sunday">Sunday</option></select></label>
        <label className="bkField"><span>Remind me of a session</span>
          <select value={mine.planner.reminderLeadMinutes ?? ''} onChange={e => { const lead = e.target.value === '' ? null : Number(e.target.value); mine.setPlanner({ ...mine.planner, reminderLeadMinutes: lead }); if (lead !== null) void requestReminderPermission() }}>
            <option value="">Never</option><option value="0">When it starts</option><option value="5">5 minutes before</option><option value="10">10 minutes before</option><option value="30">30 minutes before</option>
          </select>
        </label>
        <div className="bkField"><span>For another calendar</span><button type="button" className="bkBtn" onClick={save}><ExportIcon size={14} /> Save as a calendar file</button></div>
      </div>
      <div className="bkField"><span>Days off</span>
        {desk.owners.flatMap(o => o.planner.restDays.map(r => (
          <div key={r.id} className="bkRow"><span className="bkGrow">{r.label || 'Off'}: {r.start}{r.end !== r.start ? ` to ${r.end}` : ''}{o.projectId ? ` (${o.label})` : ''}</span>
            <button type="button" className="bkIcon" aria-label={`Delete the days off from ${r.start}`} title="Delete" onClick={() => o.setPlanner({ ...o.planner, restDays: o.planner.restDays.filter(x => x.id !== r.id) })}><TrashIcon size={14} /></button></div>
        )))}
        <div className="bkRow bkRow--wrap">
          <input type="date" aria-label="First day off" className="bkShort" value={rest.start} onChange={e => setRest({ ...rest, start: e.target.value })} /><span>to</span>
          <input type="date" aria-label="Last day off" className="bkShort" value={rest.end} onChange={e => setRest({ ...rest, end: e.target.value })} />
          <input aria-label="What for" placeholder="Holiday" className="bkShort" value={rest.label} onChange={e => setRest({ ...rest, label: e.target.value })} />
          {desk.owners.length > 1 && <select aria-label="Whose sessions" className="bkShort" value={rest.ownerId || mine.id} onChange={e => setRest({ ...rest, ownerId: e.target.value })}>{desk.owners.map(o => <option key={o.id} value={o.id}>{o.projectId ? o.label : 'My own'}</option>)}</select>}
          <button type="button" className="bkIcon" aria-label="Add the days off" title="Add" disabled={!rest.start} onClick={add}><PlusIcon size={16} /></button>
        </div>
      </div>
    </section>
  )
}
