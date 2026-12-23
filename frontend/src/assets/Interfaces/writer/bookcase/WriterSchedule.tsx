import { useEffect, useState } from 'react'
import type { LibraryEntry, Pledge, PledgePer, PledgeTime } from '../../../../api/scheduleApi'
import { clock } from '../../../../lib/schedule/dates'
import { learnt } from '../../../../lib/schedule/expected'
import { projectWeekly, weeklyPledge } from '../../../../lib/schedule/pledge'
import { LIBRARY_TABS, copyIntoPlan, renameEntry, usedIn } from '../../../../schedule/global/libraryEdits'
import { requestTimeline } from '../../../../schedule/global/openRequest'
import { useScheduleData, type ScheduleData } from '../../../../schedule/global/useScheduleData'
import { DAYS, DAYS_LONG, KIND, duration, kindIcon } from '../../../../schedule/global/words'
import { CloseIcon, CopyIcon, GanttIcon, PencilIcon, PlusIcon, TrashIcon } from '../../../icons'

// The writer's pledge and library, in the Writer's settings (docs/requirements/schedule-v1.md, The pledge and The library; roadmap GS9). They are
// kept beside the account, not in a project; the Schedule's tile reads them again when they are saved here.

type ProjectRef = { id: string; title: string }
const PER: Array<[PledgePer, string]> = [['day', 'a day'], ['week', 'a week'], ['month', 'a month']]
const MAX: Record<PledgePer, number> = { day: 24, week: 168, month: 744 }
const hours = (n: number) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1))
const minutesOf = (v: string, end = false) => {
  const [h, m] = v.split(':').map(Number)
  const at = (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
  return end && at === 0 ? 1440 : at
}
// A stretch kept in order, as the backend keeps it (an end before its start is a quarter of an hour after it).
const inOrder = (start: number, end: number) => ({ start: Math.min(start, 1425), end: end > start ? end : Math.min(1440, start + 15) })
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

function PledgeCard({ data, projects }: { data: ScheduleData; projects: ProjectRef[] }) {
  const pledge = data.writer!.pledge
  const set = (change: (p: Pledge) => Pledge) => data.setPledge(change)
  const setTime = (k: number, change: (t: PledgeTime) => PledgeTime) => set(p => ({ ...p, times: p.times.map((t, j) => (j === k ? change(t) : t)) }))
  const amount = (v: string) => Math.max(0, Math.min(MAX[pledge.per], Number(v) || 0))
  const [lo, hi] = weeklyPledge(pledge)
  const total = projects.reduce((n, p) => n + (pledge.shares[p.id] ?? 0), 0)
  const evenly = () => {
    const n = projects.length, each = Math.floor(100 / Math.max(1, n))
    set(p => ({ ...p, shares: Object.fromEntries(projects.map((q, k) => [q.id, each + (k < 100 - each * n ? 1 : 0)])) }))
  }
  return (
    <section className="bkCard" aria-label="Your pledge">
      <h3 className="bkLab">Your pledge</h3>
      <span className="bkSoft">The time you mean to write, as a range, shared out among your projects. The Schedule&rsquo;s meter counts the week against it, and a free deadline is laid on it.</span>
      <div className="bkRow bkRow--wrap">
        <input className="bkNarrow" type="number" min={0} max={MAX[pledge.per]} step={0.5} aria-label="Hours, at least" value={pledge.low} onChange={e => { const v = amount(e.target.value); set(p => ({ ...p, low: v, high: Math.max(p.high, v) })) }} />
        <span>to</span>
        <input className="bkNarrow" type="number" min={0} max={MAX[pledge.per]} step={0.5} aria-label="Hours, at most" value={pledge.high} onChange={e => { const v = amount(e.target.value); set(p => ({ ...p, high: v, low: Math.min(p.low, v) })) }} />
        <span>hours</span>
        <select className="bkWhenIn" aria-label="Hours per" value={pledge.per} onChange={e => { const per = e.target.value as PledgePer; set(p => ({ ...p, per, low: Math.min(p.low, MAX[per]), high: Math.min(p.high, MAX[per]) })) }}>
          {PER.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      {pledge.per !== 'week' && pledge.high > 0 && <span className="bkSoft bkNum">That is {hours(lo)} to {hours(hi)} hours a week.</span>}

      <div className="bkField" role="group" aria-label="Pledged times"><span>Pledged times</span>
        <span className="bkSoft">The grid brings these times forward and sets the rest back.</span>
        {pledge.times.map((t, k) => (
          <div key={k} className="bkRow bkRow--wrap">
            <div className="bkSeg bkSeg--days" role="group" aria-label={`The days of pledged time ${k + 1}`}>
              {DAYS.map((d, wd) => (
                <button key={d} type="button" aria-pressed={t.days.includes(wd)} aria-label={DAYS_LONG[wd]} title={DAYS_LONG[wd]}
                  onClick={() => setTime(k, x => ({ ...x, days: x.days.includes(wd) ? x.days.filter(y => y !== wd) : [...x.days, wd].sort((a, b) => a - b) }))}>{d.slice(0, 2)}</button>
              ))}
            </div>
            <input className="bkWhenIn" type="time" step={900} aria-label={`From, pledged time ${k + 1}`} value={clock(t.time.start)} onChange={e => setTime(k, x => ({ ...x, time: inOrder(minutesOf(e.target.value), x.time.end) }))} />
            <span>to</span>
            <input className="bkWhenIn" type="time" step={900} aria-label={`Until, pledged time ${k + 1}`} value={clock(t.time.end % 1440)} onChange={e => setTime(k, x => ({ ...x, time: inOrder(x.time.start, minutesOf(e.target.value, true)) }))} />
            <button type="button" className="bkIcon" aria-label={`Take pledged time ${k + 1} out`} title="Take this time out" onClick={() => set(p => ({ ...p, times: p.times.filter((_, j) => j !== k) }))}><TrashIcon size={14} /></button>
          </div>
        ))}
        <div><button type="button" className="bkBtn" disabled={pledge.times.length >= 30} onClick={() => set(p => ({ ...p, times: [...p.times, { days: [0, 1, 2, 3, 4], time: { start: 540, end: 660 } }] }))}><PlusIcon size={14} /> A pledged time</button></div>
      </div>

      {projects.length > 0 && (
        <div className="bkField" role="group" aria-label="Each project's share"><span>Each project&rsquo;s share</span>
          {projects.map(p => {
            const [a, b] = projectWeekly(pledge, p.id)
            return (
              <div key={p.id} className="bkRow">
                <span className="bkGrow bkClip" title={p.title}>{p.title}</span>
                <input className="bkNarrow" type="number" min={0} max={100} step={5} aria-label={`${p.title}'s share, in percent`} value={pledge.shares[p.id] ?? 0}
                  onChange={e => { const v = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))); set(q => ({ ...q, shares: { ...q.shares, [p.id]: v } })) }} />
                <span>%</span>
                <span className="bkSoft bkNum bkKeep">{pledge.high > 0 ? `${hours(a)}\u2013${hours(b)} h a week` : ''}</span>
              </div>
            )
          })}
          <div className="bkRow bkRow--wrap">
            <span className="bkGrow bkNum">{total === 100 ? 'All of it is shared.' : total < 100 ? `${total}% is shared; the rest is not counted for a project.` : `${total}% is shared: more than all of it.`}</span>
            <button type="button" className="bkBtn" onClick={evenly}>Share it evenly</button>
          </div>
        </div>
      )}
    </section>
  )
}

function LibraryRow({ entry, projects, start, onRename, onRemove, onCopy }: {
  entry: LibraryEntry
  projects: ProjectRef[]
  start: string | null
  onRename: (title: string) => void
  onRemove: () => void
  onCopy: (projectId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(entry.title)
  const [to, setTo] = useState(start ?? projects[0]?.id ?? '')
  const [sure, setSure] = useState(false)
  useEffect(() => setName(entry.title), [entry.title])
  const close = () => { setOpen(false); setSure(false); setName(entry.title) }
  const rename = () => { if (name.trim() && name.trim() !== entry.title) onRename(name.trim()) }
  const minutes = learnt(entry) ?? entry.item?.estimateMinutes ?? null
  const tpl = entry.phase
  const says = [
    KIND[entry.kind],
    tpl && `${tpl.phase.milestones.length} ${tpl.phase.milestones.length === 1 ? 'milestone' : 'milestones'}, ${tpl.items.length} ${tpl.items.length === 1 ? 'item' : 'items'}`,
    entry.item && entry.item.steps.length > 0 && `${entry.item.steps.length} ${entry.item.steps.length === 1 ? 'step' : 'steps'}`,
    minutes && `about ${duration(minutes)}${learnt(entry) ? ', learnt' : ''}`,
    entry.usedIn.length > 0 && `in ${entry.usedIn.length} ${entry.usedIn.length === 1 ? 'project' : 'projects'}`,
  ].filter(Boolean).join(' \u00b7 ')
  return (
    <div className="bkDetails" onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); close() } }}>
      <div className="bkRow">{kindIcon(entry.kind, 14)}<b className="bkGrow bkClip" title={entry.title}>{entry.title}</b>
        <button type="button" className="bkIcon" aria-label={open ? `Close ${entry.title}` : `Change or copy ${entry.title}`} title={open ? 'Close' : 'Change or copy'} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>{open ? <CloseIcon size={14} /> : <PencilIcon size={14} />}</button>
      </div>
      <span className="bkSoft">{says}</span>
      {open && (
        <>
          <label className="bkField"><span>Name</span><input value={name} maxLength={300} autoFocus onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') rename() }} /></label>
          {projects.length > 0 && (
            <label className="bkField"><span>Copy it into</span>
              <span className="bkRow"><select value={to} onChange={e => setTo(e.target.value)}>{projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
                <button type="button" className="bkIcon" aria-label={`Copy ${entry.title} into this project's plan`} title="Copy it into this project's plan" disabled={!to} onClick={() => onCopy(to)}><CopyIcon size={16} /></button></span>
            </label>
          )}
          <div><button type="button" className="bkBtn" onClick={() => (sure ? onRemove() : setSure(true))}><TrashIcon size={14} /> {sure ? 'Take it out of the library' : 'Take it out'}</button></div>
          {sure && <span className="bkSoft">What was copied from it stays as it is.</span>}
        </>
      )}
    </div>
  )
}

const EMPTY: Record<string, string> = {
  lists: 'None yet. Open a process or a checklist on the Schedule and keep it here with the library button at its top.',
  routines: 'None yet. Open a routine or an exercise on the Schedule and keep it here with the library button at its top.',
  tasks: 'None yet. A task that will be done some day is kept here when it is made, or with the library button at its top.',
  phases: 'None yet. Open a phase on the timeline and keep it here, with its milestones and items, with the library button at its foot.',
}

function LibraryCard({ data, projects, start }: { data: ScheduleData; projects: ProjectRef[]; start: string | null }) {
  const [tab, setTab] = useState(LIBRARY_TABS[0].id)
  const [said, setSaid] = useState<{ text: string; plan: boolean } | null>(null)
  const library = data.writer!.library
  const t = LIBRARY_TABS.find(x => x.id === tab)!
  const shown = library.filter(e => t.kinds.includes(e.kind))
  const copy = (entry: LibraryEntry, projectId: string) => {
    const title = projects.find(p => p.id === projectId)?.title ?? 'the project'
    const plan = data.plans[projectId]
    const made = plan ? copyIntoPlan(plan, entry, localToday()) : null
    if (!made) { setSaid({ text: `${entry.title} could not be copied: ${plan ? 'it holds nothing to copy' : 'the plan has not been read yet'}.`, plan: false }); return }
    data.setPlan(projectId, () => made.plan)
    data.setLibrary(l => usedIn(l, entry.id, projectId))
    setSaid({ text: 'phaseId' in made.made ? `${entry.title} is in ${title}'s plan as ${made.made.phaseId}, after its last phase.` : `${entry.title} is in ${title}'s plan, not yet in a phase.`, plan: true })
  }
  return (
    <section className="bkCard" aria-label="Your library">
      <h3 className="bkLab">Your library</h3>
      <span className="bkSoft">Templates to copy into a project&rsquo;s plan. When one changes, what is under way stays as it is and what comes next follows it. A whole plan is kept as a project template, with its plan ticked.</span>
      <div className="bkSeg bkSeg--wrap" role="group" aria-label="What the library holds">
        {LIBRARY_TABS.map(x => {
          const n = library.filter(e => x.kinds.includes(e.kind)).length
          return <button key={x.id} type="button" aria-pressed={tab === x.id} title={x.says} onClick={() => setTab(x.id)}>{x.label} <span className="bkNum">{n}</span></button>
        })}
      </div>
      {shown.map(e => (
        <LibraryRow key={e.id} entry={e} projects={projects} start={start}
          onRename={title => data.setLibrary(l => renameEntry(l, e.id, title))}
          onRemove={() => data.setLibrary(l => l.filter(x => x.id !== e.id))}
          onCopy={projectId => copy(e, projectId)} />
      ))}
      {!shown.length && <p className="bkSoft">{EMPTY[tab]}</p>}
      {said && (
        <div className="bkRow bkRow--wrap" role="status"><span className="bkGrow">{said.text}</span>
          {said.plan && <button type="button" className="bkBtn" onClick={requestTimeline}><GanttIcon size={14} /> Show the plan</button>}</div>
      )}
    </section>
  )
}

/** The pledge and the library, read and saved here (the Schedule's tile follows). */
export default function WriterSchedule({ projects, open }: { projects: ProjectRef[]; open: string | null }) {
  const data = useScheduleData(projects, 0, true)
  if (!data.writer) return data.status === 'error' ? <p className="bkCard" role="alert">Your pledge and library could not be read.</p> : <p className="bkCard bkSoft">Reading your pledge and library&hellip;</p>
  return (
    <>
      {data.status === 'error' && <p className="bkCard" role="alert">A change to your pledge or library could not be saved.</p>}
      <PledgeCard data={data} projects={projects} />
      <LibraryCard data={data} projects={projects} start={open} />
    </>
  )
}
