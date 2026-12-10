import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { bestStreak, streakUntil } from '../../../../lib/activityCalendar'
import { FACETS, dayValue, emptyPlanner, type Facet, type Goal, type Planner } from '../../../../lib/facets'
import { carryForward, endedItems } from '../../../../lib/carryForward'
import { toIcs } from '../../../../lib/ics'
import { migrateLegacy } from '../../../../lib/legacySchedule'
import { getKv } from '../../../../settings/settingsStore'
import { goalNotices } from '../../../../notifications/notices'
import { postNotices } from '../../../../notifications/notificationStore'
import { addDays, weekOf } from '../../../../lib/projection'
import { shiftOccurrences } from '../../../../lib/recurrence'
import { slotOfDate } from '../../../../lib/ribbon'
import type { WeekStart } from '../../../../lib/scheduleCalendar'
import { FACET_COLOR } from '../../../../theme/zoneLooks'
import { SplitArea, type SplitTile } from '../SplitArea'
import { BarChartIcon, CalendarIcon, GoalIcon, ListIcon, RevisionIcon } from '../../../icons'
import { chapterPlaces, passFlags, passState, type PassFacts } from '../../../../lib/revisionPasses'
import { useRevisionFlags } from '../useRevisionFlags'
import { useStoredState } from '../shared'
import { ActivityControls, useActivityState, type FacetGoalFacts } from './ActivityCard'
import { AnalyticsPanel } from './AnalyticsPanel'
import { Backlog } from './Backlog'
import { PassBacklog } from './PassBacklog'
import { PassesCard } from './PassesCard'
import { GoalsCard, type OwnedProgress } from './GoalsCard'
import { ScheduleCard, type ScheduleOwner, type TicksApi } from './ScheduleCard'
import { ICON_PX } from './IconBtn'
import { DEFAULT_HUES, ScheduleSettings, SettingsButton, facetHueVars, type FacetHues } from './ScheduleSettings'
import { SideColumn, SideSplit } from '../../../../components/SideColumn'
import type { TargetOption } from './ShiftPanel'
import { getTicks, putTicks } from './scheduleApi'
import { ACCOUNT_OWNER, ownedProgress, useOwners } from './useOwners'
import { useProjectFacts } from './useProjectFacts'
import { requestReminderPermission, useShiftEndReminders, useShiftReminders } from './useShiftReminders'
import { localToday, useSchedule } from './useSchedule'
import type { SplitNode } from '../../../../components/tiles/splitTree'

// The Schedule console: Goals, the Agenda, the Backlog beside it, Analytics (the activity chart, with the review and the charts folded under it) and, for a
// project, its Revision passes (whose running passes' open flags are groups in the Backlog), each its own tile on a split
// grid (drag a title bar to move one, a divider to resize). At the Project level it is that project's; at the Dash it is every project's added
// together, with the account's own goals, shifts and routines too.

export { ACCOUNT_OWNER }
// Where the tiles sit before any is moved: the goals beside the analytics on top, then the agenda, a project's revision passes and the backlog.
// (At the Dash there are no passes, and the agenda and the backlog share the row.)
export const DEFAULT_TREE: SplitNode = {
  dir: 'col', ratio: 0.5,
  a: { dir: 'row', ratio: 0.34, a: { id: 'goals' }, b: { id: 'analytics' } },
  b: { dir: 'row', ratio: 0.6, a: { id: 'schedule' }, b: { dir: 'row', ratio: 0.55, a: { id: 'passes' }, b: { id: 'backlog' } } },
}

// A project's colour: its hue at the facet colours' own saturation and lightness (so it reads on the tile for every hue, as they do).
const projectColor = (hue: number): string => `hsl(${hue}, ${FACET_COLOR.s}%, ${FACET_COLOR.l}%)`

// `titleSlot` is the element in the console's tab-tile title bar where the Settings button and the rail of the console's tiles go (null while it is not drawn yet); without one (undefined) the button is the console's first row, with the rail above the tiles.
// `onOpenNode` opens a node a task is about in the Writer (a project's own console passes it). `columns` is 'one' for the console in a level beside the focused one.
// `hues` is each project's own colour (a hue), which tells the projects apart at the Dash: on a shift's block and beside a task.
export default function ScheduleConsole({ scope, projectIds, titles, titleSlot, onOpenNode, hues: projectHues, columns }: { scope: 'dash' | 'project'; projectIds: string[]; titles: Record<string, string>; titleSlot?: HTMLElement | null; onOpenNode?: (tree: 'outline' | 'plot', id: string) => void; hues?: Record<string, number>; columns?: 'auto' | 'one' }) {
  const schedule = useSchedule(projectIds)
  const activity = useActivityState()
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Where the rail of the console's tiles goes, in the title bar of the tile that holds the console (the slot beside the Settings button).
  const [railHost, setRailHost] = useState<HTMLElement | null>(null)
  const facts = useProjectFacts(projectIds)
  const [weekStart, setWeekStart] = useStoredState<WeekStart>('scriblr.weekStart', 'monday')
  const [hues, setHues] = useStoredState<FacetHues>('scriblr.writer.facetHues', DEFAULT_HUES)
  const [accountTicks, setAccountTicks] = useStoredState<Record<string, string[]>>('scriblr.writer.ticks.account', {})
  const [projectTicks, setProjectTicks] = useState<Record<string, string[]>>({})
  const [nowSlot, setNowSlot] = useState(() => slotOfDate(new Date()))
  useEffect(() => { const t = setInterval(() => setNowSlot(slotOfDate(new Date())), 30_000); return () => clearInterval(t) }, [])
  const today = schedule.loading ? localToday() : schedule.facets.today

  // ---- who owns what ----
  const { owners, account, setAccount } = useOwners(scope, projectIds, titles, schedule)
  const goalOwner = owners[0]
  // The one project shown (in the Agenda and the Backlog together), and where a new shift or task goes: the last one it was made for.
  const [shownRaw, setShown] = useStoredState<string | null>(`scriblr.writer.schedule.project.${scope}`, null)
  const [addToRaw, setAddTo] = useStoredState<string>(`scriblr.writer.schedule.addTo.${scope}`, '')
  const shownProject = owners.some(o => o.id === shownRaw) ? shownRaw : null
  const addTo = owners.some(o => o.id === addToRaw) ? addToRaw : shownProject ?? owners[0]?.id ?? ''
  const colors = useMemo(
    () => (scope === 'dash' ? Object.fromEntries(owners.filter(o => o.id !== ACCOUNT_OWNER && projectHues?.[o.id] !== undefined).map(o => [o.id, projectColor(projectHues?.[o.id] as number)])) : {}),
    [scope, owners, projectHues],
  )
  const planner = goalOwner?.planner ?? emptyPlanner()

  // The old task list, routine list and word goals (kept in the settings store) become the account's planner, once.
  const [moved, setMoved] = useStoredState<boolean>('scriblr.writer.planner.migrated', false)
  useEffect(() => {
    if (scope !== 'dash' || moved || schedule.loading) return
    setMoved(true)
    const m = migrateLegacy(getKv('scriblr.writer.tasks'), getKv('scriblr.writer.routines'), getKv('scriblr.writer.goals'), schedule.facets.today)
    if (!m) return
    setAccount({ ...account, items: [...account.items, ...m.planner.items], routines: [...account.routines, ...m.planner.routines], goals: [...account.goals, ...m.planner.goals] })
    if (m.ticked.length) setAccountTicks({ ...accountTicks, [schedule.facets.today]: m.ticked })
  }, [scope, moved, schedule.loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- ticks, a day at a time ----
  const ownersRef = useRef<ScheduleOwner[]>([])
  const ticks: TicksApi = useMemo(() => ({
    get: (ownerId, date) => (ownerId === ACCOUNT_OWNER ? accountTicks[date] ?? [] : projectTicks[`${ownerId}|${date}`] ?? []),
    loaded: (ownerId, date) => ownerId === ACCOUNT_OWNER || projectTicks[`${ownerId}|${date}`] !== undefined,
    load: (ownerId, date) => {
      if (ownerId === ACCOUNT_OWNER || projectTicks[`${ownerId}|${date}`]) return
      getTicks(ownerId, date).then(ids => setProjectTicks(prev => ({ ...prev, [`${ownerId}|${date}`]: ids })), () => {})
    },
    set: (ownerId, date, id, on) => {
      const current = ownerId === ACCOUNT_OWNER ? accountTicks[date] ?? [] : projectTicks[`${ownerId}|${date}`] ?? []
      const next = on ? [...new Set([...current, id])] : current.filter(x => x !== id)
      if (ownerId === ACCOUNT_OWNER) setAccountTicks({ ...accountTicks, [date]: next })
      else { setProjectTicks(prev => ({ ...prev, [`${ownerId}|${date}`]: next })); putTicks(ownerId, date, next).catch(() => {}) }
      // A task that is in the backlog, or on a one-off shift, is done once and for all: ticking it says so on the task too (a task of a repeating shift is ticked a day at a time).
      const o = ownersRef.current.find(x => x.id === ownerId)
      const item = o?.planner.items.find(i => i.id === id)
      if (o && item) {
        const shift = item.shiftId ? o.planner.shifts.find(s => s.id === item.shiftId) : null
        if (!shift || !shift.recurrence) o.setPlanner({ ...o.planner, items: o.planner.items.map(i => (i.id === id ? { ...i, doneOn: on ? date : null } : i)) })
      }
    },
  }), [accountTicks, projectTicks, setAccountTicks])
  useEffect(() => { for (const o of owners) ticks.load(o.id, today) }, [owners.map(o => o.id).join(','), today]) // eslint-disable-line react-hooks/exhaustive-deps
  ownersRef.current = owners

  // ---- tasks left on a shift that has ended go back to the backlog (those ticked on the day count as done) ----
  useEffect(() => {
    if (schedule.loading) return
    for (const o of owners) {
      const ended = endedItems(o.planner, today, nowSlot)
      if (ended.length === 0) continue
      // What was ticked on those days has to be known first.
      const unknown = [...new Set(ended.map(e => e.date))].filter(d => !ticks.loaded(o.id, d))
      if (unknown.length) { for (const d of unknown) ticks.load(o.id, d); continue }
      o.setPlanner(carryForward(o.planner, today, nowSlot, (date, id) => ticks.get(o.id, date).includes(id)))
    }
  }, [owners, today, nowSlot, schedule.loading, ticks])

  // ---- goals ----
  const { daily } = schedule.facets
  // Every owner's goals: at the Dash, the account's and each project's, each read against its own project (the account's against them all).
  const progress: OwnedProgress[] = useMemo(() => ownedProgress(owners, facts, schedule.facets, today), [owners, facts, schedule.facets, today])
  // A line per facet: the account's own total goal for it, or else the project goals' totals added together.
  const totals = useMemo(() => {
    const out: Partial<Record<Facet, FacetGoalFacts>> = {}
    const wholes = progress.filter(x => x.p.goal.scope === 'project' && x.p.goal.total)
    for (const f of FACETS) {
      const mine = wholes.filter(x => x.p.goal.facet === f)
      const account = mine.filter(x => x.ownerId === ACCOUNT_OWNER)
      const use = account.length ? account.slice(0, 1) : mine
      if (use.length === 0) continue
      out[f] = { current: use.reduce((n, x) => n + x.p.current, 0), total: use.reduce((n, x) => n + (x.p.goal.total ?? 0), 0), deadline: use.map(x => x.p.deadline ?? '').filter(Boolean).sort().at(-1) ?? null }
    }
    return out
  }, [progress])
  const dailyGoals = useMemo(() => {
    const out: Partial<Record<Facet, number>> = {}
    for (const { p } of progress) if (p.goal.daily && !out[p.goal.facet]) out[p.goal.facet] = p.goal.daily
    return out
  }, [progress])
  const stats = useMemo(() => {
    const active = (d: string) => FACETS.some(f => dayValue(daily[d], f) > 0)
    let words = 0
    let writing = 0
    for (let d = weekOf(today); d <= today; d = addDays(d, 1)) { const v = dayValue(daily[d], 'draft'); words += v; if (v > 0) writing += 1 }
    const s = streakUntil(active, today)
    const b = bestStreak(active, today)
    return [
      { value: words.toLocaleString('en-US'), label: 'words this week' },
      { value: (writing ? Math.round(words / writing) : 0).toLocaleString('en-US'), label: 'words a writing day' },
      { value: `${s} ${s === 1 ? 'day' : 'days'}`, label: 'streak' },
      { value: `${b} ${b === 1 ? 'day' : 'days'}`, label: 'best streak' },
    ]
  }, [daily, today])

  // Goals and streaks (UUI U4): at the Dash, a goal reached, a deadline near, an estimate slipping past its deadline, and a streak at risk, posted
  // as notices (each once).
  useEffect(() => {
    if (scope !== 'dash' || schedule.loading) return
    const owner = (id: string) => (id === ACCOUNT_OWNER ? null : owners.find(o => o.id === id)?.label ?? 'A project')
    const active = (d: string) => FACETS.some(f => dayValue(daily[d], f) > 0)
    const labelled = progress.map(x => ({ ...x, owner: owner(x.ownerId) }))
    void postNotices(goalNotices(labelled, { today, week: weekOf(today), streak: streakUntil(active, today), todayActive: active(today), hour: new Date().getHours() }))
  }, [scope, schedule.loading, progress, owners, daily, today])

  // ---- what the pickers offer ----
  const single = scope === 'project' ? facts[0] : undefined
  const targets: TargetOption[] = useMemo(() => [
    ...(single?.outline ?? []).filter(n => ['book', 'arc', 'chapter', 'act', 'scene'].includes(n.kind)).map(n => ({ id: n.id, title: n.title, tree: 'outline' as const, kind: n.kind })),
    ...(single?.plot ?? []).filter(n => ['category', 'plotline'].includes(n.kind)).map(n => ({ id: n.id, title: n.title, tree: 'plot' as const, kind: n.kind })),
  ], [single])
  // Every node of the projects in the console (a task's node name, and what its progress is counted over).
  const nodes = useMemo(() => facts.flatMap(f => [...f.outline, ...f.plot]).map(n => ({ id: n.id, parentId: n.parentId, title: n.title })), [facts])
  const nodeTitles = useMemo(() => new Map(nodes.map(n => [n.id, n.title])), [nodes])
  const bookTitles = useMemo(() => Object.fromEntries(facts.flatMap(f => f.outline.filter(n => n.kind === 'book').map(n => [n.id, n.title]))), [facts])

  // ---- a project's revision passes: its flags (open and resolved), its chapters, and what the passes' progress is read from ----
  const passProject = scope === 'project' ? projectIds[0] ?? null : null
  const revision = useRevisionFlags(passProject, passProject !== null)
  const places = useMemo(() => chapterPlaces(single?.outline ?? []), [single])
  const passFacts: PassFacts = useMemo(
    () => ({ flags: revision.flags, daily: schedule.facets.daily, events: schedule.facets.events, chapterIds: places.chapterIds, today }),
    [revision.flags, schedule.facets.daily, schedule.facets.events, places, today],
  )
  const passes = passProject ? planner.passes ?? [] : []
  const passOpen = passes.filter(p => passState(p, today) === 'running' && p.kinds.length > 0).reduce((n, p) => n + passFlags(p, revision.flags, today).open.length, 0)

  // ---- reminders, export, print ----
  const upcoming = useMemo(() => owners.flatMap(o => shiftOccurrences(o.planner.shifts, o.planner.restDays, today, today)), [owners, today])
  useShiftReminders(upcoming, planner.reminderLeadMinutes, today)
  // At the end of each of today's shifts, a reminder when tasks of it are not ticked off (counted then).
  const ticksRef = useRef(ticks)
  ticksRef.current = ticks
  const endings = useMemo(() => owners.flatMap(o => shiftOccurrences(o.planner.shifts, o.planner.restDays, today, today).map(occ => ({
    key: `${o.id}:${occ.shiftId}`, title: occ.title, date: occ.date, endSlot: occ.endSlot,
    pending: () => {
      const now = ownersRef.current.find(x => x.id === o.id)
      const ticked = ticksRef.current.get(o.id, occ.date)
      return (now?.planner.items ?? []).filter(i => i.shiftId === occ.shiftId && !i.doneOn && !ticked.includes(i.id)).length
    },
  }))), [owners, today])
  useShiftEndReminders(endings, planner.reminderLeadMinutes !== null, today)
  const exportIcs = useCallback(() => {
    const from = addDays(today, -7)
    const to = addDays(today, 120)
    const shifts = owners.flatMap(o => shiftOccurrences(o.planner.shifts, o.planner.restDays, from, to))
    const deadlines = owners.flatMap(o => o.planner.goals.filter((g: Goal) => g.deadline).map((g: Goal) => ({ date: g.deadline as string, title: `${g.facet} goal due` })))
    const url = URL.createObjectURL(new Blob([toIcs(shifts, deadlines)], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'scriblr-schedule.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, [owners, today])
  const print = useCallback(() => { document.body.classList.add('wrPrintSchedule'); window.print(); document.body.classList.remove('wrPrintSchedule') }, [])

  if (schedule.error) return <p className="wrError" role="alert">{schedule.error}</p>
  if (!goalOwner) return <p className="wrMuted">Open a project to plan its schedule.</p>

  const settingsButton = <SettingsButton open={settingsOpen} onToggle={() => setSettingsOpen(o => !o)} />
  const tiles: SplitTile[] = [
    { id: 'goals', title: 'Goals', Icon: GoalIcon, children: <GoalsCard owners={owners} progress={progress} stats={stats} nodes={single?.outline ?? []} scoped={scope === 'project'} /> },
    {
      id: 'schedule', title: 'Agenda', Icon: CalendarIcon,
      children: (
        <ScheduleCard
          owners={owners} today={today} nowSlot={nowSlot} events={schedule.facets.events} weekStart={weekStart} targets={targets} ticks={ticks}
          projects={{ project: shownProject, onProject: setShown, addTo, onAddTo: setAddTo, colors }} nodeTitle={id => nodeTitles.get(id)}
        />
      ),
    },
    {
      id: 'backlog', title: 'Backlog', Icon: ListIcon,
      children: (
        <Backlog
          owners={owners} today={today} nowSlot={nowSlot} todayTicks={Object.fromEntries(owners.map(o => [o.id, ticks.get(o.id, today)]))}
          onPlanner={(id, next) => owners.find(o => o.id === id)?.setPlanner(next)} onTick={(id, item, on) => ticks.set(id, today, item, on)}
          events={schedule.facets.events} targets={targets} nodes={nodes} onOpenNode={onOpenNode}
          project={shownProject} onProject={setShown} addTo={addTo} onAddTo={setAddTo} colors={colors}
          passCount={passOpen}
          passGroups={passProject ? search => (
            <PassBacklog
              passes={passes} flags={revision.flags} today={today} whereOf={places.whereOf} search={search}
              onOpenChapter={onOpenNode ? id => onOpenNode('outline', id) : undefined}
            />
          ) : undefined}
        />
      ),
    },
    {
      id: 'analytics', title: 'Analytics', Icon: BarChartIcon, titleExtras: <ActivityControls state={activity} />,
      children: (
        <AnalyticsPanel
          activity={{ state: activity, data: schedule.facets, today, weekStart, dailyGoals, totals }}
          review={{ daily, today }}
          charts={{ data: schedule.facets, today, titles: bookTitles, weekStart }}
        />
      ),
    },
    ...(passProject ? [{
      id: 'passes', title: 'Revision passes', Icon: RevisionIcon,
      children: (
        <PassesCard
          planner={planner} onPlanner={goalOwner.setPlanner} facts={passFacts} projectTitle={titles[passProject] ?? ''}
          bookCount={(single?.outline ?? []).filter(n => n.kind === 'book').length}
        />
      ),
    }] : []),
  ]
  return (
    <div className="wrSchedConsole" style={facetHueVars(hues) as CSSProperties}>
      {titleSlot === undefined ? <div className="wrSchedConsoleBar">{settingsButton}</div> : titleSlot && createPortal(<><span ref={setRailHost} className="wrSchedRail" />{settingsButton}</>, titleSlot)}
      <SideSplit className="wrSchedSplit" side={settingsOpen && (
        <SideColumn kind="settings" label="Schedule settings" title="Settings" onClose={() => setSettingsOpen(false)} className="wrSchedSideCol" bodyClassName="wrSchedSideBody" iconSize={ICON_PX}>
          <ScheduleSettings
            weekStart={weekStart} onWeekStart={setWeekStart} hues={hues} onHues={setHues} planner={planner} onPlanner={goalOwner.setPlanner}
            onReminders={lead => { if (lead !== null) void requestReminderPermission() }} onIcs={exportIcs} onPrint={print}
            scopeLabel={scope === 'dash' ? 'Account' : 'This project'}
          />
        </SideColumn>
      )}>
        <SplitArea iconSize={ICON_PX} gridId={`scriblr.writer.schedule.tiles.${scope}`} columns={columns} label="Schedule tiles" bar barHost={titleSlot === undefined ? undefined : railHost} tiles={tiles.map(t => ({ ...t, bodyClassName: `wrSchedTileBody${t.id === 'analytics' ? ' wrSchedTileBody--chart' : ''}` }))} defaultTree={DEFAULT_TREE} />
      </SideSplit>
    </div>
  )
}
