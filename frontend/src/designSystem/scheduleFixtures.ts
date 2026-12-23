// What the Schedule console shows in the design system: a year of activity, a few months before it, goals with a deadline, shifts, routines and
// today's slots. All of it is relative to today, so the page always looks lived in; none of it is real.

import { emptyItem, emptyPhase, emptyPlan, emptyRepeat, type Item, type Milestone, type SchedulePlan, type Step, type WriterSchedule } from '../api/scheduleApi'
import { emptyDay, emptyPlanner, FACETS, newTask, type DayTotals, type FacetActivityData, type Planner, type RibbonData } from '../lib/facets'
import { addDays } from '../lib/projection'

const noise = (n: number, s: number): number => { const x = Math.sin(n * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x) }
export const localDay = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function facetsFixture(today: string, bookId: string): FacetActivityData {
  const daily: Record<string, DayTotals> = {}
  for (let i = 0; i < 380; i += 1) {
    const ramp = 0.5 + 0.5 * (1 - i / 380)
    const day = emptyDay()
    if (noise(i, 1) < 0.78 * ramp) { day.draft = Math.round(80 + noise(i, 2) * 700); day.books = { [bookId]: day.draft } }
    if (noise(i, 3) < 0.34) { day.outline = Math.round(1 + noise(i, 4) * 6); day.kinds = noise(i, 5) < 0.3 ? { chapter: 1 } : { scene: 1 } }
    if (noise(i, 6) < 0.3) day.plot = Math.round(1 + noise(i, 7) * 4)
    if (noise(i, 8) < 0.2) { day.revision = 2; day.flagsApplied = 1; day.flagsResolved = 1 }
    if (noise(i, 9) < 0.5) day.project = Math.round(1 + noise(i, 10) * 3)
    daily[addDays(today, -i)] = day
  }
  const monthly: FacetActivityData['monthly'] = {}
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))]
  for (let k = 1; k <= 8; k += 1) {
    const t = y * 12 + (m - 1) - 13 - k
    const key = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
    const draft = Math.round(8000 + noise(k, 1) * 20000)
    monthly[key] = { ...emptyDay(), draft, outline: Math.round(20 + noise(k, 2) * 80), plot: Math.round(10 + noise(k, 3) * 40), revision: Math.round(noise(k, 4) * 20), project: Math.round(noise(k, 5) * 30), books: { [bookId]: draft }, activeDays: Math.round(10 + noise(k, 6) * 15) }
  }
  return { today, events: [], daily, monthly }
}

export function plannerFixture(today: string): Planner {
  const shift = (id: string, title: string, facet: Planner['shifts'][number]['facet'], date: string, startSlot: number, endSlot: number, extra: Partial<Planner['shifts'][number]> = {}) => ({
    id, title, facet, date, startSlot, endSlot, targetNodeId: null, targetTree: null, target: null, recurrence: null, pauses: [], skipped: [], overrides: {}, ...extra,
  })
  return {
    ...emptyPlanner(),
    timelineStart: addDays(today, -290),
    timelineEnd: addDays(today, 121),
    goals: [
      { id: 'g1', facet: 'draft', scope: 'project', nodeId: null, kind: null, daily: 500, weekly: 3000, total: 90000, deadline: addDays(today, 121) },
      { id: 'g2', facet: 'outline', scope: 'project', nodeId: null, kind: null, daily: 6, weekly: 40, total: 240, deadline: addDays(today, 30) },
      { id: 'g3', facet: 'plot', scope: 'project', nodeId: null, kind: null, daily: 2, weekly: null, total: 60, deadline: null },
    ],
    shifts: [
      shift('s1', 'Morning draft', 'draft', addDays(today, -14), 48, 72, { target: 800, recurrence: { kind: 'weekly', every: 1, unit: 'day', days: [0, 1, 2, 3, 4], rangeMax: null, anchor: addDays(today, -14), until: null } }),
      shift('s2', 'Afternoon plotting', 'plot', today, 90, 102),
      shift('s3', 'Revise flags', 'revision', today, 115, 123),
    ],
    routines: [
      { id: 'r1', label: 'Export a backup', facet: null, targetNodeId: null, targetTree: null, shiftId: null, pauses: [], lastDone: addDays(today, -8), recurrence: { kind: 'interval', every: 7, unit: 'day', days: [], rangeMax: 10, anchor: addDays(today, -60), until: null } },
      { id: 'r2', label: 'Review character sheets', facet: null, targetNodeId: null, targetTree: null, shiftId: null, pauses: [], lastDone: addDays(today, -30), recurrence: { kind: 'interval', every: 2, unit: 'week', days: [], rangeMax: 3, anchor: addDays(today, -90), until: null } },
    ],
    items: [
      newTask('i1', 'Reread Ch. 8 notes', today, { facet: 'draft', priority: 'high', dueDate: addDays(today, 1), estimateMinutes: 45, subtasks: [{ id: 'st1', label: 'Chapter 8', done: true }, { id: 'st2', label: 'Chapter 9', done: false }] }),
      newTask('i2', 'Fix Ch. 4 plot point order', today, { facet: 'plot', priority: 'medium' }),
      newTask('i3', 'Sketch the harbour map', today),
    ],
  }
}

export function ribbonFixture(today: string): RibbonData {
  const zeros = () => Object.fromEntries(FACETS.map(f => [f, Array<number>(144).fill(0)])) as RibbonData['today']
  const now = zeros()
  const avg = zeros()
  const slots = [...Array.from({ length: 10 }, (_, i) => 48 + i), ...Array.from({ length: 9 }, (_, i) => 63 + i), ...Array.from({ length: 6 }, (_, i) => 78 + i)]
  slots.forEach((slot, i) => { now.draft[slot] = 1 + (i % 4); avg.draft[slot] = 2 })
  return { date: today, today: now, average: avg }
}

// ---------------------------------------------------------------- the global Schedule (roadmap GS9)

const stone = (n: number, title: string, reached: string | null = null): Milestone => ({ n, title, at: null, date: null, locked: false, reached, conditions: [] })
const step = (id: string, text: string, done: string | null = null): Step => ({ id, text, done: !!done, doneOn: done, date: null, time: null, estimateMinutes: null })
const scheduled = (id: string, kind: Item['kind'], title: string, extra: Partial<Item>): Item => ({ ...emptyItem(id, kind, title), ...extra })
const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7

/** The sample project's plan: outlining done, drafting under way with its routine, lists and a measured goal, revising to come round twice, and a
 * second lane for the world; a call today and a task some day. Relative to today. */
export function planFixture(today: string): SchedulePlan {
  const plan = emptyPlan()
  plan.lanes = [
    { id: 'main', title: 'The project', hue: null, separate: false, order: 0 },
    { id: 'lane_world', title: 'The world', hue: 150, separate: false, order: 1 },
    { id: 'ongoing', title: 'Ongoing', hue: null, separate: true, order: 2 },
  ]
  plan.phases = [
    { ...emptyPhase('OU', 'Outlining'), laneId: 'main', order: 0, start: addDays(today, -70), done: addDays(today, -22), estimate: { hours: 40, basis: 'goals' },
      deadline: { kind: 'strict', date: addDays(today, -21), review: null }, milestones: [stone(1, 'Acts in place', addDays(today, -45)), stone(2, 'Done', addDays(today, -22))] },
    { ...emptyPhase('DR', 'Drafting'), laneId: 'main', order: 1, after: ['OU02'], estimate: { hours: 120, basis: 'goals' }, words: { goal: 90000, baseline: 0 },
      deadline: { kind: 'loose', date: addDays(today, 60), review: addDays(today, 53) }, milestones: [stone(1, 'Act one', addDays(today, -3)), stone(2, 'Act two'), stone(3, 'Done')] },
    { ...emptyPhase('RV', 'Revising'), laneId: 'main', order: 2, after: ['DR03'], estimate: { hours: 30, basis: 'goals' }, repeat: { mode: 'count', rounds: 2, until: 'open', round: 1 },
      milestones: [stone(1, 'Read through'), stone(2, 'Notes cleared')] },
    { ...emptyPhase('WO', 'World notes'), laneId: 'lane_world', order: 0, start: addDays(today, -14), hue: 150, estimate: { hours: 16, basis: 'goals' },
      deadline: { kind: 'loose', date: addDays(today, 24), review: addDays(today, 20) }, milestones: [stone(1, 'Maps'), stone(2, 'Customs')] },
  ]
  const weekdays = Array.from({ length: 14 }, (_, k) => addDays(today, -14 + k)).filter(d => weekdayOf(d) < 5)
  plan.items = [
    scheduled('sprint', 'routine', 'Morning sprint', { phaseId: 'DR', laneId: 'main', time: { start: 420, end: 480 }, estimateMinutes: 60, steps: [step('s1', '800 words')],
      repeat: { ...emptyRepeat('regular'), days: [0, 1, 2, 3, 4], start: addDays(today, -21) } }),
    scheduled('beats', 'checklist', 'Act two beats', { phaseId: 'DR', laneId: 'main', at: [0.3, 0.7], steps: [step('b1', 'The bargain', addDays(today, -2)), step('b2', 'The storm'), step('b3', 'The false win'), step('b4', 'The cost')] }),
    scheduled('pass', 'process', 'Chapter pass', { phaseId: 'DR', laneId: 'main', at: [0.5, 1], row: 1, steps: [step('p1', 'Read it aloud', addDays(today, -1)), step('p2', 'Cut the filler'), step('p3', 'Mark the pins')] }),
    scheduled('sketch', 'exercise', 'Ten-minute sketch', { phaseId: 'DR', laneId: 'main', date: addDays(today, 1), time: { start: 1080, end: 1090 }, exercise: { prompt: 'Lorem ipsum at the harbour, at dawn.', minutes: 10 } }),
    scheduled('lines', 'goal', 'Plotlines complete', { phaseId: 'DR', laneId: 'main', goal: { preset: 'plotline', part: 'all', partIds: [], rules: [], categoryRules: {}, words: null, partial: true } }),
    scheduled('maps', 'task', 'Draw the harbour', { phaseId: 'WO', laneId: 'lane_world', date: addDays(today, 2), estimateMinutes: 90 }),
    scheduled('call', 'task', 'Call the editor', { date: today, time: { start: 840, end: 870 }, laneId: 'ongoing' }),
    scheduled('backup', 'task', 'Back up the files', { laneId: 'ongoing', repeat: emptyRepeat('eventual') }),
  ]
  plan.occurrences = weekdays.filter(d => d < today).map((d, k) => ({
    itemId: 'sprint', date: d, status: k % 4 === 3 ? 'skipped' : 'done', doneOn: d, movedTo: null, time: null, steps: k % 4 === 3 ? [] : ['s1'], minutes: k % 4 === 3 ? null : 50 + (k % 3) * 10,
  }))
  return plan
}

/** The writer's pledge (with pledged mornings), library and own items. */
export function writerScheduleFixture(today: string, projectId: string): WriterSchedule {
  return {
    pledge: { low: 8, high: 12, per: 'week', times: [{ days: [0, 1, 2, 3, 4], time: { start: 420, end: 540 } }, { days: [5], time: { start: 540, end: 720 } }], shares: { [projectId]: 100 } },
    library: [
      { id: 'lib_phase_revising', kind: 'phase', title: 'Revising', item: null, phase: { phase: { ...emptyPhase('RV', 'Revising'), milestones: [stone(1, 'Read through'), stone(2, 'Notes cleared')] }, items: [] }, durations: [], timesDone: 0, usedIn: [projectId] },
      { id: 'lib_routine_morning_sprint', kind: 'routine', title: 'Morning sprint', item: scheduled('x1', 'routine', 'Morning sprint', { time: { start: 420, end: 480 }, repeat: { ...emptyRepeat('regular'), days: [0, 1, 2, 3, 4] } }), phase: null, durations: [55, 60, 50], timesDone: 3, usedIn: [projectId] },
      { id: 'lib_checklist_before_sending', kind: 'checklist', title: 'Before sending', item: scheduled('x2', 'checklist', 'Before sending', { steps: [step('c1', 'Spelling'), step('c2', 'Names'), step('c3', 'Page format')] }), phase: null, durations: [], timesDone: 0, usedIn: [] },
    ],
    own: { items: [scheduled('own_read', 'routine', 'Read for an hour', { time: { start: 1260, end: 1320 }, repeat: { ...emptyRepeat('regular'), days: [0, 2, 4, 6], start: addDays(today, -30) } })], occurrences: [] },
  }
}
