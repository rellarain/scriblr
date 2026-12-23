import { useState, type CSSProperties } from 'react'
import { emptyItem, emptyRepeat, type Item, type ItemKind, type LibraryEntry, type Repeat, type SchedulePlan } from '../../api/scheduleApi'
import { clock, daysBetween, weekdayOf } from '../../lib/schedule/dates'
import { ChevronLeftIcon, CloseIcon, PlusIcon } from '../../assets/icons'
import { OWN, type Board, type ProjectRef } from './board'
import { freshId } from './edits'
import { roleOf } from './rolePlans'
import { DAYS, DAYS_LONG, KIND, KIND_SAYS, dayName, kindIcon } from './words'

export interface CreatorAt { day: string; from: number; to: number; any?: boolean }

interface Props {
  at: CreatorAt
  style: CSSProperties
  projects: ProjectRef[]
  plans: Record<string, SchedulePlan>
  library: LibraryEntry[]
  board: Board
  /** Where a new item belongs at first: the open project, else the first. */
  home: string
  /** The writer's own items can be chosen (not where only roles are shown). */
  own?: boolean
  onMake: (target: string, item: Item, keep: LibraryEntry | null) => void
  onClose: () => void
}

type RepeatChoice = 'regular' | 'irregular' | 'spontaneous' | 'eventual'
type RegularMode = 'week' | 'month' | 'nth' | 'last'
type EndsChoice = 'never' | 'date' | 'times' | 'phase'

const KINDS: Array<ItemKind | 'phase' | 'milestone'> = ['task', 'routine', 'exercise', 'process', 'checklist', 'phase', 'milestone']
const REPEATS: Array<[RepeatChoice, string, string]> = [
  ['regular', 'Regular', 'On set days of the week or the month.'],
  ['irregular', 'Irregular', 'Every so many days or weeks.'],
  ['spontaneous', 'Spontaneous', 'Once, and not kept.'],
  ['eventual', 'Eventual', 'Once, and kept as a template to use again from here.'],
]
const NTH = ['first', 'second', 'third', 'fourth', 'last']
const PLACEHOLDER: Partial<Record<ItemKind, string>> = { routine: 'Plot sprints', process: 'Plot check', checklist: 'Launch checklist', exercise: 'Warm-up prompt', task: 'Name the lieutenant' }
const toMinutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5))

// The creator (docs/requirements/schedule-v1.md, Making things): opened by dragging across time, or the + in the tile's head. The kind first, then
// its form: a template from the library, its title and time, how it repeats, and where it belongs (a project and its phase, or a lane with no
// phase; or the writer's own).
export default function Creator({ at, style, projects, plans, library, board, home, own = true, onMake, onClose }: Props) {
  const [kind, setKind] = useState<ItemKind | null>(null)
  const [tpl, setTpl] = useState('')
  const [title, setTitle] = useState('')
  const [day, setDay] = useState(at.day)
  const [from, setFrom] = useState(clock(at.from))
  const [to, setTo] = useState(clock(at.to))
  const [any, setAny] = useState(!!at.any)
  const [rep, setRep] = useState<RepeatChoice>('spontaneous')
  const [mode, setMode] = useState<RegularMode>('week')
  const [days, setDays] = useState<number[]>([weekdayOf(at.day)])
  const [monthDay, setMonthDay] = useState(Number(at.day.slice(8, 10)))
  const [nth, setNth] = useState({ n: Math.min(5, Math.ceil(Number(at.day.slice(8, 10)) / 7)), weekday: weekdayOf(at.day) })
  const [every, setEvery] = useState(3)
  const [unit, setUnit] = useState<'day' | 'week'>('day')
  const [countFrom, setCountFrom] = useState<'done' | 'start'>('done')
  const [ends, setEnds] = useState<EndsChoice>('never')
  const [endOn, setEndOn] = useState('')
  const [times, setTimes] = useState(10)
  const [prompt, setPrompt] = useState('')
  const [minutes, setMinutes] = useState(10)
  const [steps, setSteps] = useState('')
  const [owner, setOwner] = useState(home)
  const running = (projectId: string) => board.phases.find(p => p.projectId === projectId && !p.phase.done && at.day >= p.span.start && at.day <= p.span.end)?.phase.id ?? null
  const [phaseId, setPhaseId] = useState<string | null>(running(home))
  const [laneId, setLaneId] = useState('ongoing')
  const [est, setEst] = useState('')

  const pick = (k: ItemKind) => {
    setKind(k)
    setRep(k === 'routine' || k === 'exercise' ? 'regular' : 'spontaneous')
  }
  const templates = !kind ? [] : library.filter(e => (kind === 'task' ? e.kind === 'task' : e.kind === kind) && e.item)
  const applyTemplate = (e: LibraryEntry | null) => {
    if (!e?.item) { setTpl(''); setTitle(''); return }
    const src = e.item
    setTpl(e.id)
    setTitle(e.title)
    if (src.repeat) {
      setRep(src.repeat.type)
      if (src.repeat.days.length) { setMode('week'); setDays(src.repeat.days) }
      if (src.repeat.type === 'irregular') { setEvery(src.repeat.every); setUnit(src.repeat.unit); setCountFrom(src.repeat.countFrom) }
    }
    if (src.steps.length) setSteps(src.steps.map(s => s.text).join('\n'))
    if (src.time && !any) { setFrom(clock(src.time.start)); setTo(clock(src.time.end)) }
    if (src.exercise) { setPrompt(src.exercise.prompt); setMinutes(src.exercise.minutes) }
    if (src.estimateMinutes) setEst(String(src.estimateMinutes))
  }
  const plan = owner === OWN ? null : plans[owner]
  const phases = plan ? plan.phases.filter(p => !p.done) : []
  const lanes = plan ? plan.lanes.filter(l => l.separate) : []
  const runsThen = (id: string) => { const span = board.spanOf(owner, id); return !!span && at.day >= span.start && at.day <= span.end }

  const make = () => {
    if (!kind) return
    const label = title.trim() || `Untitled ${KIND[kind].toLowerCase()}`
    const a = toMinutes(from || '09:00'), b = Math.max(a + 15, toMinutes(to || '10:00'))
    let repeat: Repeat = emptyRepeat(rep)
    if (rep === 'regular') {
      repeat = { ...repeat, days: mode === 'week' ? [...days].sort() : [], monthDay: mode === 'month' ? monthDay : null, nth: mode === 'nth' ? nth : null, lastDay: mode === 'last', start: day }
    } else if (rep === 'irregular') repeat = { ...repeat, every, unit, countFrom, start: day }
    if (rep === 'regular' || rep === 'irregular') {
      repeat.ends = ends === 'date' && endOn ? { on: endOn, times: null, withPhase: false } : ends === 'times' ? { on: null, times, withPhase: false } : ends === 'phase' ? { on: null, times: null, withPhase: true } : null
    }
    const repeating = rep === 'regular' || rep === 'irregular'
    const item: Item = {
      ...emptyItem(freshId(kind), kind, label),
      phaseId: owner === OWN || roleOf(owner) ? null : phaseId, laneId: roleOf(owner) ?? (owner === OWN || phaseId ? null : laneId), time: any ? null : { start: a, end: b },
      date: repeating && kind !== 'process' && kind !== 'checklist' ? null : day, repeat, estimateMinutes: Number(est) > 0 ? Number(est) : null, templateId: tpl || null,
      addedOn: board.today,
      exercise: kind === 'exercise' ? { prompt: prompt.trim() || `Write for ${minutes} minutes without stopping`, minutes } : null,
      steps: (kind === 'process' || kind === 'checklist' || kind === 'routine'
        ? steps.split('\n').map(s => s.trim()).filter(Boolean) : []).map((text, k) => ({
        id: `s${k + 1}`, text, done: false, doneOn: null, date: (kind === 'process' || kind === 'checklist') && k === 0 ? day : null, time: (kind === 'process' || kind === 'checklist') && k === 0 && !any ? { start: a, end: b } : null, estimateMinutes: null,
      })),
    }
    if (phaseId && owner !== OWN) {
      const span = board.spanOf(owner, phaseId)
      if (span) {
        const f = Math.max(0, Math.min(0.9, daysBetween(span.start, day) / Math.max(1, span.len)))
        item.at = repeating ? [f, 1] : [f, Math.min(1, f + 0.15)]
      }
    }
    if ((kind === 'process' || kind === 'checklist') && item.steps.length === 0) item.steps = [{ id: 's1', text: 'First task', done: false, doneOn: null, date: day, time: null, estimateMinutes: null }]
    const keep: LibraryEntry | null = rep === 'eventual' && !library.some(e => e.kind === 'task' && e.title.trim().toLowerCase() === label.toLowerCase())
      ? { id: freshId('lib'), kind: 'task', title: label, item: { ...item, phaseId: null, laneId: null, date: null, done: null }, phase: null, durations: [], timesDone: 0, usedIn: owner === OWN ? [] : [owner] }
      : null
    onMake(owner, item, keep)
  }

  const head = kind ? `New ${KIND[kind].toLowerCase()}` : 'Make something'
  const when = `${dayName(at.day, true)}${at.any ? ', any time' : `, ${clock(at.from)} – ${clock(at.to)}`}`
  return (
    <section className="sgFloat sgCreator" style={style} aria-label={head}>
      <div className="sgFHead">
        {kind && <button type="button" className="sgIb" aria-label="Back to the kinds" title="Back to the kinds" onClick={() => setKind(null)}><ChevronLeftIcon size={16} /></button>}
        {kind ? kindIcon(kind, 16) : <PlusIcon size={16} />}<h3 className="sgGrow">{head}</h3>
        <button type="button" className="sgIb" aria-label="Close" title="Close" onClick={onClose}><CloseIcon size={16} /></button>
      </div>
      <div className="sgFBody">
        {!kind && <>
          <p className="sgHint">What is it, for {when}?</p>
          <div className="sgKinds">
            {KINDS.map(k => (
              <button key={k} type="button" className="sgKind" disabled={k === 'phase' || k === 'milestone'} onClick={() => pick(k as ItemKind)}>
                <b>{kindIcon(k, 14)}{KIND[k]}</b><span className="sgHint">{KIND_SAYS[k]}</span>
              </button>
            ))}
          </div>
        </>}
        {kind && <>
          <div className="sgFld"><span>Start from</span>
            <div className="sgWrap">
              <button type="button" className="sgBtn" aria-pressed={!tpl} onClick={() => applyTemplate(null)}>New</button>
              {templates.map(e => <button key={e.id} type="button" className="sgBtn" aria-pressed={tpl === e.id} title="A template from your library" onClick={() => applyTemplate(e)}>{e.title}</button>)}
            </div>
          </div>
          <label className="sgFld"><span>Title</span><input value={title} placeholder={PLACEHOLDER[kind] ?? ''} onChange={e => setTitle(e.target.value)} autoFocus /></label>
          <div className="sgRow">
            <label className="sgFld"><span>Day</span><input type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} /></label>
            <label className="sgFld"><span>From</span><input type="time" value={from} disabled={any} onChange={e => setFrom(e.target.value)} /></label>
            <label className="sgFld"><span>To</span><input type="time" value={to} disabled={any} onChange={e => setTo(e.target.value)} /></label>
          </div>
          <label className="sgCk"><input type="checkbox" checked={any} onChange={() => setAny(!any)} /><span>Any time that day, in its anytime area</span></label>
          <div className="sgFld"><span>Repeats</span>
            <div className="sgSeg" role="group" aria-label="Repeats">
              {REPEATS.map(([k, t, says]) => <button key={k} type="button" aria-pressed={rep === k} title={says} onClick={() => setRep(k)}>{t}</button>)}
            </div>
            <span className="sgHint">{REPEATS.find(r => r[0] === rep)?.[2]}</span>
          </div>
          {rep === 'regular' && <>
            <select value={mode} onChange={e => setMode(e.target.value as RegularMode)} aria-label="On which days">
              <option value="week">Days of the week</option><option value="month">A day of the month</option><option value="nth">A weekday of the month</option><option value="last">The last day of the month</option>
            </select>
            {mode === 'week' && <div className="sgDays">{DAYS.map((d, k) => <button key={d} type="button" aria-pressed={days.includes(k)} aria-label={DAYS_LONG[k]} title={DAYS_LONG[k]} onClick={() => setDays(days.includes(k) ? days.filter(x => x !== k) : [...days, k])}>{d.slice(0, 1)}</button>)}</div>}
            {mode === 'month' && <label className="sgRow">On day <input type="number" min={1} max={31} className="sgShort" value={monthDay} onChange={e => setMonthDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))} /> of each month</label>}
            {mode === 'nth' && (
              <div className="sgRow">The
                <select value={nth.n} onChange={e => setNth({ ...nth, n: Number(e.target.value) })} aria-label="Which one">{NTH.map((t, k) => <option key={t} value={k + 1}>{t}</option>)}</select>
                <select value={nth.weekday} onChange={e => setNth({ ...nth, weekday: Number(e.target.value) })} aria-label="Weekday">{DAYS_LONG.map((t, k) => <option key={t} value={k}>{t}</option>)}</select>
                of each month
              </div>
            )}
            {mode === 'last' && <span className="sgHint">On the last day of each month.</span>}
          </>}
          {rep === 'irregular' && (
            <div className="sgWrap">Every <input type="number" min={1} className="sgShort" value={every} onChange={e => setEvery(Math.max(1, Number(e.target.value) || 1))} aria-label="Every how many" />
              <select value={unit} onChange={e => setUnit(e.target.value as 'day' | 'week')} aria-label="Days or weeks"><option value="day">days</option><option value="week">weeks</option></select>
              counted from
              <select value={countFrom} onChange={e => setCountFrom(e.target.value as 'done' | 'start')} aria-label="Counted from"><option value="done">when it was last done</option><option value="start">its first day</option></select>
            </div>
          )}
          {(rep === 'regular' || rep === 'irregular') && (
            <div className="sgWrap"><span>Ends</span>
              <select value={ends} onChange={e => setEnds(e.target.value as EndsChoice)} aria-label="Ends">
                <option value="never">never</option><option value="date">on a date</option><option value="times">after a number of times</option><option value="phase">when its phase ends</option>
              </select>
              {ends === 'date' && <input type="date" value={endOn} onChange={e => setEndOn(e.target.value)} aria-label="The last day" />}
              {ends === 'times' && <><input type="number" min={1} className="sgShort" value={times} onChange={e => setTimes(Math.max(1, Number(e.target.value) || 1))} aria-label="How many times" /><span>times</span></>}
            </div>
          )}
          {kind === 'exercise' && <div className="sgRow sgRow--top">
            <label className="sgFld sgGrow"><span>Prompt</span><textarea className="sgSerif" rows={2} value={prompt} onChange={e => setPrompt(e.target.value)} /></label>
            <label className="sgFld"><span>Minutes</span><input type="number" min={1} className="sgShort" value={minutes} onChange={e => setMinutes(Math.max(1, Number(e.target.value) || 1))} /></label>
          </div>}
          {(kind === 'process' || kind === 'checklist' || kind === 'routine') && <>
            <label className="sgFld"><span>Its tasks, one a line</span><textarea rows={4} value={steps} onChange={e => setSteps(e.target.value)} /></label>
            {kind !== 'routine' && <>
              <div className="sgSeg" role="group" aria-label="How its tasks are done">
                <button type="button" aria-pressed={kind === 'process'} title="In order: a process" onClick={() => setKind('process')}>In order</button>
                <button type="button" aria-pressed={kind === 'checklist'} title="Together, in any order: a checklist" onClick={() => setKind('checklist')}>Together</button>
              </div>
              <span className="sgHint">{kind === 'checklist' ? 'A checklist: its tasks are done together, in any order.' : 'A process: its tasks are done in order, each after the last.'}</span>
            </>}
          </>}
          <div className="sgFld"><span>Belongs to</span>
            <div className="sgWrap">
              {projects.map(p => <button key={p.id} type="button" className="sgBtn" aria-pressed={owner === p.id} onClick={() => { setOwner(p.id); setPhaseId(running(p.id)) }}>{p.title}</button>)}
              {own && <button type="button" className="sgBtn" aria-pressed={owner === OWN} onClick={() => { setOwner(OWN); setPhaseId(null) }}>Yours, every project</button>}
            </div>
          </div>
          {owner !== OWN && !roleOf(owner) && <div className="sgFld"><span>Phase</span>
            <div className="sgWrap">
              {phases.map(p => <button key={p.id} type="button" className="sgBtn" aria-pressed={phaseId === p.id} title={runsThen(p.id) ? 'Running on that day' : 'Not running on that day'} onClick={() => setPhaseId(p.id)}>{p.id} {p.title}</button>)}
              <button type="button" className="sgBtn" aria-pressed={!phaseId} title="Not in a phase: in a lane of its own" onClick={() => setPhaseId(null)}>No phase</button>
            </div>
            <span className="sgHint">{phaseId ? (runsThen(phaseId) ? `${phaseId} is the phase running on that day.` : `${phaseId} is not running on that day: it will wait for it.`) : 'Not in a phase: it goes in a lane of its own, the whole time.'}</span>
          </div>}
          {owner !== OWN && !roleOf(owner) && !phaseId && <div className="sgFld"><span>Lane</span>
            <div className="sgWrap">
              {lanes.some(l => l.id === 'ongoing') ? null : <button type="button" className="sgBtn" aria-pressed={laneId === 'ongoing'} onClick={() => setLaneId('ongoing')}>Ongoing</button>}
              {lanes.map(l => <button key={l.id} type="button" className="sgBtn" aria-pressed={laneId === l.id} onClick={() => setLaneId(l.id)}>{l.title}</button>)}
            </div>
          </div>}
          <label className="sgFld"><span>Expected time, minutes</span><input type="number" min={0} className="sgMid" value={est} placeholder="Learnt if left empty" onChange={e => setEst(e.target.value)} /></label>
        </>}
      </div>
      {kind && (
        <div className="sgFFoot"><span className="sgGrow" />
          <button type="button" className="sgBtn" onClick={onClose}>Cancel</button>
          <button type="button" className="sgBtn sgBtn--main" onClick={make}>{rep === 'eventual' ? 'Make it and keep it' : 'Make it'}</button>
        </div>
      )}
    </section>
  )
}
