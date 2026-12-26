import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Item, LibraryEntry } from '../../api/scheduleApi'
import { addDays, clock, weekStartOf, type WeekStart } from '../../lib/schedule/dates'
import { nowAndNext } from '../../lib/schedule/day'
import { meter as meterOf } from '../../lib/schedule/pledge'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, ClipboardIcon, CloseIcon, ExpandIcon, GanttIcon, GearIcon, HelpIcon, MoonIcon, PlusIcon, SunriseIcon } from '../../assets/icons'
import { getFacetActivity } from '../../assets/Interfaces/writer/schedule/scheduleApi'
import { mergeDaily, type FacetTotals } from '../../lib/schedule/tracking'
import { useStoredState } from '../../assets/Interfaces/writer/storage'
import { fillColorCss } from '../../theme/bookColors'
import { OWN, buildBoard, minutesOf, type BoardEntry, type ProjectRef } from './board'
import BannerTimeline from './BannerTimeline'
import Creator, { type CreatorAt } from './Creator'
import DayGrid from './DayGrid'
import { addItem, markTime, setDone, tickStep, tickTimeStep } from './edits'
import FocusTimeline from './FocusTimeline'
import ItemFloat from './ItemFloat'
import Meter from './Meter'
import MonthGrid from './MonthGrid'
import Rituals, { type Ritual } from './Rituals'
import { itemEntry } from './libraryEdits'
import { loadFacts, type ProjectFacts } from './projectFacts'
import { SCHEDULE_MARK, SCHEDULE_OPEN, SCHEDULE_TIMELINE, takeOpen, type MarkRequest } from './openRequest'
import { roleOf } from './rolePlans'
import type { ExtraPlans } from './useEverySchedule'
import { useScheduleData, type ScheduleData } from './useScheduleData'
import { DAYS_LONG, MONTHS_LONG, dayName, duration, weekLabel } from './words'
import './schedule.scss'

type View = 'day' | 'week' | 'month'
type Focus = 'schedule' | 'timeline'

interface Props {
  projects: ProjectRef[]
  /** The project open beside it: the Schedule is then that project's, in a tall tile. */
  open?: string | null
  /** The day and the time now (tests set them; else the clock). */
  today?: string
  now?: number
  onHide?: () => void
  /** Opens the pledge in Writer settings. */
  onPledge?: () => void
  /** A timed exercise started: the project its note goes to, the item, and where to mark it done (its project, or the writer's own, and its day). */
  onExercise?: (projectId: string, item: Item, mark: { projectId: string; due: string }) => void
  /** The account's roles other than writing, each a project of its own (the User UI; roadmap GS10). */
  extra?: ExtraPlans
  /** What the head says the Schedule holds, when it is not every project. */
  label?: string
  /** More of the Schedule's settings, under its own (the desk: the writer's pledge and library, in the User UI). */
  settings?: ReactNode
}

const pad = (n: number) => String(n).padStart(2, '0')
function clockNow(): { today: string; now: number } {
  const d = new Date()
  return { today: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, now: d.getHours() * 60 + d.getMinutes() }
}
const HOURS = [300, 360, 420, 480]
const UNTIL = [1200, 1260, 1320, 1380, 1440]
const DEFAULT_START: WeekStart = { kind: 'weekday', weekday: 0 }
const startValue = (w: WeekStart) => (w.kind === 'weekday' ? `w${w.weekday}` : w.kind === 'today' ? 'today' : `ago${w.days}`)
const startOf = (v: string): WeekStart => (v === 'today' ? { kind: 'today' } : v.startsWith('ago') ? { kind: 'ago', days: Number(v.slice(3)) } : { kind: 'weekday', weekday: Number(v.slice(1)) })

// The global Schedule's tile (docs/requirements/schedule-v1.md, Schedule and timeline together; roadmap GS6). The schedule (a day, a week or a
// month) and the timeline are both always here, one in focus; the other is a narrow banner that scrolls and, clicked, comes into focus. In a wide
// tile the banner stands down the left, in a tall one across the top; the pledge meter stands between them.
export default function ScheduleTile({ projects, open = null, today: fixedToday, now: fixedNow, onHide, onPledge, onExercise, extra, label, settings }: Props) {
  const scope = useMemo(() => (open ? projects.filter(p => p.id === open) : projects), [projects, open])
  const loaded = useScheduleData(scope, 0, true)
  const [toast, setToast] = useState<string | null>(null)
  // The roles' plans beside the projects': a change to one goes to its role (refused in words where its time is not changed here).
  const all = useMemo(() => (extra ? [...scope, ...extra.refs] : scope), [scope, extra])
  const data = useMemo<ScheduleData>(() => (!extra ? loaded : {
    ...loaded,
    plans: { ...loaded.plans, ...extra.plans },
    setPlan: (id, change) => {
      if (!roleOf(id) && !(id in extra.plans)) { loaded.setPlan(id, change); return }
      const why = extra.setPlan(id, change)
      if (why) setToast(why)
    },
  }), [loaded, extra])
  const [clockAt, setClockAt] = useState(clockNow)
  useEffect(() => { const t = setInterval(() => setClockAt(clockNow()), 60_000); return () => clearInterval(t) }, [])
  const today = fixedToday ?? clockAt.today
  const now = fixedNow ?? clockAt.now
  const [focus, setFocus] = useState<Focus>('schedule')
  const [view, setView] = useStoredState<View>('scriblr.schedule.view', 'week')
  const [weekStart, setWeekStart] = useStoredState<WeekStart>('scriblr.schedule.weekStart', DEFAULT_START)
  const [hours, setHours] = useStoredState<{ from: number; to: number }>('scriblr.schedule.hours', { from: 360, to: 1320 })
  const [anyArea, setAnyArea] = useStoredState<boolean>('scriblr.schedule.anyArea', true)
  const [anchor, setAnchor] = useState(today)
  const [creator, setCreator] = useState<{ at: CreatorAt; style: CSSProperties } | null>(null)
  const [opened, setOpened] = useState<{ key: string; day: string } | null>(null)
  const [float, setFloat] = useState<'settings' | 'help' | null>(null)
  const [ritual, setRitual] = useState<Ritual | null>(null)
  const [remind, setRemind] = useStoredState<number>('scriblr.schedule.remind', 10)
  const [reviewed, setReviewed] = useStoredState<string>('scriblr.schedule.reviewedWeek', '')
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t) }, [toast])

  // An item asked to be opened from elsewhere (the top bar's reminder): its day, in focus, opened.
  useEffect(() => {
    const go = () => {
      const r = takeOpen()
      if (!r) return
      setFocus('schedule'); setAnchor(r.day); setCreator(null); setFloat(null); setRitual(null)
      setOpened({ key: r.key, day: r.day })
    }
    go()
    // Project settings asks for the plan: the timeline comes into focus.
    const plan = () => { setFocus('timeline'); setCreator(null); setFloat(null); setRitual(null); setOpened(null) }
    window.addEventListener(SCHEDULE_OPEN, go)
    window.addEventListener(SCHEDULE_TIMELINE, plan)
    return () => { window.removeEventListener(SCHEDULE_OPEN, go); window.removeEventListener(SCHEDULE_TIMELINE, plan) }
  }, [])
  const rootRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState(!!open)
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const look = () => setTall(el.clientWidth < 760 || el.clientWidth < el.clientHeight * 0.9)
    look()
    const ro = new ResizeObserver(look)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // What measured goals read: a project's facts, loaded once it has a goal or its phase or a goal is opened.
  const [facts, setFacts] = useState<Record<string, ProjectFacts | undefined>>({})
  const asked = useRef(new Set<string>())
  const needFacts = useCallback((projectId: string) => {
    if (asked.current.has(projectId) || projectId === OWN) return
    asked.current.add(projectId)
    loadFacts(projectId).then(f => setFacts(now => ({ ...now, [projectId]: f })), () => asked.current.delete(projectId))
  }, [])
  useEffect(() => { for (const [id, plan] of Object.entries(data.plans)) if (plan.items.some(i => i.kind === 'goal')) needFacts(id) }, [data.plans, needFacts])
  const goalFacts = useMemo(() => Object.fromEntries(Object.entries(facts).filter(([, f]) => f).map(([id, f]) => [id, f!.facts])), [facts])
  // Where only roles are shown (the Reader's and Learning's Schedule), the writer's own items are not.
  const writer = useMemo(() => (extra?.onlyRoles && data.writer ? { ...data.writer, own: { items: [], occurrences: [] } } : data.writer), [extra?.onlyRoles, data.writer])
  const board = useMemo(() => buildBoard({ today, projects: all, plans: data.plans, writer, facts: goalFacts }), [today, all, data.plans, writer, goalFacts])
  // The activity log's days, read once something asks for them (an opened routine's activity, Wrap up, the review).
  const [activity, setActivity] = useState<Record<string, Record<string, FacetTotals>>>({})
  const askedActivity = useRef(false)
  const needActivity = useCallback(() => {
    if (askedActivity.current) return
    askedActivity.current = true
    Promise.all(scope.map(p => getFacetActivity(p.id).then(a => [p.id, (a as { daily?: Record<string, FacetTotals> } | null)?.daily ?? {}] as const)))
      .then(rows => setActivity(Object.fromEntries(rows)), () => { askedActivity.current = false })
  }, [scope])
  const allDaily = useMemo(() => (Object.keys(activity).length ? mergeDaily(Object.values(activity)) : null), [activity])
  const first = weekStartOf(anchor, weekStart, today)
  const days = view === 'day' ? [anchor] : Array.from({ length: 7 }, (_, k) => addDays(first, k))
  const thisWeek = weekStartOf(today, weekStart, today)
  const used = useMemo(() => {
    const by: Record<string, number> = {}
    for (let d = thisWeek; d <= today; d = addDays(d, 1)) {
      for (const e of board.entriesOn(d)) if (e.status === 'done' && e.projectId !== OWN) by[e.projectId] = (by[e.projectId] ?? 0) + minutesOf(e)
    }
    return by
  }, [board, thisWeek, today])
  const pledge = data.writer?.pledge ?? null
  const meter = pledge && !extra?.onlyRoles ? meterOf(pledge, used) : null

  // The weekly review comes by itself on the day the week starts, once.
  useEffect(() => {
    if (data.status !== 'ready' || today !== thisWeek || reviewed === thisWeek) return
    setReviewed(thisWeek)
    setRitual('review')
  }, [data.status, today, thisWeek, reviewed, setReviewed])
  useEffect(() => { if (ritual === 'wrap' || ritual === 'review') needActivity() }, [ritual, needActivity])
  const step = view === 'month' ? 0 : view === 'week' ? 7 : 1
  const shift = (dir: number) => {
    if (step) { setAnchor(addDays(anchor, dir * step)); return }
    const y = Number(anchor.slice(0, 4)), m = Number(anchor.slice(5, 7)) - 1 + dir
    const d = new Date(Date.UTC(y, m, 1))
    setAnchor(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`)
  }
  const range = view === 'week' ? weekLabel(first) : view === 'day' ? `${dayName(anchor, true)} ${anchor.slice(0, 4)}` : `${MONTHS_LONG[Number(anchor.slice(5, 7)) - 1]} ${anchor.slice(0, 4)}`
  const [prevLabel, nextLabel] = view === 'week' ? ['The week before', 'The week after'] : view === 'day' ? ['The day before', 'The day after'] : ['The month before', 'The month after']

  // ---- making and changing
  const home = open ?? scope[0]?.id ?? (extra?.onlyRoles ? extra.refs.find(r => extra.makeIn(r.id))?.id : undefined) ?? OWN
  const placeFloat = (x: number, y: number): CSSProperties => {
    const box = bodyRef.current?.getBoundingClientRect()
    if (!box) return { left: 8, top: 8 }
    const w = Math.min(420, box.width - 16)
    let left = x - box.left + 18
    if (left + w > box.width - 8) left = Math.max(8, x - box.left - w - 10)
    return { left, top: 8, width: w, maxHeight: 'calc(100% - 16px)' }
  }
  // Where nothing can be made (the Office's plan, which is changed on its own pages), the creator does not open.
  const canMake = !extra || !extra.onlyRoles || extra.refs.some(r => extra.makeIn(r.id))
  const makeAt = (day: string, from: number, to: number, at: { x: number; y: number }) => { if (!canMake) return; setOpened(null); setFloat(null); setCreator({ at: { day, from, to }, style: placeFloat(at.x, at.y) }) }
  const makeNew = () => {
    const at = now < hours.to - 60 && view !== 'month' ? Math.ceil(now / 15) * 15 : 540
    setOpened(null); setFloat(null)
    setCreator({ at: { day: view === 'month' ? today : (days.includes(today) ? today : days[0]), from: at, to: at + 60 }, style: { left: 8, top: 8, width: 420, maxHeight: 'calc(100% - 16px)' } })
  }
  const made = (target: string, item: Item, keep: LibraryEntry | null) => {
    if (target === OWN) data.setOwn(o => addItem(o, item))
    else data.setPlan(target, p => addItem(p, item))
    if (keep) data.setLibrary(l => [...l, keep])
    setCreator(null)
    const phase = item.phaseId ? ` in ${item.phaseId}` : ''
    setToast(`Made ${item.title}${phase}${keep ? ', and kept it as a template' : ''}.`)
  }
  const change = (projectId: string, fn: <T extends { items: Item[]; occurrences: import('../../api/scheduleApi').Occurrence[] }>(plan: T) => T) => {
    if (projectId === OWN) data.setOwn(o => fn(o))
    else data.setPlan(projectId, p => fn(p))
  }
  const entry: BoardEntry | null = opened ? board.entriesOn(opened.day).find(e => e.key === opened.key) ?? null : null
  const onStep = (e: BoardEntry, k: number) => {
    if (e.item.kind === 'routine' && e.item.repeat && (e.item.repeat.type === 'regular' || e.item.repeat.type === 'irregular')) change(e.projectId, p => tickTimeStep(p, e.item.id, e.due, e.item.steps[k].id, today))
    else change(e.projectId, p => tickStep(p, e.item.id, k, today))
  }
  const onDone = (e: BoardEntry, done: boolean) => {
    const again = !!e.item.repeat && (e.item.repeat.type === 'regular' || e.item.repeat.type === 'irregular')
    if (again) change(e.projectId, p => markTime(p, e.item.id, e.due, done ? 'done' : null, today, done ? e.item.steps.map(s => s.id) : []))
    else change(e.projectId, p => setDone(p, e.item.id, done ? (e.day > today ? e.day : today) : null))
  }
  // A timed exercise kept: this time of it done.
  const markRef = useRef<(m: MarkRequest) => void>(() => {})
  markRef.current = (m: MarkRequest) => {
    const items = m.projectId === OWN ? data.writer?.own.items : data.plans[m.projectId]?.items
    const item = items?.find(i => i.id === m.itemId)
    if (!item) return
    const again = !!item.repeat && (item.repeat.type === 'regular' || item.repeat.type === 'irregular')
    change(m.projectId, p => (again ? markTime(p, item.id, m.due, 'done', today) : setDone(p, item.id, today)))
  }
  useEffect(() => {
    const mark = (e: Event) => markRef.current((e as CustomEvent<MarkRequest>).detail)
    window.addEventListener(SCHEDULE_MARK, mark)
    return () => window.removeEventListener(SCHEDULE_MARK, mark)
  }, [])
  const onSkip = (e: BoardEntry, skip: boolean) => change(e.projectId, p => markTime(p, e.item.id, e.due, skip ? 'skipped' : null, today))

  const todays = board.entriesOn(today).filter(e => e.status !== 'skipped')
  const nn = nowAndNext(todays, now)
  const isSched = focus === 'schedule'
  const wide = !tall
  const title = open ? scope[0]?.title ?? '' : label ?? 'Every project'

  return (
    <div ref={rootRef} className={wide ? 'sg sg--wide' : 'sg sg--tall'} onKeyDown={e => { if (e.key === 'Escape') { setCreator(null); setOpened(null); setFloat(null); setRitual(null) } }}>
      <div className="sgHead">
        <CalendarIcon size={14} /><h2>Schedule</h2><span className="sgScope">{title}</span>
        <span className="sgGrow" />
        {isSched ? <>
          <div className="sgSeg" role="group" aria-label="View">
            {(['day', 'week', 'month'] as View[]).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setCreator(null) }}>{v === 'day' ? 'Day' : v === 'week' ? 'Week' : 'Month'}</button>)}
          </div>
          <span className="sgRow sgNoWrap">
            <button type="button" className="sgIb" aria-label={prevLabel} title={prevLabel} onClick={() => shift(-1)}><ChevronLeftIcon size={16} /></button>
            <button type="button" className="sgBtn" onClick={() => setAnchor(today)}>Today</button>
            <button type="button" className="sgIb" aria-label={nextLabel} title={nextLabel} onClick={() => shift(1)}><ChevronRightIcon size={16} /></button>
            <b className="sgNum">{range}</b>
          </span>
          {view === 'week' && (
            <label className="sgRow sgNoWrap"><span>Week starts</span>
              <select value={startValue(weekStart)} onChange={e => setWeekStart(startOf(e.target.value))}>
                {DAYS_LONG.map((d, k) => <option key={d} value={`w${k}`}>{d}</option>)}
                <option value="today">Today</option>
                {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={`ago${n}`}>{n} {n === 1 ? 'day' : 'days'} ago</option>)}
              </select>
            </label>
          )}
        </> : <b className="sgNoWrap">The timeline</b>}
        {([['plan', 'Plan today', SunriseIcon], ['wrap', 'Wrap up the day', MoonIcon], ['review', 'Weekly review', ClipboardIcon]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" className="sgIb" aria-label={label} title={label} aria-pressed={ritual === k} onClick={() => { setRitual(ritual === k ? null : k); setCreator(null); setOpened(null); setFloat(null) }}><Icon size={16} /></button>
        ))}
        {canMake && <button type="button" className="sgIb" aria-label="Make something" title="Make something (or drag across time on the grid)" onClick={makeNew}><PlusIcon size={16} /></button>}
        <button type="button" className="sgIb" aria-label="The Schedule's settings" title="The Schedule's settings" aria-pressed={float === 'settings'} onClick={() => setFloat(float === 'settings' ? null : 'settings')}><GearIcon size={16} /></button>
        <button type="button" className="sgIb" aria-label="Help" title="Help" aria-pressed={float === 'help'} onClick={() => setFloat(float === 'help' ? null : 'help')}><HelpIcon size={16} /></button>
        {onHide && <button type="button" className="sgIb" aria-label="Hide the Schedule" title="Hide the Schedule" onClick={onHide}><CloseIcon size={16} /></button>}
      </div>
      {data.status === 'error' && <p className="sgHint sgPad" role="alert">The Schedule could not be loaded or saved. It tries again when you change something.</p>}
      <div className="sgBody">
        <section className="sgBnr" aria-label={isSched ? 'Timeline, out of focus: click it to bring it into focus' : 'Schedule, out of focus: click it to bring it into focus'} onClick={() => { setFocus(isSched ? 'timeline' : 'schedule'); setCreator(null); setOpened(null) }}>
          <div className="sgBnrHead">
            {isSched ? <GanttIcon size={14} /> : <CalendarIcon size={14} />}<span className="sgLab sgGrow">{isSched ? 'Timeline' : `Today · ${dayName(today, true)}`}</span>
            <button type="button" className="sgIb" aria-label={isSched ? 'Bring the timeline into focus' : 'Bring the schedule into focus'} title={isSched ? 'Bring the timeline into focus' : 'Bring the schedule into focus'} onClick={e => { e.stopPropagation(); setFocus(isSched ? 'timeline' : 'schedule') }}><ExpandIcon size={14} /></button>
          </div>
          {isSched
            ? <BannerTimeline board={board} down={wide} />
            : (
              <div className="sgTodayBnr">
                {nn.now && <div className="sgNowCard" style={{ '--c': fillColorCss(nn.now.hue) } as CSSProperties}><span className="sgLab">Now</span><b>{nn.now.title}</b><span>{clock(nn.now.time!.start)}–{clock(nn.now.time!.end)} · {duration(nn.now.time!.end - now)} left</span></div>}
                {nn.next && <div className="sgNowCard" style={{ '--c': fillColorCss(nn.next.hue) } as CSSProperties}><span className="sgLab">Next</span><b>{nn.next.title}</b><span>{clock(nn.next.time!.start)}–{clock(nn.next.time!.end)} · in {duration(nn.next.time!.start - now)}</span></div>}
                <div className="sgTodayList"><span className="sgLab">Today</span>
                  {todays.map(e => <div key={e.key} className={e.status === 'done' ? 'sgTItem sgTItem--done' : 'sgTItem'} style={{ '--c': fillColorCss(e.hue) } as CSSProperties}><i className="sgDot" /><span className="sgNum">{e.time ? clock(e.time.start) : 'Any time'}</span><span className="sgClip">{e.title}</span>{e.status !== 'todo' && <span className="sgTag">{e.status}</span>}</div>)}
                  {!todays.length && <span className="sgHint">Nothing on today.</span>}
                </div>
              </div>
            )}
        </section>
        {meter && <Meter meter={meter} upright={wide} onSettings={onPledge ?? (settings ? () => setFloat('settings') : undefined)} shares={meter.shares.filter(s => scope.some(p => p.id === s.projectId)).map(s => `${scope.find(p => p.id === s.projectId)?.title}: ${duration(s.usedMinutes)} of ${Math.round(s.low * 10) / 10}–${Math.round(s.high * 10) / 10} h`)} />}
        <div ref={bodyRef} className="sgFocus">
          {data.status === 'loading' && <p className="sgHint sgPad">Loading the plans.</p>}
          {data.status !== 'loading' && isSched && view !== 'month' && (
            <DayGrid days={days} board={board} now={now} from={hours.from} to={hours.to} pledge={pledge} anyArea={anyArea} onOpen={e => { setCreator(null); setFloat(null); setOpened({ key: e.key, day: e.day }) }} onMake={makeAt} onDay={d => { setView('day'); setAnchor(d) }} />
          )}
          {data.status !== 'loading' && isSched && view === 'month' && (
            <MonthGrid anchor={anchor} board={board} onOpen={e => { setCreator(null); setFloat(null); setOpened({ key: e.key, day: e.day }) }} onDay={d => { setView('day'); setAnchor(d) }} />
          )}
          {data.status !== 'loading' && !isSched && <FocusTimeline board={board} axis={tall ? 'y' : 'x'} data={data} today={today} showOwn={!open && !extra?.onlyRoles} actionsFor={extra?.actions} facts={facts} needFacts={needFacts} say={setToast} />}

          {creator && data.writer && (
            <Creator at={creator.at} style={creator.style} projects={extra ? all.filter(p => extra.makeIn(p.id)) : scope} plans={data.plans} library={data.writer.library} board={board} home={home} own={!extra?.onlyRoles} onMake={made} onClose={() => setCreator(null)} />
          )}
          {entry && (
            <ItemFloat entry={entry} board={board} style={{ right: 8, top: 8, width: 340 }} onStep={k => onStep(entry, k)} onDone={d => onDone(entry, d)} onSkip={s => onSkip(entry, s)} onClose={() => setOpened(null)}
              weekFirst={thisWeek} daily={entry.projectId === OWN ? allDaily : activity[entry.projectId] ?? null} needActivity={needActivity}
              onStart={onExercise && entry.item.kind === 'exercise' && (entry.projectId !== OWN || open || scope[0]) ? () => {
                onExercise(entry.projectId === OWN ? open ?? scope[0].id : entry.projectId, entry.item, { projectId: entry.projectId, due: entry.due })
                setOpened(null)
              } : undefined}
              actions={extra?.actions?.(entry.projectId, entry.item)}
              onKeep={entry.item.kind !== 'goal' && !extra?.actions?.(entry.projectId, entry.item) ? () => {
                const kept = itemEntry(entry.item, data.writer?.library ?? [])
                if (!kept) { setToast(`${entry.item.title} is in your library already.`); return }
                data.setLibrary(l => [...l, kept])
                setToast(`${entry.item.title} is in your library, in the Writer's settings.`)
              } : undefined} />
          )}
          {ritual && (
            <Rituals ritual={ritual} board={board} data={data} today={today} now={now} weekFirst={thisWeek} meter={meter} daily={allDaily} say={setToast} onClose={() => setRitual(null)} />
          )}
          {float === 'settings' && (
            <section className="sgFloat" style={{ right: 8, top: 8, width: 300 }} aria-label="The Schedule's settings">
              <div className="sgFHead"><GearIcon size={16} /><h3 className="sgGrow">The Schedule's settings</h3><button type="button" className="sgIb" aria-label="Close" title="Close" onClick={() => setFloat(null)}><CloseIcon size={16} /></button></div>
              <div className="sgFBody">
                <label className="sgFld"><span>The week starts</span>
                  <select value={startValue(weekStart)} onChange={e => setWeekStart(startOf(e.target.value))}>
                    {DAYS_LONG.map((d, k) => <option key={d} value={`w${k}`}>on {d}</option>)}
                    <option value="today">today</option>
                    {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={`ago${n}`}>{n} {n === 1 ? 'day' : 'days'} ago</option>)}
                  </select>
                </label>
                <div className="sgRow">
                  <label className="sgFld sgGrow"><span>Hours shown from</span><select value={hours.from} onChange={e => setHours({ ...hours, from: Number(e.target.value) })}>{HOURS.map(h => <option key={h} value={h}>{clock(h)}</option>)}</select></label>
                  <label className="sgFld sgGrow"><span>to</span><select value={hours.to} onChange={e => setHours({ ...hours, to: Number(e.target.value) })}>{UNTIL.map(h => <option key={h} value={h}>{clock(h % 1440 === 0 && h ? 1439 : h)}</option>)}</select></label>
                </div>
                <label className="sgCk"><input type="checkbox" checked={anyArea} onChange={() => setAnyArea(!anyArea)} /><span>Show each day's anytime area</span></label>
                <label className="sgFld"><span>Remind me</span>
                  <select value={remind} onChange={e => setRemind(Number(e.target.value))}>
                    <option value={0}>never</option><option value={5}>5 minutes before a timed item</option><option value={10}>10 minutes before a timed item</option>
                    <option value={30}>30 minutes before a timed item</option><option value={60}>an hour before a timed item</option>
                  </select></label>
                <span className="sgHint">A reminder shows in the top bar, left of the Clock.</span>
                <span className="sgHint">The grid always fills the tile: the hours shown share its height.</span>
                {settings}
              </div>
            </section>
          )}
          {float === 'help' && (
            <section className="sgFloat" style={{ right: 8, top: 8, width: 330 }} aria-label="Help">
              <div className="sgFHead"><HelpIcon size={16} /><h3 className="sgGrow">The Schedule</h3><button type="button" className="sgIb" aria-label="Close" title="Close" onClick={() => setFloat(null)}><CloseIcon size={16} /></button></div>
              <div className="sgFBody">
                <p className="sgHint">The schedule and the timeline are always both here. The one out of focus is a banner: scroll it, or click it to bring it into focus.</p>
                <p className="sgHint">Drag across a stretch of time on the day or the week to make something there, or use the plus.</p>
                <p className="sgHint">Open an item to tick its tasks, or to mark this time of it done or skipped.</p>
                <p className="sgHint">The meter is your pledged time this week; the pledged hours stand out on the grid.</p>
                <p className="sgHint">Plan today, Wrap up the day and the Weekly review are the three buttons by the plus; the review also comes by itself on the day your week starts. An opened routine shows its streak, its week and month, and its last five weeks. A reminder before a timed item shows in the top bar, left of the Clock (Remind me, in the settings).</p>
                <p className="sgHint">On the timeline, the plan is set up: open a phase to change it, drag it to move it and its end to change its deadline. Drag a milestone along to move it, or across onto a phase in another lane to share it; drag its dot onto a phase to make that phase start there. With a phase, milestone or card chosen, Alt and the arrows move it a day (a week with Shift).</p>
              </div>
            </section>
          )}
        </div>
      </div>
      {toast && <div className="sgToast" role="status">{toast}</div>}
    </div>
  )
}
