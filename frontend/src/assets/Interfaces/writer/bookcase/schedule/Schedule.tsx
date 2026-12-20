import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { slotTime, type PlanItem } from '../../../../../lib/facets'
import { addDays } from '../../../../../lib/projection'
import { fillColorCss } from '../../../../../theme/bookColors'
import { CalendarIcon, CloseIcon, GearIcon } from '../../../../icons'
import { activityLines, whenText } from './activityLines'
import CalendarOptions from './CalendarOptions'
import { ListAdder, OwnerLists } from './Checklists'
import Goals, { Measured } from './Goals'
import SessionCalendar from './SessionCalendar'
import { usePlanDesk, type PlanDesk, type PlanOwner } from './usePlanDesk'
import './schedule.scss'

interface Props {
  projects: Array<{ id: string; title: string; hue: number }>
  // The project that is open: the Schedule is then one column, its own.
  open: string | null
  // Changes when something was saved: what was done is read again.
  savedAt: string
  onExercise: (projectId: string, item: PlanItem) => void
  // The close button of the column.
  onHide?: () => void
}

function Activity({ desk, hueOf, limit }: { desk: PlanDesk; hueOf: (id: string) => number | null; limit: number }) {
  const lines = useMemo(() => activityLines(Object.entries(desk.activityOf).map(([projectId, data]) => ({ projectId, data })), limit), [desk.activityOf, limit])
  const many = Object.keys(desk.activityOf).length > 1
  return (
    <section className="bkCard" aria-label="Activity">
      <h3 className="bkLab">Activity</h3>
      {lines.length === 0 && <p className="bkSoft">Nothing yet. What you write, plot and tick off is listed here.</p>}
      {lines.map(l => {
        const hue = l.projectId ? hueOf(l.projectId) : null
        return (
          <div key={l.key} className="bkAct"><span>{l.text}</span>
            <span className="bkSoft">{whenText(l.date, l.slot, desk.today, addDays(desk.today, -1))}{many && l.projectId && <><i className="bkHueDot" style={hue === null ? undefined : { '--c': fillColorCss(hue) } as CSSProperties} />{desk.owner(l.projectId)?.label}</>}</span></div>
        )
      })}
    </section>
  )
}

// What comes next: today's sessions, or the next one after today.
function Next({ desk }: { desk: PlanDesk }) {
  const soon = useMemo(() => desk.sessions(desk.today, addDays(desk.today, 14)), [desk.sessions, desk.today]) // eslint-disable-line react-hooks/exhaustive-deps
  const ahead = soon.filter(s => s.date > desk.today || s.endSlot > desk.nowSlot)
  const todays = ahead.filter(s => s.date === desk.today), shown = todays.length > 0 ? [...todays, ...ahead.filter(s => s.date !== desk.today).slice(0, 1)] : ahead.slice(0, 2)
  return (
    <section className="bkCard" aria-label="Sessions">
      <h3 className="bkLab">{todays.length > 0 ? 'Today' : 'Next'}</h3>
      {shown.length === 0 && <p className="bkSoft">No sessions planned. Plan them in Project settings.</p>}
      {shown.map(s => (
        <div key={`${s.shiftId}${s.date}`} className="bkRow"><span className="bkNum bkAt">{s.date === desk.today ? slotTime(s.startSlot) : new Date(`${s.date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span>
          <span className="bkGrow">{s.title || 'Untitled session'}{s.date !== desk.today ? `, ${slotTime(s.startSlot)}` : ''}</span></div>
      ))}
    </section>
  )
}

// The Schedule (docs/requirements/wui-v1.md, The bookcase): with no project open, every project's sessions, checklists, goals and activity; with one open, a column
// with that project's day.
export default function Schedule({ projects, open, savedAt, onExercise, onHide }: Props) {
  const shown = useMemo(() => projects.filter(p => !open || p.id === open), [projects, open])
  const desk = usePlanDesk(shown)
  const [options, setOptions] = useState(false)
  const [made, setMade] = useState<string | null>(null)
  const hueOf = (id: string) => projects.find(p => p.id === id)?.hue ?? null
  const first = useRef(true)
  const { reload } = desk
  useEffect(() => {
    if (first.current) { first.current = false; return undefined }
    const t = setTimeout(reload, 1500)
    return () => clearTimeout(t)
  }, [savedAt, reload])
  const start = (owner: PlanOwner, item: PlanItem) => { if (owner.projectId) onExercise(owner.projectId, item) }
  // The writer's own list comes first when something is on it (with no project at all it is all there is).
  const lists = desk.owners.filter(o => o.projectId || desk.owners.length === 1 || o.planner.items.length > 0 || (o.planner.checklists ?? []).length > 0 || o.planner.routines.length > 0)

  return (
    <>
      <header className="bkCaseHead">
        <CalendarIcon size={16} /><h2>Schedule</h2>
        {!open && <button type="button" className="bkIcon" aria-label="Schedule settings" title="Schedule settings" aria-pressed={options} onClick={() => setOptions(o => !o)}><GearIcon size={16} /></button>}
        {onHide && <button type="button" className="bkIcon" aria-label="Hide the Schedule" title="Hide the Schedule" onClick={onHide}><CloseIcon size={16} /></button>}
      </header>
      <div key={open ? 'one' : 'all'} className="bkScroll bkCaseBody">
        {desk.error && <p role="alert" className="bkCard">{desk.error}</p>}
        {open ? (
          <>
            <section className="bkCard" aria-label="Words today"><Measured label="Words today" done={desk.words.today} total={desk.words.daily} /></section>
            <Next desk={desk} />
            <section className="bkCard" aria-label="Checklists"><h3 className="bkLab">Checklists</h3>{desk.owners.filter(o => o.projectId).map(o => <OwnerLists key={o.id} owner={o} desk={desk} hue={null} named={false} made={made} onStart={start} />)}<ListAdder owners={desk.owners.filter(o => o.projectId)} onAdded={setMade} /></section>
            <Activity desk={desk} hueOf={hueOf} limit={8} />
          </>
        ) : (
          <>
            {options && <CalendarOptions desk={desk} />}
            <SessionCalendar desk={desk} hueOf={hueOf} />
            <div className="bkSched2">
              <section className="bkCard" aria-label="Checklists"><h3 className="bkLab">Checklists</h3>
                {lists.map(o => <OwnerLists key={o.id} owner={o} desk={desk} hue={hueOf(o.id)} named={desk.owners.length > 1} made={made} onStart={start} />)}
                <ListAdder owners={desk.owners} onAdded={setMade} />
              </section>
              <div className="bkStack"><Goals desk={desk} /><Activity desk={desk} hueOf={hueOf} limit={12} /></div>
            </div>
          </>
        )}
      </div>
    </>
  )
}
